import { z } from "zod";
import { body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requirePeriodForTeacher, requireStudentInClass } from "@/lib/authz";
import { generateCoaching } from "@/lib/generate";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ periodId: string; studentId: string }> };

export const maxDuration = 60;

export const POST = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const { periodId, studentId } = await ctx.params;
  const p = await requirePeriodForTeacher(t, periodId);
  const st = await requireStudentInClass(p.class_id, studentId);
  const { useAi } = z.object({ useAi: z.boolean().default(true) }).parse(await body(req));
  const r = await generateCoaching(p, st.id, useAi);
  await audit(t, "coaching.generate", p.class_id, { period_id: p.id, student_id: st.id, source: r.source, ai_failed: Boolean(r.error) });
  return ok(r);
});
