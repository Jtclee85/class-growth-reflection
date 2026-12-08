import Link from "next/link";
import { q } from "@/lib/db";
import { loadTeacher } from "@/lib/teacher-view";
import { TeacherTop } from "@/components/TeacherChrome";
import { CreateClassForm } from "@/components/Forms";
import { teacherAiStatus } from "@/lib/ai";

export const metadata = { title: "학급" };

export default async function TeacherHome() {
  const t = await loadTeacher();
  const classes = await q<{ id: string; school_year: number; name: string; role: string; students: number; archived_at: string | null; class_code: string }>(
    `SELECT c.id, c.school_year, c.name, ct.role, c.archived_at, c.class_code,
            (SELECT count(*)::int FROM students s WHERE s.class_id = c.id) AS students
     FROM classes c JOIN class_teachers ct ON ct.class_id = c.id AND ct.teacher_id = $1
     ORDER BY c.archived_at NULLS FIRST, c.school_year DESC, c.name`,
    [t.id],
  );
  const ai = await teacherAiStatus(t.id);
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <h1>내 학급</h1>
      <div className={`notice ${ai.configured ? "notice-ok" : ""}`} style={{ marginBottom: 16 }}>
        {ai.configured ? `AI 코칭·행특 초안에 내 ${ai.provider === "openai" ? "OpenAI" : "Gemini"} 키(${ai.keyHint})를 씁니다.` : "AI 키가 없어 코칭과 행특 초안은 규칙 기반 문장으로 만들어집니다."}{" "}
        <Link href="/teacher/settings">키 관리</Link>
      </div>
      {classes.length ? (
        <div className="table-wrap" style={{ marginBottom: 24 }}>
          <table>
            <thead><tr><th>학년도</th><th>학급</th><th>학급 코드</th><th className="num">학생</th><th>상태</th></tr></thead>
            <tbody>
              {classes.map((c) => (
                <tr key={c.id}>
                  <td>{c.school_year}</td>
                  <td><Link href={`/teacher/classes/${c.id}`}>{c.name}</Link></td>
                  <td><code>{c.class_code}</code></td>
                  <td className="num">{c.students}</td>
                                    <td>{c.archived_at ? <span className="tag">보관됨</span> : <span className="tag tag-ok">사용 중</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="empty" style={{ marginBottom: 24 }}>아직 학급이 없습니다. 아래에서 학급을 만들어 시작하세요.</div>}
      <div className="stack">
        <CreateClassForm />
      </div>
    </main>
  );
}
