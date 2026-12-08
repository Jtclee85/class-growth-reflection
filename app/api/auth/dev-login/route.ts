import { z } from "zod";
import { devLoginEnabled } from "@/lib/env";
import { HttpError, body, ok, route } from "@/lib/http";
import { teacherEmailAllowed, upsertTeacher } from "@/lib/teachers";
import { startTeacherSession } from "@/lib/session";
import { audit } from "@/lib/audit";

// 개발·미리보기 전용. 운영(VERCEL_ENV=production)에서는 항상 404.
export const POST = route(async (req) => {
  if (!devLoginEnabled()) throw new HttpError(404, "Not found");
  const { email } = z.object({ email: z.string().email().max(200) }).parse(await body(req));
  const e = email.toLowerCase();
  // 승인 목록이 없으므로, 가짜 로그인으로 실제 교사 계정을 흉내 내지 못하게 가상 도메인만 허용한다.
  if (!e.endsWith("@example.com")) throw new HttpError(403, "개발용 로그인은 가상 이메일(@example.com)만 쓸 수 있습니다.");
  if (!teacherEmailAllowed(e)) throw new HttpError(403, "허용된 학교 도메인의 계정이 아닙니다.");
  const t = await upsertTeacher(e, "");
  await startTeacherSession(t.id);
  await audit({ kind: "teacher", id: t.id, email: e }, "teacher.login.dev", null);
  return ok();
});
