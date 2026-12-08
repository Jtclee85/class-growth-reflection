import { loadPeriod } from "@/lib/teacher-view";
import { classProgress } from "@/lib/progress";
import { q } from "@/lib/db";
import { aiStatusFor } from "@/lib/ai";
import { ClassHeader, PeriodTabs, TeacherTop } from "@/components/TeacherChrome";
import { ActionButton } from "@/components/ActionButton";
import { BatchGenerate } from "@/components/BatchGenerate";

export const metadata = { title: "결과 공개" };

export default async function ReleasePage({ params }: { params: Promise<{ classId: string; periodId: string }> }) {
  const { classId, periodId } = await params;
  const { t, cls, p } = await loadPeriod(classId, periodId);
  const rows = (await classProgress(cls.id, p.id)).filter((r) => r.status === "active" || r.status === "absent");
  const pending = rows.reduce((a, r) => a + r.received_pending_review, 0);
  const below = rows.filter((r) => r.received_reviewed < p.min_peer_responses);
  const coached = await q<{ student_id: string; coaching_source: string; generated_at: string; last_error: string | null }>(
    `SELECT student_id, coaching_source, generated_at, last_error FROM student_results WHERE period_id = $1`, [p.id]);
  const coachMap = new Map(coached.map((c) => [c.student_id, c]));
  const ai = await aiStatusFor(t.id);
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <ClassHeader cls={cls} current="overview" />
      <PeriodTabs classId={cls.id} period={p} current="release" />
      <div className="grid-2">
        <section className="panel">
          <h2>공개 전 확인</h2>
          <ul className="bullets">
            <li>검토 대기 서술: <strong>{pending}</strong>건 {pending ? "— 검토하지 않은 서술은 공개해도 학생에게 보이지 않습니다." : ""}</li>
            <li>최소 응답 수({p.min_peer_responses}건) 미달 학생: <strong>{below.length}</strong>명 {below.length ? `— ${below.map((b) => `${b.number}번`).join(", ")}은 동료평가 결과가 숨겨집니다.` : ""}</li>
            <li>코칭: {coached.length}/{rows.length}명 생성됨 (나머지는 학생이 결과를 열 때 자동 생성)</li>
          </ul>
          <div className="row" style={{ marginTop: 12 }}>
            {p.results_released ? (
              <ActionButton method="PATCH" url={`/api/periods/${p.id}`} body={{ resultsReleased: false }} label="결과 공개 중지" className="btn btn-danger" confirm="학생 결과 화면을 다시 비공개로 바꿉니다." />
            ) : (
              <ActionButton method="PATCH" url={`/api/periods/${p.id}`} body={{ resultsReleased: true }} label="학생에게 결과 공개" className="btn btn-primary" confirm={`학생 ${rows.length}명이 자기 결과를 볼 수 있게 됩니다. 검토 대기 ${pending}건, 최소 응답 미달 ${below.length}명. 공개할까요?`} />
            )}
          </div>
          <p className="muted" style={{ marginTop: 12 }}>학생은 본인 결과만 볼 수 있고, 평가자 이름·제출 시각은 표시되지 않습니다.</p>
        </section>
        <section className="panel">
          <h2>학생 코칭</h2>
          <p>결과를 공개하면 <strong>학생이 결과 화면을 처음 열 때 코칭이 자동으로 만들어집니다.</strong> 따로 만들 필요는 없습니다. 검토 결과가 바뀐 학생은 다음에 열 때 다시 만들어집니다.</p>
          <p className="muted">공개 전에 미리 보거나 한꺼번에 만들어 두려면 아래 버튼을 쓰세요(선택). {ai.available ? `내 AI 키(${ai.provider}) 사용. 이름을 가리고 승인된 문구만 보냅니다.` : "내 AI 키가 등록되지 않아 규칙 기반 코칭으로 만듭니다(내 설정에서 등록)."} 실패해도 규칙 기반 문장으로 대체되며 응답 자료에는 영향이 없습니다.</p>
          <BatchGenerate kind="coaching" periodId={p.id} studentIds={rows.map((r) => r.id)} aiAvailable={ai.available} />
        </section>
      </div>
      <div className="table-wrap" style={{ marginTop: 16 }}>
        <table>
          <thead><tr><th className="num">번호</th><th>이름</th><th className="num">공개 가능 응답</th><th>동료 결과</th><th>코칭</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const c = coachMap.get(r.id);
              return (
                <tr key={r.id}>
                  <td className="num">{r.number}</td><td>{r.name}</td>
                  <td className="num">{r.received_reviewed}</td>
                  <td>{r.received_reviewed >= p.min_peer_responses ? <span className="tag tag-ok">표시</span> : <span className="tag">숨김</span>}</td>
                  <td>{c ? <>{c.coaching_source === "ai" ? "AI" : "규칙"} · {new Date(c.generated_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}{c.last_error ? <span className="tag tag-warn" title={c.last_error}> AI 실패</span> : null}</> : <span className="muted">없음</span>}</td>
                  <td><ActionButton url={`/api/periods/${p.id}/students/${r.id}/coaching`} body={{ useAi: ai.available }} label={c ? "다시 만들기" : "만들기"} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
