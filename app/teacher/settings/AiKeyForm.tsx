"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

type Status = { configured: false; shared?: boolean } | { configured: true; shared: boolean; provider: "openai" | "gemini"; model: string; keyHint: string; verifiedAt: string | null };
const DEFAULTS = { openai: "gpt-6-luna", gemini: "gemini-3.5-flash-lite" } as const;

export function AiKeyForm({ status }: { status: Status }) {
  const router = useRouter();
  const [provider, setProvider] = useState<"openai" | "gemini">(status.configured ? status.provider : "openai");
  const [model, setModel] = useState(status.configured ? status.model : "");
  const [apiKey, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [recovery, setRecovery] = useState("");

  const save = async () => {
    setBusy(true);
    setMsg(null);
    const r = await api("PUT", "/api/teacher/ai-settings", { provider, model, apiKey });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.problems?.[0]?.message ?? r.data.error ?? "저장하지 못했습니다." });
    setKey("");
    setMsg({ ok: true, text: "새 키를 확인하고 저장했습니다. 이제부터는 새 키로 들어옵니다(이전 키로는 들어올 수 없음)." });
    router.refresh();
  };
  const test = async () => {
    setBusy(true);
    const r = await api<{ verified: boolean; error: string | null }>("POST", "/api/teacher/ai-settings");
    setBusy(false);
    setMsg(r.ok && r.data.verified ? { ok: true, text: "연결이 정상입니다." } : { ok: false, text: `연결 실패: ${r.data.error ?? ""}` });
    router.refresh();
  };
  const reissue = async () => {
    if (!confirm("교사 코드를 새로 만들까요? 이전 교사 코드는 바로 쓸 수 없게 됩니다.")) return;
    const r = await api<{ recoveryCode: string }>("POST", "/api/teacher/recovery");
    if (r.ok) setRecovery(r.data.recoveryCode);
  };

  return (
    <div className="stack">
      <div className="panel">
        <h2>내 AI 키</h2>
        {status.configured ? (
          <dl className="kv" style={{ marginBottom: 12 }}>
            <dt>업체</dt><dd>{status.provider === "openai" ? "OpenAI" : "Google Gemini"}</dd>
            <dt>모델</dt><dd>{status.model}</dd>
            <dt>키</dt><dd>{status.shared ? "개발자 제공 키 (내용은 표시하지 않음)" : `${status.keyHint} (끝 4자리만 표시)`}</dd>
            {status.shared ? null : <><dt>연결 확인</dt><dd>{status.verifiedAt ? new Date(status.verifiedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : <span className="tag tag-warn">확인 안 됨</span>}</dd></>}
          </dl>
        ) : <p className="muted">{status.shared ? "개발자 제공 키가 아직 설정되지 않아 규칙 기반 문장으로 만들어집니다." : "등록된 키가 없습니다."}</p>}
        {status.configured ? <button className="btn btn-sm" type="button" disabled={busy} onClick={test}>모델 동작 확인</button> : null}
      </div>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <h2>{status.configured && !status.shared ? "키·모델 바꾸기" : "내 API 키 등록하기"}</h2>
        <p className="muted">키는 이 앱에 들어오는 열쇠이기도 합니다. 등록하면 다음부터 이 키로도 들어올 수 있고, AI 는 내 키로 호출됩니다.</p>
        <div className="field">
          <label htmlFor="ap">업체</label>
          <select id="ap" value={provider} onChange={(e) => { setProvider(e.target.value as "openai" | "gemini"); setModel(""); }}>
            <option value="openai">OpenAI</option>
            <option value="gemini">Google Gemini</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="am">모델 (비우면 {DEFAULTS[provider]})</label>
          <input id="am" type="text" value={model} placeholder={DEFAULTS[provider]} onChange={(e) => setModel(e.target.value)} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="ak">API 키 (모델만 바꿔도 키를 다시 입력)</label>
          <input id="ak" type="password" value={apiKey} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} />
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy || apiKey.trim().length < 20}>{busy ? "확인 중…" : "확인하고 저장"}</button>
        {msg ? <div className={`notice ${msg.ok ? "notice-ok" : "notice-danger"}`} role="status" style={{ marginTop: 12 }}>{msg.text}</div> : null}
      </form>
      <div className="panel">
        <h2>교사 코드</h2>
        <p className="muted">‘교사 코드로 다시 들어가기’에 쓰는 코드입니다. 처음 시작할 때 한 번 보여 드렸습니다. 잃어버렸다면 새로 만드세요.</p>
        {recovery ? <p><strong className="code-big">{recovery}</strong> <span className="muted">(지금 한 번만 표시)</span></p> : null}
        <button className="btn" type="button" onClick={reissue}>교사 코드 새로 만들기</button>
      </div>
    </div>
  );
}
