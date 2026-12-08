import { z } from "zod";
import { q1 } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { startTeacherSession } from "@/lib/session";
import { allowAttempt, clientIp, recordAttempt } from "@/lib/throttle";
import { recoveryLookup } from "@/lib/teachers";
import { audit } from "@/lib/audit";

/** 키를 바꿨거나 잃어버렸을 때 복구 코드로 들어온다. */
export const POST = route(async (req) => {
  const bucket = `teacher-recovery:${clientIp(req)}`;
  if (!(await allowAttempt(bucket, 10, 15))) throw new HttpError(429, "시도가 너무 많습니다. 15분 뒤에 다시 해 주세요.");
  const { code } = z.object({ code: z.string().trim().min(16).max(40) }).parse(await body(req));
  const t = await q1<{ id: string; label: string }>(`SELECT id, label FROM teachers WHERE recovery_lookup = $1`, [recoveryLookup(code)]);
  if (!t) {
    await recordAttempt(bucket);
    throw new HttpError(401, "복구 코드가 맞지 않습니다.");
  }
  await startTeacherSession(t.id);
  await audit({ kind: "teacher", id: t.id, label: t.label }, "teacher.login.recovery", null);
  return ok();
});
