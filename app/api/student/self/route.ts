import { z } from "zod";
import { q1 } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireStudent } from "@/lib/session";
import { assertWritable, studentPeriod } from "@/lib/student-access";
import { checkSelf, emptySelf } from "@/lib/survey";
import { audit } from "@/lib/audit";

export const GET = route(async () => {
  const s = await requireStudent();
  const p = await studentPeriod(s);
  const row = await q1<{ answers: unknown; status: string; revision: number; updated_at: string }>(
    `SELECT answers, status, revision, updated_at FROM self_evaluations WHERE period_id = $1 AND student_id = $2`,
    [p.id, s.id],
  );
  return ok({ answers: row?.answers ?? emptySelf(), status: row?.status ?? "none", revision: row?.revision ?? 0, updatedAt: row?.updated_at ?? null });
});

const schema = z.object({ action: z.enum(["save", "submit"]), revision: z.number().int().min(0), answers: z.unknown() });

export const PUT = route(async (req) => {
  const s = await requireStudent();
  const p = await studentPeriod(s);
  assertWritable(p);
  const input = schema.parse(await body(req));
  const { answers, problems } = checkSelf(p.config, input.answers, input.action === "submit" ? "submit" : "draft");
  if (problems.length) return ok({ error: "아직 채우지 않은 곳이 있어요.", problems }, 422);

  const current = await q1<{ status: string; revision: number }>(
    `SELECT status, revision FROM self_evaluations WHERE period_id = $1 AND student_id = $2`,
    [p.id, s.id],
  );
  if (current?.status === "submitted" && !p.allow_edit_after_submit) {
    throw new HttpError(409, "이미 제출했어요. 제출 후에는 고칠 수 없어요.", "already_submitted");
  }
  const newStatus = input.action === "submit" || current?.status === "submitted" ? "submitted" : "draft";

  let row: { revision: number; status: string; updated_at: string } | null;
  if (!current) {
    row = await q1(
      `INSERT INTO self_evaluations (period_id, class_id, student_id, answers, status, submitted_at)
       VALUES ($1, $2, $3, $4, $5, CASE WHEN $5 = 'submitted' THEN now() END)
       ON CONFLICT (period_id, student_id) DO NOTHING
       RETURNING revision, status, updated_at`,
      [p.id, s.classId, s.id, JSON.stringify(answers), newStatus],
    );
  } else {
    // revision 이 맞을 때만 갱신 (다른 기기·중복 요청 덮어쓰기 방지)
    row = await q1(
      `UPDATE self_evaluations SET answers = $4, status = $5, revision = revision + 1, updated_at = now(),
         submitted_at = CASE WHEN $5 = 'submitted' AND submitted_at IS NULL THEN now() ELSE submitted_at END
       WHERE period_id = $1 AND student_id = $2 AND revision = $3
         AND (status = 'draft' OR $6::boolean)
       RETURNING revision, status, updated_at`,
      [p.id, s.id, input.revision, JSON.stringify(answers), newStatus, p.allow_edit_after_submit],
    );
  }
  if (!row) throw new HttpError(409, "다른 화면에서 먼저 저장됐어요. 새로고침한 뒤 다시 확인해 주세요.", "conflict");
  if (input.action === "submit") await audit({ kind: "student", id: s.id }, "self.submit", s.classId, { period_id: p.id, revision: row.revision });
  return ok({ status: row.status, revision: row.revision, updatedAt: row.updated_at });
});
