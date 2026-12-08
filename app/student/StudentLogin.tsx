"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

export function StudentLogin({ linkCode = "" }: { linkCode?: string }) {
  const router = useRouter();
  const [classCode, setClassCode] = useState(linkCode);
  const [codeLocked, setCodeLocked] = useState(Boolean(linkCode));
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [needNumber, setNeedNumber] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (classCode.replace(/\W/g, "").length < 6) return setError("학급 코드 6자리를 입력해 주세요.");
    if (!name.trim()) return setError("이름을 입력해 주세요.");
    setBusy(true);
    setError("");
    const r = await api("POST", "/api/student/login", { classCode, name, number: number ? Number(number) : undefined });
    setBusy(false);
    if (r.ok) return router.replace("/student/home");
    if (r.data.code === "need_number") setNeedNumber(true);
    setError(r.data.error ?? "들어가지 못했어요.");
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1>{codeLocked ? "내 이름을 입력하세요" : "학급 코드와 이름을 입력하세요"}</h1>
      {codeLocked ? (
        <p className="muted-2">
          학급 코드 <strong>{classCode}</strong> 로 들어가요.{" "}
          <button type="button" className="btn btn-sm" onClick={() => { setCodeLocked(false); setClassCode(""); }}>다른 코드 입력</button>
        </p>
      ) : (
        <>
          <p className="muted-2">학급 코드는 선생님이 알려 준 6자리예요. 내 이름을 정확히 쓰세요.</p>
          <div className="field">
            <label htmlFor="classCode">학급 코드</label>
            <input id="classCode" className="code-input" type="text" inputMode="text" autoComplete="off" autoCapitalize="characters" maxLength={10} value={classCode} onChange={(e) => setClassCode(e.target.value)} autoFocus />
          </div>
        </>
      )}
      <div className="field">
        <label htmlFor="name">이름</label>
        <input id="name" type="text" autoComplete="off" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} autoFocus={codeLocked} />
      </div>
      {needNumber ? (
        <div className="field">
          <label htmlFor="number">내 번호</label>
          <input id="number" type="number" inputMode="numeric" min={1} max={99} value={number} onChange={(e) => setNumber(e.target.value)} />
        </div>
      ) : null}
      {error ? <div className="notice notice-danger" role="alert" style={{ marginBottom: 16 }}>{error}</div> : null}
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? "확인 중…" : "들어가기"}</button>
      <p className="muted" style={{ marginTop: 12, fontSize: "0.85rem" }}>친구 이름으로 들어가면 안 돼요. 다른 사람 이름으로 들어간 기록은 선생님이 볼 수 있어요.</p>
    </form>
  );
}
