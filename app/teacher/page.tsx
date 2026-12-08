import Link from "next/link";
import { q } from "@/lib/db";
import { loadTeacher } from "@/lib/teacher-view";
import { TeacherTop } from "@/components/TeacherChrome";
import { CreateClassForm } from "@/components/Forms";
import { teacherAiStatus } from "@/lib/ai";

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
  const ai = await teacherAiStatus(t.id);
  return (
    <main className="shell-wide">
      <TeacherTop email={t.email} />
      <h1>내 학급</h1>
      {classes.length === 0 ? (
        <div className="panel" style={{ marginBottom: 16 }}>
          <h2>처음 쓰는 순서</h2>
          <ol className="bullets">
            <li>아래에서 학급을 만듭니다. 학급 코드는 자동으로 생깁니다.</li>
            <li>명단을 붙여 넣고 학생별 접속 코드를 발급해 인쇄합니다.</li>
            <li>평가 기간을 만들고 응답을 엽니다.</li>
            <li>학생에게 접속 주소, 학급 코드, 개인 접속 코드를 나눠 줍니다.</li>
          </ol>
        </div>
      ) : null}
      <div className={`notice ${ai.configured ? "notice-ok" : ""}`} style={{ marginBottom: 16 }}>
        {ai.configured ? `AI 코칭·행특 초안에 내 ${ai.provider === "openai" ? "OpenAI" : "Gemini"} 키(${ai.keyHint})를 씁니다.` : "AI 키가 등록되지 않아 코칭과 행특 초안은 규칙 기반 문장으로 만들어집니다."}{" "}
        <Link href="/teacher/settings">{ai.configured ? "키 관리" : "내 AI 키 등록하기"}</Link>
      </div>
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
      </div>
    </main>
  );
}
