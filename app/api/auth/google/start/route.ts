import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { googleConfigured } from "@/lib/env";
import { newToken } from "@/lib/security";

export async function GET(req: Request) {
  if (!googleConfigured()) return NextResponse.redirect(new URL("/teacher/login?error=google_not_configured", req.url));
  const state = newToken();
  const nonce = newToken();
  const verifier = newToken();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const redirectUri = new URL("/api/auth/google/callback", req.url).toString();
  (await cookies()).set("cg_oauth", JSON.stringify({ state, nonce, verifier }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600,
  });
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return NextResponse.redirect(u);
}
