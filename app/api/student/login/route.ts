import { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { hmac, normalizeCode, normalizeName } from "@/lib/security";
import { startStudentSession } from "@/lib/session";
import { allowAttempt, clientIp, recordAttempt } from "@/lib/throttle";
import { resyncOpenPeriods } from "@/lib/assign";
import { audit } from "@/lib/audit";

const schema = z.object({
  classCode: z.string().max(20),
  name: z.string().max(40),
  number: z.number().int().min(1).max(99).optional(),
});

const MAX_STUDENTS = 60;
// 한글·영문 이름만 (공백 허용). 숫자·기호가 든 장난 입력을 막는다.
const NAME_RE = /^[\p{Script=Hangul}A-Za-z][\p{Script=Hangul}A-Za-z ]{0,18}[\p{Script=Hangul}A-Za-z]$/u;

/**
 * 학생 입장: 학급 코드 + 이름.
 * - 명단에 같은 이름이 있으면 그 학생으로 들어온다(동명이인이면 번호로 구분).
 * - 없으면, 교사가 등록을 열어 둔 동안에는 명단에 새로 등록하고 들어온다.
 */
export const POST = route(async (req) => {
  const input = schema.parse(await body(req));
  const classCode = normalizeCode(input.classCode);
  const displayName = input.name.normalize("NFC").trim().replace(/\s+/g, " ");
  const name = normalizeName(displayName);
  const ipBucket = `ip:${hmac(clientIp(req))}`;
  // 실패는 IP 당 15분 30회까지 (학급 코드 추측 방지)
  if (!(await allowAttempt(ipBucket, 30, 15))) throw new HttpError(429, "시도가 너무 많아요. 15분 뒤에 다시 하거나 선생님께 알려 주세요.");

  const cls = await q1<{ id: string; registration_open: boolean }>(
    `SELECT id, registration_open FROM classes WHERE class_code = $1 AND archived_at IS NULL`,
    [classCode],
  );
  if (!cls) {
    await recordAttempt(ipBucket);
    throw new HttpError(401, "학급 코드를 다시 확인해 주세요.");
  }
  if (!name) throw new HttpError(400, "이름을 입력해 주세요.");

  const same = await q<{ id: string; number: number; status: string }>(
    `SELECT id, number, status FROM students WHERE class_id = $1 AND regexp_replace(name, '\\s', '', 'g') = $2 ORDER BY number`,
    [cls.id, name],
  );
  const usable = same.filter((s) => s.status === "active" || s.status === "absent");
  let studentId: string | null = null;
  if (usable.length === 1 && (!input.number || usable[0].number === input.number)) studentId = usable[0].id;
  else if (usable.length > 1) {
    const pick = usable.find((s) => s.number === input.number);
    if (!pick) throw new HttpError(409, "같은 이름의 친구가 있어요. 내 번호도 입력해 주세요.", "need_number");
    studentId = pick.id;
  } else if (usable.length === 1) {
    throw new HttpError(409, "번호가 명단과 달라요. 번호를 확인하거나 비워 두세요.", "need_number");
  } else if (same.length) {
    throw new HttpError(403, "지금은 들어올 수 없어요. 선생님께 알려 주세요.");
  }

  if (!studentId) {
    if (!cls.registration_open) throw new HttpError(403, "명단 등록이 마감되었어요. 이름을 다시 확인하거나 선생님께 알려 주세요.");
    if (!NAME_RE.test(displayName)) throw new HttpError(400, "이름은 한글 또는 영문으로 2~20자 입력해 주세요.");
    const regBucket = `register:${cls.id}`;
    if (!(await allowAttempt(regBucket, 80, 15))) throw new HttpError(429, "지금 등록하는 친구가 너무 많아요. 잠시 뒤에 다시 해 주세요.");
    studentId = await tx(async (c) => {
      // 같은 학급의 동시 등록을 한 줄로 세워 번호·이름 중복을 막는다.
      await q(`SELECT id FROM classes WHERE id = $1 FOR UPDATE`, [cls.id], c);
      const again = await q1<{ id: string }>(
        `SELECT id FROM students WHERE class_id = $1 AND regexp_replace(name, '\\s', '', 'g') = $2 AND status IN ('active', 'absent') LIMIT 1`,
        [cls.id, name],
        c,
      );
      if (again) return again.id;
      const n = await q1<{ count: number; next: number }>(
        `SELECT count(*)::int AS count, COALESCE(max(number), 0)::int + 1 AS next FROM students WHERE class_id = $1`,
        [cls.id],
        c,
      );
      if (n!.count >= MAX_STUDENTS || n!.next > 99) throw new HttpError(409, "학급 인원이 가득 찼어요. 선생님께 알려 주세요.");
      const wanted = input.number && !(await q1(`SELECT 1 FROM students WHERE class_id = $1 AND number = $2`, [cls.id, input.number], c)) ? input.number : n!.next;
      const row = (await q1<{ id: string }>(
        `INSERT INTO students (class_id, number, name, self_registered) VALUES ($1, $2, $3, true) RETURNING id`,
        [cls.id, wanted, displayName],
        c,
      ))!;
      await resyncOpenPeriods(c, cls.id);
      await audit({ kind: "student", id: row.id }, "student.self_register", cls.id, {}, c);
      return row.id;
    });
    await recordAttempt(regBucket);
  }

  await q(`UPDATE students SET last_login_at = now() WHERE id = $1`, [studentId]);
  await startStudentSession(studentId);
  await audit({ kind: "student", id: studentId }, "student.login", cls.id);
  return ok();
});
