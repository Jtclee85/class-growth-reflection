"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

export function DevLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  return (
    <form
      className="panel"
      style={{ marginTop: 24 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await api("POST", "/api/auth/dev-login", { email });
        if (r.ok) router.replace("/teacher");
        else setErr(r.data.error ?? "실패");
      }}
    >
      <p className="tag tag-warn">개발·미리보기 전용</p>
      <p className="muted">운영 환경에서는 표시되지 않습니다. 승인 목록에 있는 가상 교사 계정만 사용할 수 있습니다.</p>
      <div className="field"><label htmlFor="dev-email">교사 이메일</label><input id="dev-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      {err ? <div className="notice notice-danger" role="alert" style={{ marginBottom: 12 }}>{err}</div> : null}
      <button className="btn" type="submit">개발용 로그인</button>
    </form>
  );
}
