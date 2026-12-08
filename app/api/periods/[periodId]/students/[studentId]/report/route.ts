import { z } from "zod";
import { q } from "@/lib/db";
import { body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requirePeriodForTeacher, requireStudentInClass } from "@/lib/authz";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ periodId: string; studentId: string }> };

/** 교사가 확인·수정한 최종 참고 문장 저장 */
export const PUT = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const { periodId, studentId } = await ctx.params;
  const p = await requirePeriodForTeacher(t, periodId);
  const st = await requireStudentInClass(p.class_id, studentId);
  const input = z.object({ finalText: z.string().max(3000), confirmed: z.boolean() }).parse(await body(req));
  await q(
    `INSERT INTO teacher_reports (period_id, student_id, final_text, status, confirmed_by, confirmed_at, updated_at)
     VALUES ($1, $2, $3, $4, CASE WHEN $4 = 'confirmed' THEN $5::uuid END, CASE WHEN $4 = 'confirmed' THEN now() END, now())
     ON CONFLICT (period_id, student_id) DO UPDATE SET final_text = EXCLUDED.final_text, status = EXCLUDED.status,
       confirmed_by = EXCLUDED.confirmed_by, confirmed_at = EXCLUDED.confirmed_at, updated_at = now()`,
    [p.id, st.id, input.finalText.trim(), input.confirmed ? "confirmed" : "draft", t.id],
  );
  await audit(t, "report.save", p.class_id, { period_id: p.id, student_id: st.id, confirmed: input.confirmed });
  return ok();
});
