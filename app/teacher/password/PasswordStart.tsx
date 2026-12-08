"use client";
import { useState } from "react";
import { api } from "@/components/api";
import { CreatedView, type Created } from "../login/TeacherStart";

export function PasswordStart({ studentBase }: { studentBase: string }) {
  const [password, setPassword] = useState("");
  const [className, setClassName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  if (created) return <CreatedView created={created} studentBase={studentBase} reentry="code" />;
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr("");
        const r = await api<Created>("POST", "/api/auth/password", { password, className: className || undefined });
        setBusy(false);
        if (!r.ok) return setErr(r.data.error ?? "들어가지 못했습니다.");
        setCreated(r.data);
      }}
    >
      <p className="muted">API 키가 없어도 개발자가 준비한 키로 AI 코칭과 행특 초안을 쓸 수 있습니다. 시작하면 내 학급이 새로 만들어지고, 다시 들어올 때 쓸 교사 코드를 드립니다.</p>
      <div className="field">
        <label htmlFor="pw">비밀번호</label>
        <input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="cname">학급 이름 (비우면 ‘우리 반’)</label>
        <input id="cname" type="text" value={className} onChange={(e) => setClassName(e.target.value)} placeholder="예) 6학년 1반" maxLength={40} />
      </div>
      {err ? <div className="notice notice-danger" role="alert" style={{ marginBottom: 12 }}>{err}</div> : null}
      <button className="btn btn-primary btn-block" type="submit" disabled={busy || !password}>{busy ? "확인 중…" : "시작하기"}</button>
      <p className="muted" style={{ marginTop: 12, fontSize: "0.85rem" }}>이미 이 방식으로 시작했다면 비밀번호 대신 <a href="/teacher/login">교사 코드로 다시 들어가기</a>를 쓰세요.</p>
    </form>
  );
}
