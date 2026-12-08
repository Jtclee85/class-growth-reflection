"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SelfAnswers, SurveyConfig } from "@/lib/survey";
import { ScoreScale, TextArea, TraitPicker } from "@/components/TraitPicker";
import { useAutosave } from "@/components/useAutosave";

type Part = "strengths" | "growth";

export function SelfForm({ config, initial, revision, submitted, editable }: {
  config: SurveyConfig; initial: SelfAnswers; revision: number; submitted: boolean; editable: boolean;
}) {
  const router = useRouter();
  const [a, setA] = useState<SelfAnswers>(initial);
  const [step, setStep] = useState(submitted || !editable ? 5 : 0);
  const [problems, setProblems] = useState<{ field: string; message: string }[]>([]);
  const [done, setDone] = useState(false);
  const save = useAutosave("/api/student/self", a, revision, editable);
  const cfg = config.self;
  const label = (k: string) => config.traits.find((t) => t.key === k)?.label ?? k;

  const toggle = (part: Part, key: string) =>
    setA((prev) => {
      const list = prev[part];
      const has = list.some((c) => c.trait === key);
      return { ...prev, [part]: has ? list.filter((c) => c.trait !== key) : [...list, { trait: key, score: null, scene: "" }] };
    });
  const update = (part: Part, key: string, patch: Partial<{ score: number; scene: string }>) =>
    setA((prev) => ({ ...prev, [part]: prev[part].map((c) => (c.trait === key ? { ...c, ...patch } : c)) }));
  const setText = (key: string, v: string) => setA((prev) => ({ ...prev, texts: { ...prev.texts, [key]: v } }));

  const titles = ["올해 나의 강점 고르기", "강점을 보여 준 장면", "더 성장하고 싶은 점 고르기", "성장하고 싶은 점 돌아보기", "올해와 내년", "확인하고 제출하기"];

  const stepError = (): string => {
    if (step === 0 && a.strengths.length < cfg.strengthMin) return `강점을 ${cfg.strengthMin}개 이상 골라 주세요.`;
    if (step === 2 && a.growth.length < cfg.growthMin) return `성장할 점을 ${cfg.growthMin}개 이상 골라 주세요.`;
    if (step === 1 || step === 3) {
      const list = step === 1 ? a.strengths : a.growth;
      const miss = list.find((c) => c.score === null);
      if (miss) return `‘${label(miss.trait)}’ 점수를 골라 주세요.`;
    }
    return "";
  };
  const [hint, setHint] = useState("");

  async function go(to: number) {
    if (to > step) {
      const err = stepError();
      if (err) return setHint(err);
    }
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
        <h1>자기평가를 제출했어요</h1>
        <p className="muted-2">다음은 배정된 친구를 평가할 차례예요.</p>
        <Link className="btn btn-primary btn-block" href="/student/home">친구 평가하러 가기</Link>
      </div>
    );
  }

  const choiceDetail = (part: Part) => (
    <div className="stack">
      {a[part].length === 0 ? <div className="empty">먼저 항목을 골라 주세요.</div> : null}
      {a[part].map((c, i) => (
        <section key={c.trait} className="panel">
          <h2>{i + 1}. {label(c.trait)}</h2>
          <div className="field">
            <span className="label" id={`${part}-${c.trait}-score`}>{part === "strengths" ? "얼마나 잘한다고 생각해요?" : "지금은 어느 정도라고 생각해요?"}</span>
            <ScoreScale label={`${label(c.trait)} 점수`} value={c.score} max={cfg.scoreMax} onChange={(v) => update(part, c.trait, { score: v })} />
          </div>
          <TextArea
            id={`${part}-${c.trait}-scene`}
            label={part === "strengths" ? "그렇게 생각한 학교생활 장면" : "그렇게 생각한 이유가 된 장면"}
            hint="언제, 어디서, 무엇을 했는지 적어 보세요."
            example={part === "strengths" ? "예) 과학 실험 때 모둠 기록을 맡아 결과를 끝까지 정리했다." : "예) 숙제를 자주 늦게 냈는데, 2학기에는 조금 나아졌다."}
            value={c.scene} onChange={(v) => update(part, c.trait, { scene: v })}
            min={cfg.sceneRequired ? cfg.sceneMinLength : 0} max={cfg.sceneMaxLength} required={cfg.sceneRequired} rows={3}
          />
        </section>
      ))}
    </div>
  );

  return (
    <div>
      <p className="step-label">자기평가 · {step + 1}/{titles.length} 단계</p>
      <div className="steps" aria-hidden="true">{titles.map((_, i) => <span key={i} data-on={i <= step} />)}</div>
      <h1>{titles[step]}</h1>
      {!editable ? (
        <div className="notice notice-info" style={{ marginBottom: 16 }}>{submitted ? "제출한 내용이에요. 지금은 고칠 수 없어요." : "지금은 응답 기간이 아니에요."}</div>
      ) : null}

      {step === 0 ? (
        <>
          <p className="muted-2">{cfg.strengthMin}~{cfg.strengthMax}개를 골라요. 지금 {a.strengths.length}개 골랐어요.</p>
          <TraitPicker legend="강점" traits={config.traits} selected={a.strengths.map((c) => c.trait)} max={cfg.strengthMax} disabledKeys={a.growth.map((c) => c.trait)} onToggle={(k) => toggle("strengths", k)} />
        </>
      ) : null}
      {step === 1 ? choiceDetail("strengths") : null}
      {step === 2 ? (
        <>
          <p className="muted-2">‘단점’이 아니라 내년에 더 키우고 싶은 부분이에요. {cfg.growthMin}~{cfg.growthMax}개를 골라요.</p>
          <TraitPicker legend="성장할 점" traits={config.traits} selected={a.growth.map((c) => c.trait)} max={cfg.growthMax} disabledKeys={a.strengths.map((c) => c.trait)} onToggle={(k) => toggle("growth", k)} />
        </>
      ) : null}
      {step === 3 ? choiceDetail("growth") : null}
      {step === 4 ? (
        <div>
          {cfg.texts.map((t) => (
            <TextArea key={t.key} id={`text-${t.key}`} label={t.label} hint={t.hint} example={t.example} value={a.texts[t.key] ?? ""} onChange={(v) => setText(t.key, v)} min={t.minLength} max={t.maxLength} required={t.required} />
          ))}
        </div>
      ) : null}
      {step === 5 ? (
        <div className="stack">
          <section className="panel">
            <h2>강점</h2>
            {a.strengths.length ? <ul className="bullets">{a.strengths.map((c) => <li key={c.trait}><strong>{label(c.trait)}</strong> {c.score ?? "-"}/{cfg.scoreMax}<br /><span className="muted-2">{c.scene || "장면 미작성"}</span></li>)}</ul> : <p className="muted">아직 고르지 않았어요.</p>}
            {editable ? <button className="btn btn-sm" type="button" onClick={() => go(0)}>고치기</button> : null}
          </section>
          <section className="panel">
            <h2>성장하고 싶은 점</h2>
            {a.growth.length ? <ul className="bullets">{a.growth.map((c) => <li key={c.trait}><strong>{label(c.trait)}</strong> {c.score ?? "-"}/{cfg.scoreMax}<br /><span className="muted-2">{c.scene || "장면 미작성"}</span></li>)}</ul> : <p className="muted">아직 고르지 않았어요.</p>}
            {editable ? <button className="btn btn-sm" type="button" onClick={() => go(2)}>고치기</button> : null}
          </section>
          <section className="panel">
            <h2>올해와 내년</h2>
            <dl className="stack-sm" style={{ margin: 0 }}>
              {cfg.texts.map((t) => <div key={t.key}><dt className="label">{t.label}</dt><dd style={{ margin: 0, whiteSpace: "pre-wrap" }} className="muted-2">{a.texts[t.key] || "—"}</dd></div>)}
            </dl>
            {editable ? <button className="btn btn-sm" type="button" onClick={() => go(4)}>고치기</button> : null}
          </section>
          {problems.length ? (
            <div className="notice notice-warn" role="alert"><p><strong>제출하기 전에 채워 주세요</strong></p><ul className="bullets">{problems.map((p) => <li key={p.field}>{p.message}</li>)}</ul></div>
          ) : null}
          {editable ? <p className="muted">제출한 뒤에는 {submitted ? "선생님이 허용한 기간 동안만" : "고칠 수 없을 수도 있어요. 잘 확인해 주세요."}</p> : null}
        </div>
      ) : null}

      {hint ? <div className="notice notice-warn" role="alert" style={{ marginTop: 16 }}>{hint}</div> : null}
      <div className="sticky-actions">
        {step > 0 ? <button type="button" className="btn" onClick={() => go(step - 1)}>이전</button> : <Link className="btn" href="/student/home">목록</Link>}
        {step < 5 ? (
          <button type="button" className="btn btn-primary" onClick={() => go(step + 1)}>다음</button>
        ) : editable ? (
          <button type="button" className="btn btn-primary" onClick={submit} disabled={save.state === "saving"}>{submitted ? "수정 내용 제출" : "제출하기"}</button>
        ) : (
          <Link className="btn btn-primary" href="/student/home">목록으로</Link>
        )}
      </div>
      <p className="save-state" data-state={save.state} aria-live="polite">{editable ? save.label : ""}</p>
    </div>
  );
}
