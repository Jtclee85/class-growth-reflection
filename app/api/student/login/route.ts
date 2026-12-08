import { z } from "zod";
import { q } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { dummyVerify, hmac, normalizeCode, normalizeName, verifyAccessCode } from "@/lib/security";
import { startStudentSession } from "@/lib/session";
import { allowAttempt, clientIp, recordAttempt } from "@/lib/throttle";
import { audit } from "@/lib/audit";

const schema = z.object({ classCode: z.string().max(20), name: z.string().max(40), code: z.string().max(30) });

const FAIL = "학급 코드, 이름, 접속 코드를 다시 확인해 주세요.";
const STUDENT_LOCK_AFTER = 5;
const LOCK_MINUTES = 15;

export const POST = route(async (req) => {
  const input = schema.parse(await body(req));
  const classCode = normalizeCode(input.classCode);
  const name = normalizeName(input.name);
  const code = normalizeCode(input.code);
  const ipBucket = `ip:${hmac(clientIp(req))}`;
  const classBucket = `class:${classCode}`;

  // IP 당 15분 30회, 학급 코드 당 15분 200회까지
  if (!(await allowAttempt(ipBucket, 30, 15)) || !(await allowAttempt(classBucket, 200, 15))) {
    throw new HttpError(429, "시도가 너무 많아요. 15분 뒤에 다시 시도하거나 선생님께 알려 주세요.");
  }

  const candidates = await q<{ id: string; class_id: string; code_hash: string | null; locked: boolean }>(
    `SELECT s.id, s.class_id, cr.code_hash, (cr.locked_until IS NOT NULL AND cr.locked_until > now()) AS locked
     FROM classes c JOIN students s ON s.class_id = c.id
     LEFT JOIN student_credentials cr ON cr.student_id = s.id
     WHERE c.class_code = $1 AND c.archived_at IS NULL AND s.status IN ('active', 'absent')
       AND regexp_replace(s.name, '\\s', '', 'g') = $2`,
    [classCode, name],
  );

  let matched: (typeof candidates)[number] | null = null;
  if (!candidates.length || code.length < 6) await dummyVerify();
  for (const c of candidates) {
    if (c.code_hash && code.length >= 6 && (await verifyAccessCode(code, c.code_hash))) {
      matched = c;
      break;
    }
  }

  if (!matched) {
    await recordAttempt(ipBucket);
    await recordAttempt(classBucket);
    // 같은 이름 학생의 연속 실패 횟수를 늘리고, 기준을 넘으면 잠시 잠근다.
    for (const c of candidates) {
      await q(
        `UPDATE student_credentials SET failed_attempts = failed_attempts + 1,
           locked_until = CASE WHEN failed_attempts + 1 >= $2 THEN now() + make_interval(mins => $3) ELSE locked_until END
         WHERE student_id = $1`,
        [c.id, STUDENT_LOCK_AFTER, LOCK_MINUTES],
      );
    }
    throw new HttpError(401, FAIL);
  }
  if (matched.locked) {
    throw new HttpError(423, "접속 코드를 여러 번 틀려 잠시 잠겼어요. 15분 뒤에 다시 시도하거나 선생님께 알려 주세요.");
  }
  await q(`UPDATE student_credentials SET failed_attempts = 0, locked_until = NULL WHERE student_id = $1`, [matched.id]);
  await startStudentSession(matched.id);
  await audit({ kind: "student", id: matched.id }, "student.login", matched.class_id);
  return ok();
});
