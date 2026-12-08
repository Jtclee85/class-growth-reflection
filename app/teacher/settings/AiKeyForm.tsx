"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

type Status = { configured: false } | { configured: true; provider: "openai" | "gemini"; model: string; keyHint: string; verifiedAt: string | null };
const DEFAULTS = { openai: "gpt-4o-mini", gemini: "gemini-2.5-flash" } as const;

export function AiKeyForm({ status }: { status: Status }) {
  const router = useRouter();
  const [provider, setProvider] = useState<"openai" | "gemini">(status.configured ? status.provider : "openai");
  const [model, setModel] = useState(status.configured ? status.model : "");
  const [apiKey, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    const r = await api<{ verified: boolean; error: string | null }>("PUT", "/api/teacher/ai-settings", { provider, model, apiKey, test: true });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.problems?.[0]?.message ?? r.data.error ?? "저장하지 못했습니다." });
    setKey("");
    setMsg(r.data.verified ? { ok: true, text: "저장했고 연결도 확인했습니다." } : { ok: false, text: `저장했지만 연결 확인에 실패했습니다: ${r.data.error ?? ""} 키나 모델 이름을 다시 확인하세요.` });
    router.refresh();
  };
  const test = async () => {
    setBusy(true);
    const r = await api<{ verified: boolean; error: string | null }>("POST", "/api/teacher/ai-settings");
    setBusy(false);
    setMsg(r.ok && r.data.verified ? { ok: true, text: "연결이 정상입니다." } : { ok: false, text: `연결 실패: ${r.data.error ?? ""}` });
    router.refresh();
  };
  const remove = async () => {
    if (!confirm("등록한 AI 키를 지울까요? 이후 코칭과 초안은 규칙 기반으로만 만들어집니다.")) return;
    setBusy(true);
    await api("DELETE", "/api/teacher/ai-settings");
    setBusy(false);
    setMsg({ ok: true, text: "키를 지웠습니다." });
    router.refresh();
  };

  return (
    <div className="panel">
      <h2>내 AI 키</h2>
      {status.configured ? (
        <dl className="kv" style={{ marginBottom: 12 }}>
          <dt>업체</dt><dd>{status.provider === "openai" ? "OpenAI" : "Google Gemini"}</dd>
          <dt>모델</dt><dd>{status.model}</dd>
          <dt>키</dt><dd>{status.keyHint} (끝 4자리만 표시)</dd>
          <dt>연결 확인</dt><dd>{status.verifiedAt ? new Date(status.verifiedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : <span className="tag tag-warn">확인 안 됨</span>}</dd>
        </dl>
      ) : <p className="muted">등록된 키가 없습니다. 키가 없어도 앱은 쓸 수 있고, 코칭과 행특 초안은 규칙 기반 문장으로 만들어집니다.</p>}
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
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
          <label htmlFor="ak">{status.configured ? "새 API 키 (바꿀 때만 입력)" : "API 키"}</label>
          <input id="ak" type="password" value={apiKey} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} />
        </div>
        <div className="row">
          <button className="btn btn-primary" type="submit" disabled={busy || apiKey.trim().length < 20}>{busy ? "확인 중…" : "저장하고 연결 확인"}</button>
          {status.configured ? <button className="btn" type="button" disabled={busy} onClick={test}>연결만 다시 확인</button> : null}
          {status.configured ? <button className="btn btn-danger" type="button" disabled={busy} onClick={remove}>키 지우기</button> : null}
        </div>
      </form>
      {msg ? <div className={`notice ${msg.ok ? "notice-ok" : "notice-danger"}`} role="status" style={{ marginTop: 12 }}>{msg.text}</div> : null}
    </div>
  );
}
