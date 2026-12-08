import { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { assertUuid, requirePeriodForTeacher, requireStudentInClass } from "@/lib/authz";
import { syncAssignments } from "@/lib/assign";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ periodId: string }> };

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("reset") }),
  z.object({ action: z.literal("add"), evaluatorId: z.string(), targetId: z.string() }),
  z.object({ action: z.literal("remove"), assignmentId: z.string() }),
]);

export const POST = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const p = await requirePeriodForTeacher(t, (await ctx.params).periodId);
  const input = schema.parse(await body(req));
  if (input.action === "sync" || input.action === "reset") {
    const r = await tx(async (c) => {
      await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [p.id], c);
      const out = await syncAssignments(c, p.id, p.class_id, p.peers_per_student, p.peer_mode, input.action === "reset");
      await audit(t, `assignments.${input.action}`, p.class_id, { period_id: p.id, ...out }, c);
      return out;
    });
    return ok(r);
  }
  if (input.action === "add") {
    const ev = await requireStudentInClass(p.class_id, input.evaluatorId);
    const tg = await requireStudentInClass(p.class_id, input.targetId);
    if (ev.id === tg.id) throw new HttpError(400, "자기 자신은 평가 대상으로 배정할 수 없습니다.");
    if (ev.status !== "active" || tg.status !== "active") throw new HttpError(400, "참여 중인 학생끼리만 배정할 수 있습니다.");
    await q(
      `INSERT INTO peer_assignments (period_id, class_id, evaluator_id, target_id, source, active) VALUES ($1, $2, $3, $4, 'teacher', true)
       ON CONFLICT (period_id, evaluator_id, target_id) DO UPDATE SET active = true, source = 'teacher'`,
      [p.id, p.class_id, ev.id, tg.id],
    );
    await audit(t, "assignments.add", p.class_id, { period_id: p.id });
    return ok();
  }
  const id = assertUuid(input.assignmentId, "배정");
  const a = await q1<{ submitted: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM peer_responses r WHERE r.assignment_id = a.id AND r.status = 'submitted') AS submitted
     FROM peer_assignments a WHERE a.id = $1 AND a.period_id = $2`,
    [id, p.id],
  );
  if (!a) throw new HttpError(404, "배정을 찾을 수 없습니다.");
  await q(`UPDATE peer_assignments SET active = false WHERE id = $1`, [id]);
  await audit(t, "assignments.remove", p.class_id, { period_id: p.id, had_submission: a.submitted });
  return ok({ hadSubmission: a.submitted });
});
