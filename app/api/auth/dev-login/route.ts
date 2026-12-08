import { z } from "zod";
import { devLoginEnabled } from "@/lib/env";
import { HttpError, body, ok, route } from "@/lib/http";
import { isApprovedTeacher, upsertTeacher } from "@/lib/teachers";
import { startTeacherSession } from "@/lib/session";
import { audit } from "@/lib/audit";

// 개발·미리보기 전용. 운영(VERCEL_ENV=production)에서는 항상 404.
export const POST = route(async (req) => {
  if (!devLoginEnabled()) throw new HttpError(404, "Not found");
  const { email } = z.object({ email: z.string().email().max(200) }).parse(await body(req));
  const e = email.toLowerCase();
  if (!(await isApprovedTeacher(e))) throw new HttpError(403, "승인된 교사 계정이 아닙니다.");
  const t = await upsertTeacher(e, "");
  await startTeacherSession(t.id);
  await audit({ kind: "teacher", id: t.id, email: e }, "teacher.login.dev", null);
  return ok();
});
