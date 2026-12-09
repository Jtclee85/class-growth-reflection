import { loadStudentView } from "@/lib/student-view";
import { buildStudentResult } from "@/lib/results";
import { StudentTop } from "../StudentTop";
import { CoachingRefresher } from "./CoachingRefresher";

export const metadata = { title: "내 결과" };

export default async function ResultPage() {
  const { s, period } = await loadStudentView();
  if (!period || !period.results_released) {
    return (
      <main className="shell">
        <StudentTop name={s.name} />
        <h1>아직 결과가 공개되지 않았어요</h1>
        <p className="muted-2">선생님이 친구들의 응답을 모두 확인한 뒤 공개해요.</p>
        <a className="btn btn-block" href="/student/home">목록으로</a>
      </main>
    );
  }
  // 본인 결과만 계산한다. 승인된 공개 문구만 쓰고 평가자 정보는 포함하지 않는다.
  const r = await buildStudentResult(period, s.id);
  return (
    <main className="shell">
      <StudentTop name={s.name} />
      <p className="muted">{period.title}</p>
      <h1>{s.name}의 한 해 돌아보기</h1>

      <section className="section">
        <h2>내가 고른 강점과 성장 목표</h2>
        {r.selfStrengths.length ? (
          <>
            <p><span className="label" style={{ display: "inline" }}>강점</span> {r.selfStrengths.join(", ")}</p>
            <p><span className="label" style={{ display: "inline" }}>더 키우고 싶은 점</span> {r.selfGrowth.join(", ")}</p>
            {r.goal ? <p className="example" style={{ whiteSpace: "pre-wrap" }}>{r.goal}</p> : null}
          </>
        ) : <p className="muted">자기평가를 제출하지 않았어요.</p>}
      </section>

      <section className="section">
        <h2>친구들이 본 나</h2>
        {r.peer.shown ? (
          <div className="stack">
            {r.peer.frequentStrengths.length ? (
              <div><span className="label">여러 친구가 말한 강점</span><div className="row" style={{ gap: 6 }}>{r.peer.frequentStrengths.map((x) => <span key={x} className="tag tag-accent">{x}</span>)}</div></div>
            ) : null}
            {r.peer.examples.length ? (
              <div><span className="label">친구들이 본 장면</span><ul className="bullets">{r.peer.examples.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            ) : null}
            {r.peer.suggestions.length ? (
              <div><span className="label">친구들의 성장 제안</span><ul className="bullets">{r.peer.suggestions.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            ) : null}
            {r.peer.cheers.length ? (
              <div><span className="label">응원 한마디</span><ul className="bullets">{r.peer.cheers.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            ) : null}
            <p className="muted" style={{ fontSize: "0.85rem" }}>누가 썼는지는 표시하지 않아요. 선생님이 확인한 내용만 보여요.</p>
          </div>
        ) : <p className="muted-2">{r.peer.reason}</p>}
      </section>

      {r.common.length ? (
        <section className="section">
          <h2>나와 친구들이 함께 본 점</h2>
          <p>{r.common.join(", ")}</p>
        </section>
      ) : null}

      <section className="section">
        <h2>내년을 위한 코칭</h2>
        <CoachingRefresher hasCoaching={Boolean(r.coaching)} />
        {r.coaching ? (
          <div className="stack-sm coaching">
            <p style={{ whiteSpace: "pre-wrap" }}>{r.coaching.encouragement}</p>
            {r.coaching.strengthStory ? <><span className="label">빛났던 나의 강점</span><p>{r.coaching.strengthStory}</p></> : null}
            {r.coaching.friendsView || r.coaching.commonPoints ? (
              <><span className="label">친구들이 본 나</span>
                {r.coaching.friendsView ? <p>{r.coaching.friendsView}</p> : null}
                {r.coaching.commonPoints ? <p>{r.coaching.commonPoints}</p> : null}</>
            ) : null}
            {r.coaching.growthTip || r.coaching.suggestionSummary ? (
              <><span className="label">더 자라기 위한 한 걸음</span>
                {r.coaching.growthTip ? <p>{r.coaching.growthTip}</p> : null}
                {r.coaching.suggestionSummary ? <p>{r.coaching.suggestionSummary}</p> : null}</>
            ) : null}
            <span className="label">작은 실천 계획</span>
            <ol className="bullets">{r.coaching.actionPlan.map((x, i) => <li key={i}>{x}</li>)}</ol>
            {r.coaching.closing ? <p className="notice notice-ok" style={{ margin: "8px 0 0" }}>{r.coaching.closing}</p> : null}
            <p className="muted" style={{ fontSize: "0.85rem" }}>{r.coaching.source === "ai" ? "선생님이 확인한 내용만 바탕으로 AI가 쓴 코칭이에요." : "선생님이 확인한 내용을 바탕으로 정리한 코칭이에요."}</p>
          </div>
        ) : null}
      </section>
      <a className="btn btn-block" href="/student/home">목록으로</a>
    </main>
  );
}
