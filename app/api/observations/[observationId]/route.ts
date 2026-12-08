import { q, q1 } from "@/lib/db";
import { HttpError, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { assertUuid } from "@/lib/authz";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ observationId: string }> };

export const DELETE = route(async (_req, ctx: Ctx) => {
  const t = await requireTeacher();
  const id = assertUuid((await ctx.params).observationId, "관찰 기록");
  const o = await q1<{ class_id: string }>(
    `SELECT o.class_id FROM observations o JOIN class_teachers ct ON ct.class_id = o.class_id AND ct.teacher_id = $2 WHERE o.id = $1`,
    [id, t.id],
  );
  if (!o) throw new HttpError(404, "관찰 기록을 찾을 수 없습니다.");
  await q(`DELETE FROM observations WHERE id = $1`, [id]);
  await audit(t, "observation.delete", o.class_id, {});
  return ok();
});
