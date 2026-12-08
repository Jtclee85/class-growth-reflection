"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import type { PeerAnswers, SurveyConfig } from "@/lib/survey";

type R = {
  id: string; revision: number; answers: PeerAnswers; submitted_at: string; target_number: number; target_name: string;
  evaluator_number: number; evaluator_name: string; decision: string | null; public_answers: PeerAnswers | null; reviewed_revision: number | null; note: string | null;
};

const DECISION: Record<string, string> = { approved: "원문 공개", edited: "수정 공개", excluded: "제외" };

/** 학생 이름(성 포함·제외)이 들어 있으면 평가자나 다른 친구를 짐작할 수 있어 경고한다. */
function mentionedNames(text: string, names: string[]) {
  return names.filter((n) => n.length >= 2 && (text.includes(n) || (n.length >= 3 && text.includes(n.slice(1)))));
}

export function ReviewCard({ periodId, config, response: r, names }: { periodId: string; config: SurveyConfig; response: R; names: string[] }) {
  const router = useRouter();
  const current = r.decision !== null && r.reviewed_revision === r.revision;
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(config.peer.texts.map((t) => [t.key, (current && r.public_answers?.texts?.[t.key]) || r.answers.texts[t.key] || ""])),
  );
  const [note, setNote] = useState(r.note ?? "");
  const [showEvaluator, setShowEvaluator] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const label = (k: string) => config.traits.find((t) => t.key === k)?.label ?? k;
  const flagged = mentionedNames(Object.values(texts).join(" "), names);
  const edited = config.peer.texts.some((t) => (texts[t.key] ?? "") !== (r.answers.texts[t.key] ?? ""));

  async function decide(decision: "approved" | "edited" | "excluded") {
    setBusy(true);
    setErr("");
    const res = await api("PUT", `/api/periods/${periodId}/reviews/${r.id}`, { decision, publicTexts: texts, note, revision: r.revision });
    setBusy(false);
    if (!res.ok) return setErr(res.data.error ?? "실패");
    router.refresh();
  }

  return (
    <article className="panel">
      <div className="row-between">
        <h3 style={{ margin: 0 }}>{r.target_number}번 {r.target_name}에 대한 평가</h3>
        <div className="row" style={{ gap: 6 }}>
          {current ? <span className={`tag ${r.decision === "excluded" ? "tag-danger" : "tag-ok"}`}>{DECISION[r.decision!]}</span> : r.decision ? <span className="tag tag-warn">학생이 수정함 · 재검토</span> : <span className="tag tag-warn">검토 대기</span>}
          <button type="button" className="btn btn-sm btn-quiet" onClick={() => setShowEvaluator((v) => !v)} aria-expanded={showEvaluator}>{showEvaluator ? `평가자: ${r.evaluator_number}번 ${r.evaluator_name}` : "평가자 보기"}</button>
        </div>
      </div>
      {flagged.length ? <div className="notice notice-warn" style={{ margin: "8px 0" }}>공개 문구에 학생 이름({flagged.join(", ")})이 들어 있습니다. 평가자나 다른 친구를 짐작할 수 있으니 지우고 ‘수정해서 공개’를 누르세요.</div> : null}
      <p className="muted" style={{ margin: "4px 0 12px" }}>선택한 강점: {r.answers.strengths.map(label).join(", ") || "없음"}</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th style={{ width: 150 }}>문항</th><th>원문 (교사 전용)</th><th>학생 공개 문구</th></tr></thead>
          <tbody>
            {config.peer.texts.map((t) => (
              <tr key={t.key}>
                <td>{t.label}</td>
                <td className="cell-text">{r.answers.texts[t.key] || <span className="muted">—</span>}</td>
                <td>
                  <label className="sr-only" htmlFor={`pub-${r.id}-${t.key}`}>{t.label} 공개 문구</label>
                  <textarea id={`pub-${r.id}-${t.key}`} rows={2} style={{ minHeight: 60 }} value={texts[t.key] ?? ""} onChange={(e) => setTexts({ ...texts, [t.key]: e.target.value })} placeholder="비우면 이 문항은 공개하지 않습니다" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="field" style={{ marginTop: 12 }}><label htmlFor={`note-${r.id}`}>검토 메모 (교사 전용)</label><input id={`note-${r.id}`} type="text" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div className="row">
        <button className="btn btn-primary btn-sm" type="button" disabled={busy || edited} onClick={() => decide("approved")} title={edited ? "문구를 고쳤다면 ‘수정해서 공개’를 누르세요" : undefined}>원문 그대로 공개</button>
        <button className="btn btn-sm" type="button" disabled={busy || !edited} onClick={() => decide("edited")}>수정해서 공개</button>
        <button className="btn btn-sm btn-danger" type="button" disabled={busy} onClick={() => decide("excluded")}>공개하지 않음</button>
        {err ? <span role="alert" className="tag tag-danger">{err}</span> : null}
      </div>
    </article>
  );
}
