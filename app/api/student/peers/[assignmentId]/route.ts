import { z } from "zod";
import { q1 } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireStudent } from "@/lib/session";
import { assertWritable, requireOwnAssignment, studentPeriod } from "@/lib/student-access";
import { checkPeer, emptyPeer } from "@/lib/survey";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ assignmentId: string }> };

export const GET = route(async (_req, ctx: Ctx) => {
  const s = await requireStudent();
  const p = await studentPeriod(s);
  const a = await requireOwnAssignment(s, p, (await ctx.params).assignmentId);
  const row = await q1<{ answers: unknown; status: string; revision: number }>(
    `SELECT answers, status, revision FROM peer_responses WHERE assignment_id = $1`,
    [a.id],
  );
  return ok({ target: { name: a.target_name }, answers: row?.answers ?? emptyPeer(), status: row?.status ?? "none", revision: row?.revision ?? 0 });
});

const schema = z.object({ action: z.enum(["save", "submit"]), revision: z.number().int().min(0), answers: z.unknown() });

export const PUT = route(async (req, ctx: Ctx) => {
  const s = await requireStudent();
  const p = await studentPeriod(s);
  assertWritable(p);
  const a = await requireOwnAssignment(s, p, (await ctx.params).assignmentId);
  const input = schema.parse(await body(req));
  const { answers, problems } = checkPeer(p.config, input.answers, input.action === "submit" ? "submit" : "draft");
  if (problems.length) return ok({ error: "아직 채우지 않은 곳이 있어요.", problems }, 422);

  const current = await q1<{ status: string; revision: number }>(`SELECT status, revision FROM peer_responses WHERE assignment_id = $1`, [a.id]);
  if (current?.status === "submitted" && !p.allow_edit_after_submit) {
    throw new HttpError(409, "이미 제출했어요. 제출 후에는 고칠 수 없어요.", "already_submitted");
  }
  const newStatus = input.action === "submit" || current?.status === "submitted" ? "submitted" : "draft";
  let row: { revision: number; status: string } | null;
  if (!current) {
    row = await q1(
      `INSERT INTO peer_responses (assignment_id, answers, status, submitted_at)
       VALUES ($1, $2, $3, CASE WHEN $3 = 'submitted' THEN now() END)
       ON CONFLICT (assignment_id) DO NOTHING RETURNING revision, status`,
      [a.id, JSON.stringify(answers), newStatus],
    );
  } else {
    // 제출 후 수정되면 revision 이 올라가 기존 교사 검토는 자동으로 '재검토 필요'가 된다.
    row = await q1(
      `UPDATE peer_responses SET answers = $3, status = $4, revision = revision + 1, updated_at = now(),
         submitted_at = CASE WHEN $4 = 'submitted' AND submitted_at IS NULL THEN now() ELSE submitted_at END
       WHERE assignment_id = $1 AND revision = $2 AND (status = 'draft' OR $5::boolean)
       RETURNING revision, status`,
      [a.id, input.revision, JSON.stringify(answers), newStatus, p.allow_edit_after_submit],
    );
  }
  if (!row) throw new HttpError(409, "다른 화면에서 먼저 저장됐어요. 새로고침한 뒤 다시 확인해 주세요.", "conflict");
  if (input.action === "submit") await audit({ kind: "student", id: s.id }, "peer.submit", s.classId, { period_id: p.id, assignment_id: a.id });
  return ok({ status: row.status, revision: row.revision });
});
