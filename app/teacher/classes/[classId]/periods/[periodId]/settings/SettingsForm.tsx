"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import type { PeriodRow } from "@/lib/authz";
import type { SurveyConfig, TextItem } from "@/lib/survey";

const num = (v: string) => Number(v.replace(/\D/g, "") || 0);

export function SettingsForm({ period, answered }: { period: PeriodRow; answered: boolean }) {
  const router = useRouter();
  const [f, setF] = useState({
    title: period.title, startsOn: period.starts_on, endsOn: period.ends_on, peerMode: period.peer_mode,
    peersPerStudent: period.peers_per_student, allowEditAfterSubmit: period.allow_edit_after_submit, minPeerResponses: period.min_peer_responses,
  });
  const [cfg, setCfg] = useState<SurveyConfig>(period.config);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const originalTraitKeys = new Set(period.config.traits.map((t) => t.key));

  const setSelf = (patch: Partial<SurveyConfig["self"]>) => setCfg((c) => ({ ...c, self: { ...c.self, ...patch } }));
  const setPeer = (patch: Partial<SurveyConfig["peer"]>) => setCfg((c) => ({ ...c, peer: { ...c.peer, ...patch } }));
  const setText = (part: "self" | "peer", i: number, patch: Partial<TextItem>) =>
    setCfg((c) => ({ ...c, [part]: { ...c[part], texts: c[part].texts.map((t, j) => (j === i ? { ...t, ...patch } : t)) } }));

  async function save() {
    setBusy(true);
    setMsg(null);
    const r = await api("PATCH", `/api/periods/${period.id}`, { ...f, config: cfg });
    setBusy(false);
    if (r.ok) { setMsg({ kind: "ok", text: "저장했습니다." }); router.refresh(); }
    else setMsg({ kind: "err", text: `${r.data.error ?? "실패"} ${(r.data as { issues?: { path: string; message: string }[] }).issues?.map((i) => `${i.path}: ${i.message}`).join(" / ") ?? ""}` });
  }

  const textEditor = (part: "self" | "peer") => (
    <div className="table-wrap">
      <table>
        <thead><tr><th>문항</th><th>도움말 · 예시</th><th>필수</th><th className="num">최소</th><th className="num">최대</th></tr></thead>
        <tbody>
          {cfg[part].texts.map((t, i) => (
            <tr key={t.key}>
              <td style={{ minWidth: 180 }}><label className="sr-only" htmlFor={`${part}-l-${i}`}>문항 이름</label><input id={`${part}-l-${i}`} type="text" value={t.label} onChange={(e) => setText(part, i, { label: e.target.value })} /></td>
              <td style={{ minWidth: 260 }}>
                <label className="sr-only" htmlFor={`${part}-h-${i}`}>도움말</label><input id={`${part}-h-${i}`} type="text" placeholder="도움말" value={t.hint} onChange={(e) => setText(part, i, { hint: e.target.value })} />
                <label className="sr-only" htmlFor={`${part}-e-${i}`}>예시</label><input id={`${part}-e-${i}`} type="text" placeholder="예시" value={t.example} onChange={(e) => setText(part, i, { example: e.target.value })} style={{ marginTop: 4 }} />
              </td>
              <td><label className="check"><input type="checkbox" checked={t.required} onChange={(e) => setText(part, i, { required: e.target.checked })} /><span className="sr-only">필수</span></label></td>
              <td className="num"><label className="sr-only" htmlFor={`${part}-min-${i}`}>최소 글자</label><input id={`${part}-min-${i}`} type="number" style={{ width: 80 }} value={t.minLength} onChange={(e) => setText(part, i, { minLength: num(e.target.value) })} /></td>
              <td className="num"><label className="sr-only" htmlFor={`${part}-max-${i}`}>최대 글자</label><input id={`${part}-max-${i}`} type="number" style={{ width: 90 }} value={t.maxLength} onChange={(e) => setText(part, i, { maxLength: num(e.target.value) })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="stack">
      {answered ? <div className="notice notice-warn">이미 학생 응답이 있습니다. 기존 항목·문항은 삭제할 수 없고 이름·설명·글자 수만 바꿀 수 있습니다.</div> : null}

      <section className="panel">
        <h2>기간과 운영</h2>
        <div className="grid-2">
          <div className="field"><label htmlFor="title">평가 기간 이름</label><input id="title" type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="row">
            <div className="field" style={{ flex: 1 }}><label htmlFor="s">시작일</label><input id="s" type="date" value={f.startsOn} onChange={(e) => setF({ ...f, startsOn: e.target.value })} /></div>
            <div className="field" style={{ flex: 1 }}><label htmlFor="e">종료일</label><input id="e" type="date" value={f.endsOn} onChange={(e) => setF({ ...f, endsOn: e.target.value })} /></div>
          </div>
          <div className="field">
            <span className="label">동료평가 방식</span>
            <label className="check"><input type="radio" name="mode" checked={f.peerMode === "assigned"} onChange={() => setF({ ...f, peerMode: "assigned" })} /> <span>배정된 친구만 평가</span></label>
            <label className="check"><input type="radio" name="mode" checked={f.peerMode === "whole_class"} onChange={() => setF({ ...f, peerMode: "whole_class" })} /> <span>반 전체 평가 (학생 수가 많으면 부담이 큽니다)</span></label>
          </div>
          <div className="field"><label htmlFor="pps">학생당 평가할 친구 수</label><span className="hint">기본 5명. 배정 방식일 때 사용합니다.</span><input id="pps" type="number" min={1} max={40} value={f.peersPerStudent} onChange={(e) => setF({ ...f, peersPerStudent: num(e.target.value) })} /></div>
          <div className="field"><label htmlFor="mpr">결과 공개 최소 응답 수</label><span className="hint">교사가 승인한 응답이 이 수보다 적으면 그 학생의 동료평가 결과는 표시하지 않습니다. 기본 3 (최소 2).</span><input id="mpr" type="number" min={2} max={20} value={f.minPeerResponses} onChange={(e) => setF({ ...f, minPeerResponses: num(e.target.value) })} /></div>
          <div className="field"><span className="label">제출 후 수정</span><label className="check"><input type="checkbox" checked={f.allowEditAfterSubmit} onChange={(e) => setF({ ...f, allowEditAfterSubmit: e.target.checked })} /> <span>응답 기간 동안 제출 후에도 고칠 수 있게 하기 (고친 동료평가는 다시 검토 대기로 바뀝니다)</span></label></div>
        </div>
      </section>

      <section className="panel">
        <h2>자기평가</h2>
        <div className="row">
          <div className="field"><label htmlFor="smin">강점 최소</label><input id="smin" type="number" style={{ width: 90 }} value={cfg.self.strengthMin} onChange={(e) => setSelf({ strengthMin: num(e.target.value) })} /></div>
          <div className="field"><label htmlFor="smax">강점 최대</label><input id="smax" type="number" style={{ width: 90 }} value={cfg.self.strengthMax} onChange={(e) => setSelf({ strengthMax: num(e.target.value) })} /></div>
          <div className="field"><label htmlFor="gmin">성장할 점 최소</label><input id="gmin" type="number" style={{ width: 90 }} value={cfg.self.growthMin} onChange={(e) => setSelf({ growthMin: num(e.target.value) })} /></div>
          <div className="field"><label htmlFor="gmax">성장할 점 최대</label><input id="gmax" type="number" style={{ width: 90 }} value={cfg.self.growthMax} onChange={(e) => setSelf({ growthMax: num(e.target.value) })} /></div>
          <div className="field"><label htmlFor="sc">점수 범위</label><select id="sc" value={cfg.self.scoreMax} onChange={(e) => setSelf({ scoreMax: Number(e.target.value) as 5 | 10 })}><option value={5}>1~5</option><option value={10}>1~10</option></select></div>
        </div>
        <div className="row">
          <label className="check"><input type="checkbox" checked={cfg.self.sceneRequired} onChange={(e) => setSelf({ sceneRequired: e.target.checked })} /> <span>항목마다 구체적 장면 필수</span></label>
          <div className="field"><label htmlFor="scmin">장면 최소 글자</label><input id="scmin" type="number" style={{ width: 90 }} value={cfg.self.sceneMinLength} onChange={(e) => setSelf({ sceneMinLength: num(e.target.value) })} /></div>
          <div className="field"><label htmlFor="scmax">장면 최대 글자</label><input id="scmax" type="number" style={{ width: 90 }} value={cfg.self.sceneMaxLength} onChange={(e) => setSelf({ sceneMaxLength: num(e.target.value) })} /></div>
        </div>
        <h3>서술 문항</h3>
        {textEditor("self")}
      </section>

      <section className="panel">
        <h2>동료평가</h2>
        <div className="row">
          <div className="field"><label htmlFor="pmin">강점 선택 최소</label><input id="pmin" type="number" style={{ width: 90 }} value={cfg.peer.strengthMin} onChange={(e) => setPeer({ strengthMin: num(e.target.value) })} /></div>
          <div className="field"><label htmlFor="pmax">강점 선택 최대</label><input id="pmax" type="number" style={{ width: 90 }} value={cfg.peer.strengthMax} onChange={(e) => setPeer({ strengthMax: num(e.target.value) })} /></div>
        </div>
        <h3>서술 문항</h3>
        {textEditor("peer")}
      </section>

      <section className="panel">
        <h2>평가 항목</h2>
        <p className="muted">학생은 묶음별로 나눠 봅니다. 응답이 생긴 뒤에는 기존 항목을 지울 수 없습니다.</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>묶음</th><th>항목</th><th>설명 (학생에게 보임)</th><th></th></tr></thead>
            <tbody>
              {cfg.traits.map((t, i) => (
                <tr key={t.key}>
                  <td style={{ width: 110 }}><label className="sr-only" htmlFor={`tg-${i}`}>묶음</label><input id={`tg-${i}`} type="text" value={t.group} onChange={(e) => setCfg((c) => ({ ...c, traits: c.traits.map((x, j) => (j === i ? { ...x, group: e.target.value } : x)) }))} /></td>
                  <td style={{ width: 180 }}><label className="sr-only" htmlFor={`tl-${i}`}>항목</label><input id={`tl-${i}`} type="text" value={t.label} onChange={(e) => setCfg((c) => ({ ...c, traits: c.traits.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) }))} /></td>
                  <td><label className="sr-only" htmlFor={`td-${i}`}>설명</label><input id={`td-${i}`} type="text" value={t.description} onChange={(e) => setCfg((c) => ({ ...c, traits: c.traits.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) }))} /></td>
                  <td>{answered && originalTraitKeys.has(t.key) ? null : <button type="button" className="btn btn-sm btn-quiet" onClick={() => setCfg((c) => ({ ...c, traits: c.traits.filter((_, j) => j !== i) }))}>삭제</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setCfg((c) => ({ ...c, traits: [...c.traits, { key: `t${Date.now().toString(36)}`, group: c.traits.at(-1)?.group ?? "기타", label: "새 항목", description: "" }] }))}>항목 추가</button>
      </section>

      <div className="row" style={{ position: "sticky", bottom: 0, background: "var(--paper)", padding: "12px 0", borderTop: "1px solid var(--line)" }}>
        <button className="btn btn-primary" type="button" onClick={save} disabled={busy}>{busy ? "저장 중…" : "설정 저장"}</button>
        {msg ? <span role="status" className={`tag ${msg.kind === "ok" ? "tag-ok" : "tag-danger"}`}>{msg.text}</span> : null}
      </div>
    </div>
  );
}
