import { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requirePeriodForTeacher } from "@/lib/authz";
import { configSchema } from "@/lib/survey";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ periodId: string }> };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const schema = z.object({
  title: z.string().trim().min(1).max(60).optional(),
  startsOn: date.optional(),
  endsOn: date.optional(),
  status: z.enum(["draft", "open", "closed"]).optional(),
  peerMode: z.enum(["assigned", "whole_class"]).optional(),
  peersPerStudent: z.number().int().min(1).max(40).optional(),
  allowEditAfterSubmit: z.boolean().optional(),
  minPeerResponses: z.number().int().min(2).max(20).optional(),
  resultsReleased: z.boolean().optional(),
  config: configSchema.optional(),
});

export const PATCH = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const p = await requirePeriodForTeacher(t, (await ctx.params).periodId);
  const input = schema.parse(await body(req));
  const startsOn = input.startsOn ?? p.starts_on;
  const endsOn = input.endsOn ?? p.ends_on;
  if (endsOn < startsOn) throw new HttpError(400, "끝나는 날이 시작일보다 빠릅니다.");

  if (input.config) {
    // 이미 응답이 있으면 항목·문항 키를 지우거나 바꿀 수 없다(이름·설명·글자 수는 변경 가능).
    const answered = await q1(
      `SELECT 1 FROM self_evaluations WHERE period_id = $1
       UNION ALL SELECT 1 FROM peer_responses r JOIN peer_assignments a ON a.id = r.assignment_id WHERE a.period_id = $1 LIMIT 1`,
      [p.id],
    );
    if (answered) {
      const keep = (a: { key: string }[], b: { key: string }[]) => a.every((x) => b.some((y) => y.key === x.key));
      if (!keep(p.config.traits, input.config.traits) || !keep(p.config.self.texts, input.config.self.texts) || !keep(p.config.peer.texts, input.config.peer.texts)) {
        throw new HttpError(409, "이미 응답이 있어 기존 항목이나 문항을 삭제할 수 없습니다. 이름과 설명만 바꿀 수 있습니다.");
      }
    }
  }

  await tx(async (c) => {
    await q(
      `UPDATE evaluation_periods SET
         title = COALESCE($2, title), starts_on = $3, ends_on = $4, status = COALESCE($5, status),
         peer_mode = COALESCE($6, peer_mode), peers_per_student = COALESCE($7, peers_per_student),
         allow_edit_after_submit = COALESCE($8, allow_edit_after_submit), min_peer_responses = COALESCE($9, min_peer_responses),
         config = COALESCE($10, config)
       WHERE id = $1`,
      [p.id, input.title ?? null, startsOn, endsOn, input.status ?? null, input.peerMode ?? null, input.peersPerStudent ?? null,
       input.allowEditAfterSubmit ?? null, input.minPeerResponses ?? null, input.config ? JSON.stringify(input.config) : null],
      c,
    );
    if (input.resultsReleased !== undefined && input.resultsReleased !== p.results_released) {
      await q(
        `UPDATE evaluation_periods SET results_released = $2, released_at = CASE WHEN $2 THEN now() END, released_by = CASE WHEN $2 THEN $3::uuid END WHERE id = $1`,
        [p.id, input.resultsReleased, t.id],
        c,
      );
      await audit(t, input.resultsReleased ? "results.release" : "results.unrelease", p.class_id, { period_id: p.id }, c);
    }
    await audit(t, "period.update", p.class_id, { period_id: p.id, fields: Object.keys(input) }, c);
  });
  return ok();
});
