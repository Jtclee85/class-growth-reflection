import { z } from "zod";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requirePeriodForTeacher, requireStudentInClass } from "@/lib/authz";
import { generateCoaching } from "@/lib/generate";
import { audit } from "@/lib/audit";
import { teacherAiConfig } from "@/lib/ai";


type Ctx = { params: Promise<{ periodId: string; studentId: string }> };

export const maxDuration = 60;

export const POST = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const { periodId, studentId } = await ctx.params;
  const p = await requirePeriodForTeacher(t, periodId);
  const st = await requireStudentInClass(p.class_id, studentId);
  const { useAi } = z.object({ useAi: z.boolean().default(true) }).parse(await body(req));
  // AI 는 요청한 교사 본인이 등록한 키로만 호출한다.
  const ai = useAi ? await teacherAiConfig(t.id) : null;
  if (useAi && !ai) throw new HttpError(400, "AI 키가 등록되지 않았습니다. 내 설정에서 키를 등록하거나 규칙 기반으로 만드세요.");
  const r = await generateCoaching(p, st.id, ai);
  await audit(t, "coaching.generate", p.class_id, { period_id: p.id, student_id: st.id, source: r.source, ai_failed: Boolean(r.error) });
  return ok(r);
});
