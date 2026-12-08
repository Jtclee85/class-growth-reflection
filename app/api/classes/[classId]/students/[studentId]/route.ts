import { z } from "zod";
import { q, tx } from "@/lib/db";
import { body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requireClass, requireStudentInClass } from "@/lib/authz";
import { syncAssignments } from "@/lib/assign";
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
      const periods = await q<{ id: string; peers_per_student: number; peer_mode: "assigned" | "whole_class" }>(
        `SELECT id, peers_per_student, peer_mode FROM evaluation_periods WHERE class_id = $1 AND status <> 'closed'`,
        [cls.id],
        c,
      );
      for (const p of periods) {
        const has = await q(`SELECT 1 FROM peer_assignments WHERE period_id = $1 LIMIT 1`, [p.id], c);
        if (has.length) synced.push(await syncAssignments(c, p.id, cls.id, p.peers_per_student, p.peer_mode));
      }
    }
    await audit(t, "student.update", cls.id, { student_id: st.id, fields: Object.keys(input), status: input.status }, c);
    return synced;
  });
  return ok({ synced: result });
});
