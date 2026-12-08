import Link from "next/link";
import { headers } from "next/headers";
import { q } from "@/lib/db";
import { loadClass } from "@/lib/teacher-view";
import { ClassHeader, TeacherTop } from "@/components/TeacherChrome";
import { CreatePeriodForm } from "@/components/Forms";

export const metadata = { title: "평가 기간" };

export default async function ClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const { t, cls } = await loadClass((await params).classId);
  const periods = await q<{ id: string; title: string; starts_on: string; ends_on: string; status: string; results_released: boolean; self_submitted: number }>(
    `SELECT p.id, p.title, p.starts_on, p.ends_on, p.status, p.results_released,
            (SELECT count(*)::int FROM self_evaluations se WHERE se.period_id = p.id AND se.status = 'submitted') AS self_submitted
     FROM evaluation_periods p WHERE p.class_id = $1 ORDER BY p.starts_on DESC, p.created_at DESC`,
    [cls.id],
  );
  const studentCount = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM students WHERE class_id = $1 AND status IN ('active', 'absent')`, [cls.id]))[0].n;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const studentUrl = `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}/student`;
  const STATUS: Record<string, string> = { draft: "준비 중", open: "응답 받는 중", closed: "응답 마감" };
  return (
    <main className="shell-wide">
      <TeacherTop email={t.email} />
      <ClassHeader cls={cls} current="overview" />
      <section className="panel" style={{ marginBottom: 16 }} aria-labelledby="access">
        <h2 id="access">학생에게 알려 줄 접속 정보</h2>
        <dl className="kv">
          <dt>접속 주소</dt><dd><code>{studentUrl}</code></dd>
          <dt>학급 코드</dt><dd><strong className="code-big">{cls.class_code}</strong></dd>
          <dt>개인 접속 코드</dt><dd>학생마다 다릅니다. <Link href={`/teacher/classes/${cls.id}/roster`}>명단·접속 코드</Link>에서 발급해 카드로 인쇄하세요.</dd>
        </dl>
      </section>
      {studentCount === 0 ? <div className="notice notice-warn" style={{ marginBottom: 16 }}>아직 학생 명단이 없습니다. <Link href={`/teacher/classes/${cls.id}/roster`}>명단·접속 코드</Link>에서 먼저 등록하세요.</div> : null}
      {periods.length ? (
        <div className="table-wrap" style={{ marginBottom: 24 }}>
          <table>
            <thead><tr><th>평가 기간</th><th>기간</th><th>상태</th><th className="num">자기평가 제출</th><th>결과</th></tr></thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p.id}>
                  <td><Link href={`/teacher/classes/${cls.id}/periods/${p.id}`}>{p.title}</Link></td>
                  <td>{p.starts_on} ~ {p.ends_on}</td>
                  <td><span className={`tag ${p.status === "open" ? "tag-ok" : ""}`}>{STATUS[p.status]}</span></td>
                  <td className="num">{p.self_submitted}/{studentCount}</td>
                  <td>{p.results_released ? <span className="tag tag-accent">공개</span> : <span className="tag">비공개</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="empty" style={{ marginBottom: 24 }}>평가 기간이 없습니다.</div>}
      <CreatePeriodForm classId={cls.id} />
    </main>
  );
}
