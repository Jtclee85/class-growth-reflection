import { z } from "zod";
import { q1 } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { assertUuid, requireClass, requireStudentInClass } from "@/lib/authz";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ classId: string; studentId: string }> };

const schema = z.object({
  observedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  context: z.string().trim().min(1).max(200),
  behavior: z.string().trim().min(1).max(1000),
  changeNote: z.string().trim().max(1000).optional(),
  periodId: z.string().optional(),
});

export const POST = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const { classId, studentId } = await ctx.params;
  const cls = await requireClass(t, classId);
  const st = await requireStudentInClass(cls.id, studentId);
  const input = schema.parse(await body(req));
  let periodId: string | null = null;
  if (input.periodId) {
    periodId = assertUuid(input.periodId, "평가 기간");
    if (!(await q1(`SELECT 1 FROM evaluation_periods WHERE id = $1 AND class_id = $2`, [periodId, cls.id]))) throw new HttpError(404, "평가 기간을 찾을 수 없습니다.");
  }
  const row = await q1<{ id: string }>(
    `INSERT INTO observations (class_id, student_id, period_id, observed_on, context, behavior, change_note, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [cls.id, st.id, periodId, input.observedOn, input.context, input.behavior, input.changeNote ?? "", t.id],
  );
  await audit(t, "observation.create", cls.id, { student_id: st.id });
  return ok({ id: row!.id }, 201);
});
