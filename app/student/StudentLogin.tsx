"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

export function StudentLogin() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [classCode, setClassCode] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step === 1) {
      if (classCode.replace(/\W/g, "").length < 6) return setError("학급 코드 6자리를 입력해 주세요.");
      setError("");
      return setStep(2);
    }
    setBusy(true);
    setError("");
    const r = await api("POST", "/api/student/login", { classCode, name, code });
    setBusy(false);
    if (r.ok) router.replace("/student/home");
    else setError(r.data.error ?? "접속하지 못했어요.");
  }

  return (
    <form onSubmit={submit} noValidate>
      <p className="step-label">{step}/2 단계</p>
      <div className="steps" aria-hidden="true"><span data-on="true" /><span data-on={step === 2} /></div>
      {step === 1 ? (
        <>
          <h1>학급 코드를 입력하세요</h1>
          <p className="muted-2">선생님이 알려 준 6자리 코드예요.</p>
          <div className="field">
            <label htmlFor="classCode">학급 코드</label>
            <input id="classCode" className="code-input" type="text" inputMode="text" autoComplete="off" autoCapitalize="characters" maxLength={10} value={classCode} onChange={(e) => setClassCode(e.target.value)} autoFocus />
          </div>
        </>
      ) : (
        <>
          <h1>이름과 접속 코드를 입력하세요</h1>
          <p className="muted-2">접속 코드는 선생님께 받은 종이에 있어요. 친구에게 보여 주지 마세요.</p>
          <div className="field">
            <label htmlFor="name">이름</label>
            <input id="name" type="text" autoComplete="off" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="field">
            <label htmlFor="code">개인 접속 코드 (8자리)</label>
            <input id="code" className="code-input" type="text" autoComplete="off" autoCapitalize="characters" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
        </>
      )}
      {error ? <div className="notice notice-danger" role="alert" style={{ marginBottom: 16 }}>{error}</div> : null}
      <div className="row">
        {step === 2 ? <button type="button" className="btn" onClick={() => { setStep(1); setError(""); }}>이전</button> : null}
        <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={busy}>{busy ? "확인 중…" : step === 1 ? "다음" : "들어가기"}</button>
      </div>
    </form>
  );
}
