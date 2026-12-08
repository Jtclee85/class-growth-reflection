import { z } from "zod";
import { q, q1 } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requireClass } from "@/lib/authz";
import { isApprovedTeacher } from "@/lib/teachers";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ classId: string }> };

/** 다른 승인 교사에게 학급 편집 권한 부여 (소유 교사만) */
export const POST = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const cls = await requireClass(t, (await ctx.params).classId);
  if (cls.role !== "owner") throw new HttpError(403, "학급을 만든 교사만 권한을 줄 수 있습니다.");
  const { email } = z.object({ email: z.string().email() }).parse(await body(req));
  const e = email.toLowerCase();
  if (!(await isApprovedTeacher(e))) throw new HttpError(400, "승인된 교사 계정만 추가할 수 있습니다.");
  const other = await q1<{ id: string }>(
    `INSERT INTO teachers (email) VALUES ($1) ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id`,
    [e],
  );
  await q(`INSERT INTO class_teachers (class_id, teacher_id, role) VALUES ($1, $2, 'editor') ON CONFLICT DO NOTHING`, [cls.id, other!.id]);
  await audit(t, "class.teacher.add", cls.id, { email: e });
  return ok();
});
