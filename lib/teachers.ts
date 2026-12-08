import { adminEmails, envTeacherEmails } from "./env";
import { q1 } from "./db";

export function isAdminEmail(email: string) {
  return adminEmails().includes(email.toLowerCase());
}

export async function isApprovedTeacher(email: string): Promise<boolean> {
  const e = email.toLowerCase();
  if (envTeacherEmails().includes(e) || isAdminEmail(e)) return true;
  return Boolean(await q1(`SELECT 1 FROM approved_teacher_emails WHERE email = $1`, [e]));
}

export async function upsertTeacher(email: string, name: string) {
  return (await q1<{ id: string }>(
    `INSERT INTO teachers (email, display_name, last_login_at) VALUES ($1, $2, now())
     ON CONFLICT (email) DO UPDATE SET last_login_at = now(),
       display_name = CASE WHEN EXCLUDED.display_name <> '' THEN EXCLUDED.display_name ELSE teachers.display_name END
     RETURNING id`,
    [email.toLowerCase(), name],
  ))!;
}
