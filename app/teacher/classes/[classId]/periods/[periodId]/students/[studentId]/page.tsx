import { REPORT_STYLE_GUIDE } from "@/lib/report-style";
import Link from "next/link";
import { notFound } from "next/navigation";
import { q, q1 } from "@/lib/db";
import { loadPeriod } from "@/lib/teacher-view";
import { aiStatusFor } from "@/lib/ai";
import { buildEvidence, buildStudentResult, isReviewedCurrent, observationsFor, receivedPeerResponses, selfEvaluation, type Draft, type EvidenceItem } from "@/lib/results";
import { traitLabel } from "@/lib/survey";
import { TeacherTop } from "@/components/TeacherChrome";
import { ActionButton } from "@/components/ActionButton";
import { ObservationForm, ReportEditor } from "./StudentForms";

export const metadata = { title: "학생별 근거" };

export default async function StudentEvidence({ params }: { params: Promise<{ classId: string; periodId: string; studentId: string }> }) {
  const { classId, periodId, studentId } = await params;
  const { t, cls, p } = await loadPeriod(classId, periodId);
  if (!/^[0-9a-f-]{36}$/i.test(studentId)) notFound();
  const st = await q1<{ id: string; number: number; name: string; status: string }>(`SELECT id, number, name, status FROM students WHERE id = $1 AND class_id = $2`, [studentId, cls.id]);
  if (!st) notFound();
  const cfg = p.config;
  const [se, peers, obs, ev, result] = await Promise.all([
    selfEvaluation(p.id, st.id), receivedPeerResponses(p.id, st.id), observationsFor(st.id, cls.id), buildEvidence(p, st.id), buildStudentResult(p, st.id),
  ]);
  const report = await q1<{ draft: Draft | null; evidence: EvidenceItem[] | null; draft_source: string | null; generated_at: string | null; last_error: string | null; final_text: string; status: string; input_scope: Record<string, unknown> | null }>(
    `SELECT draft, evidence, draft_source, generated_at, last_error, final_text, status, input_scope FROM teacher_reports WHERE period_id = $1 AND student_id = $2`, [p.id, st.id]);
  const students = await q<{ id: string; number: number; name: string }>(`SELECT id, number, name FROM students WHERE class_id = $1 ORDER BY number`, [cls.id]);
  const idx = students.findIndex((s) => s.id === st.id);
  const base = `/teacher/classes/${cls.id}/periods/${p.id}`;
  const ai = await aiStatusFor(t.id);
  const evMap = new Map((report?.evidence ?? []).map((e) => [e.id, e]));
  const a = se?.answers;

  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <div className="row-between" style={{ marginBottom: 16 }}>
        <div>
          <p className="muted" style={{ margin: 0 }}><Link href={base}>{cls.name} · {p.title}</Link> / 학생별 근거</p>
          <h1 style={{ margin: 0 }}>{st.number}번 {st.name}</h1>
        </div>
        <div className="row">
          {idx > 0 ? <Link className="btn btn-sm" href={`${base}/students/${students[idx - 1].id}`}>← {students[idx - 1].name}</Link> : null}
          {idx < students.length - 1 ? <Link className="btn btn-sm" href={`${base}/students/${students[idx + 1].id}`}>{students[idx + 1].name} →</Link> : null}
        </div>
      </div>

      <div className="grid-2">
        <div className="stack">
          <section className="panel">
            <h2>자기평가 원자료 <span className="tag">{se?.status === "submitted" ? "제출" : se ? "작성 중" : "미작성"}</span></h2>
            {a ? (
              <div className="stack-sm">
                <div className="claim">
                  <strong>강점</strong>
                  <ul className="bullets">{a.strengths.map((c) => <li key={c.trait}>{traitLabel(cfg, c.trait)} ({c.score ?? "-"}/{cfg.self.scoreMax}) — <span className="muted-2">{c.scene}</span></li>)}</ul>
                  <strong>성장할 점</strong>
                  <ul className="bullets">{a.growth.map((c) => <li key={c.trait}>{traitLabel(cfg, c.trait)} ({c.score ?? "-"}/{cfg.self.scoreMax}) — <span className="muted-2">{c.scene}</span></li>)}</ul>
                </div>
                <dl className="stack-sm" style={{ margin: 0 }}>
                  {cfg.self.texts.map((tx) => <div key={tx.key}><dt className="label">{tx.label}</dt><dd className="cell-text" style={{ margin: 0, maxWidth: "none" }}>{a.texts[tx.key] || <span className="muted">—</span>}</dd></div>)}
                </dl>
              </div>
            ) : <p className="muted">자기평가가 없습니다.</p>}
          </section>

          <section className="panel">
            <h2>동료평가 <span className="tag">{peers.length}건 제출</span></h2>
            <p className="muted" style={{ fontSize: "0.9rem" }}>동료평가는 친구의 <strong>주장</strong>입니다. 교사 관찰로 확인한 사실과 구분해 쓰세요.</p>
            {ev.traitSummary.length ? (
              <div className="table-wrap" style={{ marginBottom: 12 }}>
                <table>
                  <thead><tr><th>항목</th><th>자기평가</th><th className="num">친구 선택</th></tr></thead>
                  <tbody>{ev.traitSummary.map((x) => <tr key={x.trait}><td>{x.label}</td><td>{x.self === "strength" ? "강점" : x.self === "growth" ? "성장할 점" : ""}</td><td className="num">{x.peerCount}/{x.peerTotal}</td></tr>)}</tbody>
                </table>
              </div>
            ) : null}
            {peers.length ? (
              <div>
                {peers.map((r, i) => (
                  <div key={r.response_id} className="evidence-item claim">
                    <div className="row" style={{ gap: 6 }}>
                      <span className="muted">응답 {i + 1}</span>
                      {isReviewedCurrent(r) ? <span className={`tag ${r.decision === "excluded" ? "tag-danger" : "tag-ok"}`}>{r.decision === "excluded" ? "제외" : r.decision === "edited" ? "수정 공개" : "원문 공개"}</span> : <span className="tag tag-warn">검토 대기</span>}
                    </div>
                    <ul className="bullets">
                      {cfg.peer.texts.map((tx) => r.answers.texts[tx.key] ? <li key={tx.key}><span className="muted">{tx.label}:</span> {r.answers.texts[tx.key]}</li> : null)}
                    </ul>
                  </div>
                ))}
                <Link href={`${base}/reviews`} className="btn btn-sm" style={{ marginTop: 8 }}>서술 검토로 가기</Link>
              </div>
            ) : <p className="muted">받은 동료평가가 없습니다.</p>}
          </section>

          <section className="panel">
            <h2>학생에게 공개되는 결과 {p.results_released ? <span className="tag tag-accent">공개 중</span> : <span className="tag">비공개</span>}</h2>
            <dl className="kv">
              <dt>여러 친구가 말한 강점</dt><dd>{result.peer.shown ? result.peer.frequentStrengths.join(", ") || "—" : result.peer.reason}</dd>
              <dt>승인된 익명 사례</dt><dd>{result.peer.shown ? `${result.peer.examples.length}개` : "—"}</dd>
              <dt>공통점</dt><dd>{result.common.join(", ") || "—"}</dd>
              <dt>코칭</dt><dd>{result.coaching ? `${result.coaching.source === "ai" ? "AI" : "규칙 기반"} · ${result.coaching.encouragement}` : "없음"}</dd>
            </dl>
            <div style={{ marginTop: 8 }}><ActionButton url={`/api/periods/${p.id}/students/${st.id}/coaching`} body={{ useAi: ai.available }} label={result.coaching ? "코칭 다시 만들기" : "코칭 만들기"} /></div>
          </section>
        </div>

        <div className="stack">
          <section className="panel">
            <h2>교사 관찰 기록 <span className="tag">{obs.length}건</span></h2>
            {obs.length ? (
              <div>
                {obs.map((o) => (
                  <div key={o.id} className="evidence-item fact">
                    <div className="row-between"><strong>{o.observed_on} · {o.context}</strong><ActionButton method="DELETE" url={`/api/observations/${o.id}`} label="삭제" className="btn-quiet btn-sm btn" confirm="이 관찰 기록을 삭제할까요?" /></div>
                    <p style={{ margin: 0 }}>{o.behavior}</p>
                    {o.change_note ? <p className="muted-2" style={{ margin: 0 }}>변화: {o.change_note}</p> : null}
                  </div>
                ))}
              </div>
            ) : <p className="muted">아직 관찰 기록이 없습니다. 초안은 교사 관찰을 사실 근거로 사용합니다.</p>}
            <ObservationForm classId={cls.id} studentId={st.id} periodId={p.id} />
          </section>

          <section className="panel">
            <h2>행동특성 및 종합의견 참고 초안</h2>
            <p className="muted" style={{ fontSize: "0.9rem" }}>근거: <span className="source">S</span> 자기평가 · <span className="source">P</span> 동료평가 서술 · <span className="source">A</span> 동료평가 집계 · <span className="source">O</span> 교사 관찰. 자기평가·친구 평가·교사 관찰을 바탕으로 담임교사 시점의 한 문단을 만듭니다. 교사 관찰이 없는 문장은 근거 보기에서 ‘교사 확인 필요’로 표시됩니다.</p>
            <div className="row" style={{ marginBottom: 12 }}>
              <ActionButton url={`/api/periods/${p.id}/students/${st.id}/draft`} body={{ useAi: ai.available }} label={report?.draft ? "초안 다시 만들기" : ai.available ? "AI 초안 만들기" : "규칙 기반 초안 만들기"} busyLabel="만드는 중…" className="btn btn-sm btn-primary" />
              {ai.available ? <ActionButton url={`/api/periods/${p.id}/students/${st.id}/draft`} body={{ useAi: false }} label="규칙 기반으로 만들기" /> : null}
            </div>
            {report?.draft ? (
              <div className="stack-sm">
                <p className="muted" style={{ fontSize: "0.85rem" }}>{report.draft_source === "ai" ? "AI" : "규칙 기반"} · {report.generated_at ? new Date(report.generated_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : ""} · 입력 범위: 자기평가 {String(report.input_scope?.self_items ?? 0)}, 동료 서술 {String(report.input_scope?.peer_items ?? 0)}, 관찰 {String(report.input_scope?.observations ?? 0)} (이름 가림, 평가자 정보 제외)</p>
                {report.last_error ? <div className="notice notice-warn">{report.last_error}</div> : null}
                {report.draft.sentences.length ? (
                  <>
                    <p style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, padding: "12px 14px", lineHeight: 1.8, margin: 0 }}>
                      {report.draft.sentences.map((s) => s.text).join(" ")}
                    </p>
                    <p className="muted" style={{ fontSize: "0.85rem", margin: 0 }}>{report.draft.sentences.map((s) => s.text).join(" ").length}자 · 생활기록부에 자동 입력되지 않습니다.</p>
                    {report.draft.sentences.some((s) => s.styleNotes?.length) ? (
                      <div className="notice notice-warn" style={{ fontSize: "0.88rem" }}><strong>문체 점검</strong>
                        <ul className="bullets">{report.draft.sentences.flatMap((s, i) => (s.styleNotes ?? []).map((n, k) => <li key={`${i}-${k}`}>{i + 1}번째 문장: {n}</li>))}</ul>
                      </div>
                    ) : null}
                    <details style={{ fontSize: "0.9rem" }}>
                      <summary>문장별 근거 보기 (교사 관찰 근거 {report.draft.sentences.filter((s) => !s.needsCheck).length}/{report.draft.sentences.length}문장)</summary>
                      <ol className="bullets" style={{ marginTop: 8 }}>
                        {report.draft.sentences.map((s, i) => (
                          <li key={i} style={{ marginBottom: 8 }}>
                            <span>{s.text}</span> {s.needsCheck ? <span className="tag tag-warn">교사 확인 필요</span> : <span className="tag tag-ok">관찰 근거</span>}
                            <ul className="bullets">{s.sources.map((id) => <li key={id}><span className="source">{id}</span> {evMap.get(id)?.text ?? "(근거 없음)"}</li>)}</ul>
                          </li>
                        ))}
                      </ol>
                    </details>
                  </>
                ) : <p className="muted">근거가 충분한 문장이 없습니다.</p>}
                {report.draft.checks.length ? (
                  <div className="notice notice-warn"><strong>확인해 주세요</strong><ul className="bullets">{report.draft.checks.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
                ) : null}
              </div>
            ) : <p className="muted">아직 초안이 없습니다.</p>}
            <details style={{ margin: "12px 0" }}>
              <summary>문장 작성 지침 (행동특성 및 종합의견 문체)</summary>
              <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "0.88rem", lineHeight: 1.6, marginTop: 8 }}>{REPORT_STYLE_GUIDE}</pre>
            </details>
            <ReportEditor periodId={p.id} studentId={st.id} studentName={st.name} initial={report?.final_text ?? ""} confirmed={report?.status === "confirmed"} suggestion={report?.draft?.sentences.map((s) => s.text).join(" ") ?? ""} />
          </section>
        </div>
      </div>
    </main>
  );
}
