import { q1 } from "./db";

function list(v: string | undefined): string[] {
  return (v ?? "").split(",").map((s) => s.trim().toLowerCase().replace(/^@/, "")).filter(Boolean);
}

/**
 * 관리자 승인 없이, 이메일 인증이 된 Google 계정이면 누구나 교사로 쓸 수 있다.
 * 학교 도메인으로만 제한하고 싶으면 TEACHER_ALLOWED_DOMAINS(예: ice.go.kr)를 설정한다.
 */
export function teacherEmailAllowed(email: string): boolean {
  const domains = list(process.env.TEACHER_ALLOWED_DOMAINS);
  if (!domains.length) return true;
  const host = email.toLowerCase().split("@")[1] ?? "";
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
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
