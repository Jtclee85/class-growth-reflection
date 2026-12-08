import { q, tx } from "@/lib/db";
import { HttpError, ok, route } from "@/lib/http";
import { requireStudent } from "@/lib/session";
import { assertWritable, studentPeriod } from "@/lib/student-access";
import { addExtraAssignment } from "@/lib/assign";
import { audit } from "@/lib/audit";

/** 친구 1명 더 평가하기: 지금 배정된 평가를 모두 제출했을 때만 무작위로 1명을 더 받는다(한 번에 1명, 횟수 제한 없음). */
export const POST = route(async () => {
  const s = await requireStudent();
  if (s.status !== "active") throw new HttpError(403, "이번에는 친구 평가 대상이 아니에요.");
  const p = await studentPeriod(s);
  assertWritable(p);
  const a = await tx(async (c) => {
    // 같은 학생의 동시 요청(두 번 누르기)을 한 줄로 세운다
    await q(`SELECT id FROM students WHERE id = $1 FOR UPDATE`, [s.id], c);
    const pending = await q(
      `SELECT 1 FROM peer_assignments a JOIN students t ON t.id = a.target_id
       LEFT JOIN peer_responses r ON r.assignment_id = a.id
       WHERE a.period_id = $1 AND a.evaluator_id = $2 AND a.active AND t.status = 'active'
         AND (r.status IS NULL OR r.status <> 'submitted') LIMIT 1`,
      [p.id, s.id],
      c,
    );
    if (pending.length) throw new HttpError(409, "지금 평가하고 있는 친구를 먼저 제출해 주세요.", "pending");
    const row = await addExtraAssignment(c, p.id, s.classId, s.id);
    if (!row) throw new HttpError(409, "우리 반 친구를 모두 평가했어요. 고마워요!", "none_left");
    await audit({ kind: "student", id: s.id }, "peer.extra_assign", s.classId, { period_id: p.id }, c);
    return row;
  });
  return ok({ id: a.id }, 201);
});
