"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import { CopyText } from "@/components/CopyText";
import { studentLink } from "@/lib/student-link";

export type Created = { classId: string; classCode: string; recoveryCode: string };

export function CreatedView({ created, studentBase, reentry }: { created: Created; studentBase: string; reentry: "key" | "code" }) {
  const router = useRouter();
  return (
    <div className="stack">
      <div className="notice notice-ok" role="status">학급이 만들어졌습니다. 아래 접속 주소를 학생에게 보내 주세요.</div>
      <section className="panel">
        <h2>학생에게 알려 줄 것</h2>
        <dl className="kv">
          <dt>접속 주소</dt><dd><CopyText text={studentLink(studentBase, created.classCode)} /></dd>
          <dt>학급 코드</dt><dd><strong className="code-big">{created.classCode}</strong></dd>
        </dl>
        <p className="muted" style={{ marginTop: 8 }}>이 주소에는 학급 코드가 들어 있어 학생은 자기 이름만 입력하면 들어오고, 명단에 자동으로 등록됩니다. 주소 없이 첫 화면에서 들어오는 학생은 학급 코드도 입력합니다.</p>
      </section>
      <section className="panel">
        <h2>내 교사 코드 (지금 한 번만 표시)</h2>
        <p><strong className="code-big">{created.recoveryCode}</strong></p>
        <p className="muted">{reentry === "key"
          ? "평소에는 같은 API 키를 다시 넣으면 들어옵니다. 키를 바꾸거나 잃어버렸을 때 이 코드로 들어올 수 있으니 따로 적어 두세요."
          : "다음부터는 첫 화면의 ‘교사로 시작하기’ → ‘교사 코드로 다시 들어가기’에 이 코드를 넣어 내 학급으로 들어옵니다. 비밀번호로 다시 시작하면 새 계정이 만들어지니 꼭 적어 두세요."}</p>
      </section>
      <button className="btn btn-primary btn-block" type="button" onClick={() => router.replace(`/teacher/classes/${created.classId}/roster`)}>학생 명단 화면으로 가기</button>
    </div>
  );
}

export function TeacherStart({ studentBase }: { studentBase: string }) {
  const router = useRouter();
  const [apiKey, setKey] = useState("");
  const [provider, setProvider] = useState<"" | "openai" | "gemini">("");
  const [className, setClassName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  const [recovery, setRecovery] = useState("");
  const [recErr, setRecErr] = useState("");
  const detected = apiKey.trim().startsWith("AIza") ? "gemini" : apiKey.trim() ? "openai" : "";
  const effective = provider || detected;

  if (created) return <CreatedView created={created} studentBase={studentBase} reentry="key" />;

  return (
    <div className="stack">
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          const r = await api<{ created: boolean } & Partial<Created>>("POST", "/api/auth/teacher", { apiKey, provider: provider || undefined, className: className || undefined });
          setBusy(false);
          if (!r.ok) return setErr(r.data.problems?.[0]?.message ?? r.data.error ?? "들어가지 못했습니다.");
          if (r.data.created) setCreated(r.data as Created);
          else router.replace("/teacher");
        }}
      >
        <h2>AI API 키로 시작하기</h2>
        <p className="muted">OpenAI 또는 Google Gemini API 키를 넣으면 학급 코드와 학생 접속 주소가 바로 만들어집니다. 다음에 같은 키를 넣으면 내 학급으로 다시 들어옵니다.</p>
        <div className="field">
          <label htmlFor="key">API 키</label>
          <input id="key" type="password" value={apiKey} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder="sk-… 또는 AIza…" />
          {effective ? <span className="hint">{effective === "gemini" ? "Google Gemini" : "OpenAI"} 키로 인식했습니다.</span> : null}
          {effective === "gemini" ? <div className="notice notice-warn" style={{ marginTop: 8 }}>Gemini 무료 키(결제 미등록)로 보낸 내용은 Google 이 제품 개선에 쓸 수 있습니다. 이름은 가려서 보내지만 학생이 쓴 문장은 그대로 가므로, 실제 학생 자료에는 결제를 등록한 유료 키를 권장합니다.</div> : null}
        </div>
        <div className="field">
          <label htmlFor="prov">업체</label>
          <select id="prov" value={provider} onChange={(e) => setProvider(e.target.value as "" | "openai" | "gemini")}>
            <option value="">자동 인식</option>
            <option value="openai">OpenAI</option>
            <option value="gemini">Google Gemini</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="cname">학급 이름 (처음 한 번만, 비우면 ‘우리 반’)</label>
          <input id="cname" type="text" value={className} onChange={(e) => setClassName(e.target.value)} placeholder="예) 6학년 1반" maxLength={40} />
        </div>
        {err ? <div className="notice notice-danger" role="alert" style={{ marginBottom: 12 }}>{err}</div> : null}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy || apiKey.trim().length < 20}>{busy ? "키 확인 중…" : "키 입력하고 시작"}</button>
        <p className="muted" style={{ marginTop: 12, fontSize: "0.85rem" }}>키는 서버에서 암호화해 저장하고 화면으로 다시 보내지 않습니다. 처음 등록할 때 업체에 키가 유효한지만 확인합니다(요금 없음, 학생 자료는 보내지 않음).</p>
      </form>
      <details className="panel">
        <summary>교사 코드로 다시 들어가기</summary>
        <form
          style={{ marginTop: 12 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await api("POST", "/api/auth/recovery", { code: recovery });
            if (r.ok) router.replace("/teacher");
            else setRecErr(r.data.error ?? "들어가지 못했습니다.");
          }}
        >
          <div className="field"><label htmlFor="rec">교사 코드</label><input id="rec" type="text" value={recovery} onChange={(e) => setRecovery(e.target.value)} autoComplete="off" placeholder="XXXX-XXXX-XXXX-XXXX" /></div>
          {recErr ? <div className="notice notice-danger" role="alert" style={{ marginBottom: 12 }}>{recErr}</div> : null}
          <button className="btn" type="submit">교사 코드로 들어가기</button>
        </form>
      </details>
    </div>
  );
}
