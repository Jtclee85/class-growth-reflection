"use client";
import { checkReportStyle } from "@/lib/report-style";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

export function ObservationForm({ classId, studentId, periodId }: { classId: string; studentId: string; periodId: string }) {
  const router = useRouter();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const [f, setF] = useState({ observedOn: today, context: "", behavior: "", changeNote: "" });
  const [err, setErr] = useState("");
  return (
    <form style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }} onSubmit={async (e) => {
      e.preventDefault();
      const r = await api("POST", `/api/classes/${classId}/students/${studentId}/observations`, { ...f, periodId });
      if (!r.ok) return setErr(r.data.error ?? "실패");
      setErr("");
      setF({ ...f, context: "", behavior: "", changeNote: "" });
      router.refresh();
    }}>
      <h3>관찰 추가</h3>
      <div className="row">
        <div className="field" style={{ width: 170 }}><label htmlFor="od">관찰 날짜</label><input id="od" type="date" value={f.observedOn} onChange={(e) => setF({ ...f, observedOn: e.target.value })} /></div>
        <div className="field" style={{ flex: 1, minWidth: 200 }}><label htmlFor="oc">교육활동·상황</label><input id="oc" type="text" placeholder="예) 과학 모둠 실험" value={f.context} onChange={(e) => setF({ ...f, context: e.target.value })} /></div>
      </div>
      <div className="field"><label htmlFor="ob">관찰한 행동</label><span className="hint">해석보다 실제 행동을 적습니다.</span><textarea id="ob" rows={3} value={f.behavior} onChange={(e) => setF({ ...f, behavior: e.target.value })} /></div>
      <div className="field"><label htmlFor="ochg">변화 내용 (선택)</label><textarea id="ochg" rows={2} value={f.changeNote} onChange={(e) => setF({ ...f, changeNote: e.target.value })} /></div>
      {err ? <div className="notice notice-danger" role="alert" style={{ marginBottom: 8 }}>{err}</div> : null}
      <button className="btn btn-sm" type="submit" disabled={!f.context.trim() || !f.behavior.trim()}>관찰 저장</button>
    </form>
  );
}

export function ReportEditor({ periodId, studentId, studentName, initial, confirmed, suggestion }: { periodId: string; studentId: string; studentName: string; initial: string; confirmed: boolean; suggestion: string }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [msg, setMsg] = useState("");
  const save = async (c: boolean) => {
    const r = await api("PUT", `/api/periods/${periodId}/students/${studentId}/report`, { finalText: text, confirmed: c });
    setMsg(r.ok ? (c ? "교사 확인 완료로 저장했습니다." : "저장했습니다.") : r.data.error ?? "실패");
    router.refresh();
  };
  return (
    <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
      <div className="row-between"><label htmlFor="final" style={{ margin: 0 }}>교사 수정본 {confirmed ? <span className="tag tag-ok">확인 완료</span> : null}</label>
        {suggestion && !text ? <button type="button" className="btn btn-sm btn-quiet" onClick={() => setText(suggestion)}>관찰 근거 문장 가져오기</button> : null}</div>
      <textarea id="final" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="초안을 참고해 교사가 직접 작성·수정합니다." />
      <div className="counter">{text.length}자</div>
      {text.trim() ? (() => {
        const issues = checkReportStyle(text, [studentName]);
        return issues.length ? (
          <div className="notice notice-warn" style={{ margin: "8px 0" }}>
            <strong>문체 점검 {issues.length}건</strong> <span className="muted">(자동 점검이라 틀릴 수 있어요. 참고만 하세요.)</span>
            <ul className="bullets">{issues.slice(0, 8).map((i, k) => <li key={k}>{i.message}</li>)}</ul>
          </div>
        ) : <p className="muted" style={{ margin: "8px 0", fontSize: "0.88rem" }}>문체 점검: 걸린 항목이 없습니다.</p>;
      })() : null}
      <div className="row">
        <button className="btn btn-sm" type="button" onClick={() => save(false)}>임시 저장</button>
        <button className="btn btn-sm btn-primary" type="button" onClick={() => save(true)} disabled={!text.trim()}>교사 확인 완료</button>
        {msg ? <span className="muted" role="status">{msg}</span> : null}
      </div>
    </div>
  );
}
