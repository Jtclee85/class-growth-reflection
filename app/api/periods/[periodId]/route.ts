import { z } from "zod";
import { q, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requirePeriodForTeacher } from "@/lib/authz";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ periodId: string }> };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const schema = z.object({
  title: z.string().trim().min(1).max(60).optional(),
  startsOn: date.optional(),
  endsOn: date.optional(),
  status: z.enum(["draft", "open", "closed"]).optional(),
  resultsReleased: z.boolean().optional(),
});

export const PATCH = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const p = await requirePeriodForTeacher(t, (await ctx.params).periodId);
  const input = schema.parse(await body(req));
  const startsOn = input.startsOn ?? p.starts_on;
  const endsOn = input.endsOn ?? p.ends_on;
  if (endsOn < startsOn) throw new HttpError(400, "끝나는 날이 시작일보다 빠릅니다.");

  await tx(async (c) => {
    await q(
      `UPDATE evaluation_periods SET
         title = COALESCE($2, title), starts_on = $3, ends_on = $4, status = COALESCE($5, status)
       WHERE id = $1`,
      [p.id, input.title ?? null, startsOn, endsOn, input.status ?? null],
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
