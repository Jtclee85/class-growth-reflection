import { z } from "zod";
import { q } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { audit } from "@/lib/audit";

/** 관리자(ADMIN_EMAILS)만 교사 이메일을 승인·해제할 수 있다. */
export const POST = route(async (req) => {
  const t = await requireTeacher();
  if (!t.isAdmin) throw new HttpError(403, "관리자만 교사를 승인할 수 있습니다.");
  const input = z.object({ email: z.string().email().max(200), approve: z.boolean(), note: z.string().max(100).optional() }).parse(await body(req));
  const e = input.email.toLowerCase();
  if (input.approve) {
    await q(`INSERT INTO approved_teacher_emails (email, note) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE SET note = EXCLUDED.note`, [e, input.note ?? ""]);
  } else {
    await q(`DELETE FROM approved_teacher_emails WHERE email = $1`, [e]);
    await q(`DELETE FROM sessions WHERE teacher_id IN (SELECT id FROM teachers WHERE email = $1)`, [e]);
  }
  await audit(t, input.approve ? "admin.teacher.approve" : "admin.teacher.revoke", null, { email: e });
  return ok();
});
