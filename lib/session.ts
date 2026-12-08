import { cookies } from "next/headers";
import { q, q1 } from "./db";
import { newToken, sha256 } from "./security";
import { HttpError } from "./http";

const TEACHER_COOKIE = "cg_teacher";
const STUDENT_COOKIE = "cg_student";
const TEACHER_TTL_H = 12;
const STUDENT_TTL_H = 3;

export type TeacherSession = { kind: "teacher"; id: string; email: string; name: string; isAdmin: boolean };
export type StudentSession = {
  kind: "student";
  id: string;
  classId: string;
  name: string;
  number: number;
  status: string;
};

function cookieOpts(hours: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: hours * 3600,
  };
}

export async function startTeacherSession(teacherId: string) {
  const token = newToken();
  await q(
    `INSERT INTO sessions (token_hash, kind, teacher_id, expires_at)
     VALUES ($1, 'teacher', $2, now() + make_interval(hours => $3))`,
    [sha256(token), teacherId, TEACHER_TTL_H],
  );
  (await cookies()).set(TEACHER_COOKIE, token, cookieOpts(TEACHER_TTL_H));
}

export async function startStudentSession(studentId: string) {
  const token = newToken();
  await q(
    `INSERT INTO sessions (token_hash, kind, student_id, expires_at)
     VALUES ($1, 'student', $2, now() + make_interval(hours => $3))`,
    [sha256(token), studentId, STUDENT_TTL_H],
  );
  (await cookies()).set(STUDENT_COOKIE, token, cookieOpts(STUDENT_TTL_H));
}

export async function endSession(kind: "teacher" | "student") {
  const jar = await cookies();
  const name = kind === "teacher" ? TEACHER_COOKIE : STUDENT_COOKIE;
  const token = jar.get(name)?.value;
  if (token) await q(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(token)]);
  jar.delete(name);
}

export async function getTeacher(): Promise<TeacherSession | null> {
  const token = (await cookies()).get(TEACHER_COOKIE)?.value;
  if (!token) return null;
  const row = await q1<{ id: string; email: string; display_name: string }>(
    `SELECT t.id, t.email, t.display_name FROM sessions s JOIN teachers t ON t.id = s.teacher_id
     WHERE s.token_hash = $1 AND s.kind = 'teacher' AND s.expires_at > now()`,
    [sha256(token)],
  );
  if (!row) return null;
  // 승인 목록에서 빠진 교사는 기존 세션도 즉시 무효
  const { isApprovedTeacher, isAdminEmail } = await import("./teachers");
  if (!(await isApprovedTeacher(row.email))) return null;
  return { kind: "teacher", id: row.id, email: row.email, name: row.display_name, isAdmin: isAdminEmail(row.email) };
}

export async function getStudent(): Promise<StudentSession | null> {
  const token = (await cookies()).get(STUDENT_COOKIE)?.value;
  if (!token) return null;
  const row = await q1<{ id: string; class_id: string; name: string; number: number; status: string }>(
    `SELECT st.id, st.class_id, st.name, st.number, st.status
     FROM sessions s JOIN students st ON st.id = s.student_id
     JOIN classes c ON c.id = st.class_id
     WHERE s.token_hash = $1 AND s.kind = 'student' AND s.expires_at > now()
       AND c.archived_at IS NULL AND st.status IN ('active', 'absent')`,
    [sha256(token)],
  );
  if (!row) return null;
  return { kind: "student", id: row.id, classId: row.class_id, name: row.name, number: row.number, status: row.status };
}

export async function requireTeacher(): Promise<TeacherSession> {
  const t = await getTeacher();
  if (!t) throw new HttpError(401, "교사 로그인이 필요합니다.");
  return t;
}

export async function requireStudent(): Promise<StudentSession> {
  const s = await getStudent();
  if (!s) throw new HttpError(401, "학생 로그인이 필요합니다.");
  return s;
}
