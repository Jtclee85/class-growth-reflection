import { z } from "zod";
import { q, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requireClass } from "@/lib/authz";
import { newClassCode } from "@/lib/security";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ classId: string }> };

const patch = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  retentionUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  purposeNotice: z.string().max(3000).optional(),
  archived: z.boolean().optional(),
  regenerateClassCode: z.boolean().optional(),
  registrationOpen: z.boolean().optional(),
});

export const PATCH = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const cls = await requireClass(t, (await ctx.params).classId);
  const input = patch.parse(await body(req));
  if (input.name !== undefined) await q(`UPDATE classes SET name = $2 WHERE id = $1`, [cls.id, input.name]);
  if (input.retentionUntil !== undefined) await q(`UPDATE classes SET retention_until = $2 WHERE id = $1`, [cls.id, input.retentionUntil]);
  if (input.purposeNotice !== undefined) await q(`UPDATE classes SET purpose_notice = $2 WHERE id = $1`, [cls.id, input.purposeNotice]);
  if (input.archived !== undefined) {
    await q(`UPDATE classes SET archived_at = CASE WHEN $2 THEN now() END WHERE id = $1`, [cls.id, input.archived]);
    if (input.archived) await q(`DELETE FROM sessions WHERE student_id IN (SELECT id FROM students WHERE class_id = $1)`, [cls.id]);
  }
  if (input.registrationOpen !== undefined) {
    await q(`UPDATE classes SET registration_open = $2 WHERE id = $1`, [cls.id, input.registrationOpen]);
  }
  if (input.regenerateClassCode) {
    await q(`UPDATE classes SET class_code = $2 WHERE id = $1`, [cls.id, newClassCode()]);
  }
  await audit(t, "class.update", cls.id, { fields: Object.keys(input) });
  return ok();
});

/** 학급과 모든 학생 자료 영구 삭제 (소유 교사만, 학급명 확인 필요) */
export const DELETE = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const cls = await requireClass(t, (await ctx.params).classId);
  if (cls.role !== "owner") throw new HttpError(403, "학급을 만든 교사만 삭제할 수 있습니다.");
  const { confirmName } = z.object({ confirmName: z.string() }).parse(await body(req));
  if (confirmName.trim() !== cls.name) throw new HttpError(400, "학급명을 정확히 입력해 주세요.");
  await tx(async (c) => {
    const n = await q<{ n: number }>(`SELECT count(*)::int AS n FROM students WHERE class_id = $1`, [cls.id], c);
    await q(`DELETE FROM sessions WHERE student_id IN (SELECT id FROM students WHERE class_id = $1)`, [cls.id], c);
    await q(`DELETE FROM classes WHERE id = $1`, [cls.id], c);
    await audit(t, "class.delete", null, { deleted_class_id: cls.id, school_year: cls.school_year, students: n[0].n }, c);
  });
  return ok();
});
