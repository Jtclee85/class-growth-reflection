import Link from "next/link";
import { q } from "@/lib/db";
import { loadTeacher } from "@/lib/teacher-view";
import { TeacherTop } from "@/components/TeacherChrome";
import { ApproveTeacherForm, CreateClassForm } from "@/components/Forms";

export const metadata = { title: "학급" };

export default async function TeacherHome() {
  const t = await loadTeacher();
  const classes = await q<{ id: string; school_year: number; name: string; role: string; students: number; archived_at: string | null }>(
    `SELECT c.id, c.school_year, c.name, ct.role, c.archived_at,
            (SELECT count(*)::int FROM students s WHERE s.class_id = c.id) AS students
     FROM classes c JOIN class_teachers ct ON ct.class_id = c.id AND ct.teacher_id = $1
     ORDER BY c.archived_at NULLS FIRST, c.school_year DESC, c.name`,
    [t.id],
  );
  const approved = t.isAdmin ? await q<{ email: string }>(`SELECT email FROM approved_teacher_emails ORDER BY email`) : [];
  return (
    <main className="shell-wide">
      <TeacherTop email={t.email} />
      <h1>내 학급</h1>
      {classes.length ? (
        <div className="table-wrap" style={{ marginBottom: 24 }}>
          <table>
            <thead><tr><th>학년도</th><th>학급</th><th className="num">학생</th><th>권한</th><th>상태</th></tr></thead>
            <tbody>
              {classes.map((c) => (
                <tr key={c.id}>
                  <td>{c.school_year}</td>
                  <td><Link href={`/teacher/classes/${c.id}`}>{c.name}</Link></td>
                  <td className="num">{c.students}</td>
                  <td>{c.role === "owner" ? "담당" : "공동"}</td>
                  <td>{c.archived_at ? <span className="tag">보관됨</span> : <span className="tag tag-ok">사용 중</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="empty" style={{ marginBottom: 24 }}>아직 학급이 없습니다. 아래에서 학급을 만들어 시작하세요.</div>}
      <div className="stack">
        <CreateClassForm />
        {t.isAdmin ? (
          <>
            <ApproveTeacherForm />
            <p className="muted">DB 승인 목록: {approved.length ? approved.map((a) => a.email).join(", ") : "없음"} (환경 변수 TEACHER_ALLOWED_EMAILS 계정은 별도로 허용)</p>
          </>
        ) : null}
      </div>
    </main>
  );
}
