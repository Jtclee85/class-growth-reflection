import { z } from "zod";
import { q, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requireClass, requireStudentInClass } from "@/lib/authz";
import { resyncOpenPeriods } from "@/lib/assign";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ classId: string; studentId: string }> };

const schema = z.object({
  name: z.string().trim().min(1).max(30).optional(),
  number: z.number().int().min(1).max(99).optional(),
  status: z.enum(["active", "absent", "excluded", "transferred_out"]).optional(),
});

/** 학생 정보·참여 상태 변경. 상태가 바뀌면 열린 평가 기간의 동료평가 배정을 다시 맞춘다. */
export const PATCH = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const { classId, studentId } = await ctx.params;
  const cls = await requireClass(t, classId);
  const st = await requireStudentInClass(cls.id, studentId);
  const input = schema.parse(await body(req));
  const result = await tx(async (c) => {
    if (input.name) await q(`UPDATE students SET name = $2 WHERE id = $1`, [st.id, input.name], c);
    if (input.number) await q(`UPDATE students SET number = $2 WHERE id = $1`, [st.id, input.number], c);
    const synced = [];
    if (input.status && input.status !== st.status) {
      await q(`UPDATE students SET status = $2 WHERE id = $1`, [st.id, input.status], c);
      if (input.status === "excluded" || input.status === "transferred_out") await q(`DELETE FROM sessions WHERE student_id = $1`, [st.id], c);
      synced.push(...(await resyncOpenPeriods(c, cls.id)));
    }
    await audit(t, "student.update", cls.id, { student_id: st.id, fields: Object.keys(input), status: input.status }, c);
    return synced;
  });
  return ok({ synced: result });
});

/** 잘못 등록된 학생 삭제(오타·장난 등록). 응답이 있는 학생은 지우지 않고 ‘참여 제외’를 쓰게 한다. */
export const DELETE = route(async (_req, ctx: Ctx) => {
  const t = await requireTeacher();
  const { classId, studentId } = await ctx.params;
  const cls = await requireClass(t, classId);
  const st = await requireStudentInClass(cls.id, studentId);
  await tx(async (c) => {
    const used = await q(
      `SELECT 1 FROM self_evaluations WHERE student_id = $1
       UNION ALL SELECT 1 FROM peer_responses r JOIN peer_assignments a ON a.id = r.assignment_id WHERE a.evaluator_id = $1 OR a.target_id = $1
       UNION ALL SELECT 1 FROM observations WHERE student_id = $1 LIMIT 1`,
      [st.id],
      c,
    );
    if (used.length) throw new HttpError(409, "이미 응답이나 기록이 있는 학생은 지울 수 없습니다. ‘참여 제외’로 바꾸세요.");
    await q(`DELETE FROM sessions WHERE student_id = $1`, [st.id], c);
    await q(`DELETE FROM students WHERE id = $1`, [st.id], c);
    await resyncOpenPeriods(c, cls.id);
    await audit(t, "student.delete", cls.id, { student_id: st.id }, c);
  });
  return ok({ deleted: true });
});
