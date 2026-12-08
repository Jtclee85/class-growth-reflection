"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PeerAnswers, SurveyConfig } from "@/lib/survey";
import { TextArea, TraitPicker } from "@/components/TraitPicker";
import { useAutosave } from "@/components/useAutosave";

export function PeerForm({ assignmentId, targetName, config, initial, revision, submitted, editable }: {
  assignmentId: string; targetName: string; config: SurveyConfig; initial: PeerAnswers; revision: number; submitted: boolean; editable: boolean;
}) {
  const router = useRouter();
  const [a, setA] = useState<PeerAnswers>(initial);
  const [step, setStep] = useState(submitted || !editable ? 2 : 0);
  const [hint, setHint] = useState("");
  const [problems, setProblems] = useState<{ field: string; message: string }[]>([]);
  const [done, setDone] = useState(false);
  const save = useAutosave(`/api/student/peers/${assignmentId}`, a, revision, editable);
  const cfg = config.peer;
  const label = (k: string) => config.traits.find((t) => t.key === k)?.label ?? k;
  const titles = [`${targetName}의 강점 고르기`, "본 장면과 하고 싶은 말", "확인하고 제출하기"];

  async function go(to: number) {
    if (to > step && step === 0 && a.strengths.length < cfg.strengthMin) return setHint(`강점을 ${cfg.strengthMin}개 이상 골라 주세요.`);
    setHint("");
    await save.saveNow();
    setStep(to);
    window.scrollTo({ top: 0 });
  }

  async function submit() {
    setProblems([]);
    const r = await save.submit();
    if (r.ok) { setDone(true); router.refresh(); return; }
    if (Array.isArray(r.data.problems)) setProblems(r.data.problems as { field: string; message: string }[]);
  }

  if (done) {
    return (
      <div className="stack">
        <h1>{targetName}에게 쓴 평가를 제출했어요</h1>
        <p className="muted-2">쓴 내용은 선생님이 먼저 읽어요. 누가 썼는지는 친구에게 알려지지 않아요.</p>
        <Link className="btn btn-primary btn-block" href="/student/home">다음 친구 보기</Link>
      </div>
    );
  }

  return (
    <div>
      <p className="step-label">친구 평가 · {step + 1}/3 단계</p>
      <div className="steps" aria-hidden="true">{titles.map((_, i) => <span key={i} data-on={i <= step} />)}</div>
      <h1>{titles[step]}</h1>
      {step === 0 ? <div className="notice notice-info" style={{ marginBottom: 16 }}>내가 직접 본 행동만 써요. 성격을 판단하거나 놀리는 말은 쓰지 않아요. 선생님이 먼저 읽고, 이름 없이 전해져요.</div> : null}
      {!editable ? <div className="notice notice-info" style={{ marginBottom: 16 }}>{submitted ? "제출한 내용이에요. 지금은 고칠 수 없어요." : "지금은 응답 기간이 아니에요."}</div> : null}

      {step === 0 ? (
        <>
          <p className="muted-2">{cfg.strengthMin}~{cfg.strengthMax}개를 골라요. 지금 {a.strengths.length}개 골랐어요.</p>
          <TraitPicker legend="친구의 강점" traits={config.traits} selected={a.strengths} max={cfg.strengthMax}
            onToggle={(k) => setA((p) => ({ ...p, strengths: p.strengths.includes(k) ? p.strengths.filter((x) => x !== k) : [...p.strengths, k] }))} />
        </>
      ) : null}
      {step === 1 ? (
        <div>
          {cfg.texts.map((t) => (
            <TextArea key={t.key} id={`peer-${t.key}`} label={t.label} hint={t.hint} example={t.example} value={a.texts[t.key] ?? ""}
              onChange={(v) => setA((p) => ({ ...p, texts: { ...p.texts, [t.key]: v } }))} min={t.minLength} max={t.maxLength} required={t.required} rows={3} />
          ))}
        </div>
      ) : null}
      {step === 2 ? (
        <div className="stack">
          <section className="panel">
            <h2>고른 강점</h2>
            <p>{a.strengths.length ? a.strengths.map(label).join(", ") : <span className="muted">아직 고르지 않았어요.</span>}</p>
            {editable ? <button type="button" className="btn btn-sm" onClick={() => go(0)}>고치기</button> : null}
          </section>
          <section className="panel">
            <dl className="stack-sm" style={{ margin: 0 }}>
              {cfg.texts.map((t) => <div key={t.key}><dt className="label">{t.label}</dt><dd style={{ margin: 0, whiteSpace: "pre-wrap" }} className="muted-2">{a.texts[t.key] || "—"}</dd></div>)}
            </dl>
            {editable ? <button type="button" className="btn btn-sm" onClick={() => go(1)}>고치기</button> : null}
          </section>
          {problems.length ? <div className="notice notice-warn" role="alert"><p><strong>제출하기 전에 채워 주세요</strong></p><ul className="bullets">{problems.map((p) => <li key={p.field}>{p.message}</li>)}</ul></div> : null}
        </div>
      ) : null}

      {hint ? <div className="notice notice-warn" role="alert" style={{ marginTop: 16 }}>{hint}</div> : null}
      <div className="sticky-actions">
        {step > 0 ? <button type="button" className="btn" onClick={() => go(step - 1)}>이전</button> : <Link className="btn" href="/student/home">목록</Link>}
        {step < 2 ? <button type="button" className="btn btn-primary" onClick={() => go(step + 1)}>다음</button>
          : editable ? <button type="button" className="btn btn-primary" onClick={submit} disabled={save.state === "saving"}>{submitted ? "수정 내용 제출" : "제출하기"}</button>
          : <Link className="btn btn-primary" href="/student/home">목록으로</Link>}
      </div>
      <p className="save-state" data-state={save.state} aria-live="polite">{editable ? save.label : ""}</p>
    </div>
  );
}
