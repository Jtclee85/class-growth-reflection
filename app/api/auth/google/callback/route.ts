import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { googleConfigured } from "@/lib/env";
import { safeEqual } from "@/lib/security";
import { teacherEmailAllowed, upsertTeacher } from "@/lib/teachers";
import { startTeacherSession } from "@/lib/session";
import { audit } from "@/lib/audit";

const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export async function GET(req: Request) {
  const fail = (code: string) => NextResponse.redirect(new URL(`/teacher/login?error=${code}`, req.url));
  if (!googleConfigured()) return fail("google_not_configured");
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get("cg_oauth")?.value;
  jar.delete({ name: "cg_oauth", path: "/api/auth/google" });
  if (!raw) return fail("expired");
  const saved = JSON.parse(raw) as { state: string; nonce: string; verifier: string };
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code");
  if (!code || !safeEqual(state, saved.state)) return fail("state");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: new URL("/api/auth/google/callback", req.url).toString(),
      grant_type: "authorization_code",
      code_verifier: saved.verifier,
    }),
  });
  if (!tokenRes.ok) return fail("token");
  const { id_token } = (await tokenRes.json()) as { id_token?: string };
  if (!id_token) return fail("token");
  try {
    const { payload } = await jwtVerify(id_token, JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: process.env.GOOGLE_CLIENT_ID!,
    });
    if (payload.nonce !== saved.nonce) return fail("nonce");
    const email = String(payload.email ?? "").toLowerCase();
    if (!email || payload.email_verified !== true) return fail("unverified");
    if (!teacherEmailAllowed(email)) {
      await audit({ kind: "system" }, "teacher.login.denied", null, { domain: email.split("@")[1] ?? "" });
      return fail("domain_not_allowed");
    }
    const t = await upsertTeacher(email, String(payload.name ?? ""));
    await startTeacherSession(t.id);
    await audit({ kind: "teacher", id: t.id, email }, "teacher.login.google", null);
    return NextResponse.redirect(new URL("/teacher", req.url));
  } catch {
    return fail("verify");
  }
}
