"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";
import type { PeriodRow } from "@/lib/authz";

export function SettingsForm({ period }: { period: PeriodRow }) {
  const router = useRouter();
  const [f, setF] = useState({ title: period.title, startsOn: period.starts_on, endsOn: period.ends_on });
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api("PATCH", `/api/periods/${period.id}`, f);
    setBusy(false);
    if (r.ok) { setMsg({ kind: "ok", text: "저장했습니다." }); router.refresh(); }
    else setMsg({ kind: "err", text: r.data.error ?? "실패" });
  }

  return (
    <form className="panel" onSubmit={save}>
      <h2>기간</h2>
      <div className="field"><label htmlFor="title">평가 기간 이름</label><input id="title" type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={60} /></div>
      <div className="row">
        <div className="field" style={{ flex: 1 }}><label htmlFor="s">시작일</label><input id="s" type="date" value={f.startsOn} onChange={(e) => setF({ ...f, startsOn: e.target.value })} /></div>
        <div className="field" style={{ flex: 1 }}><label htmlFor="e">종료일</label><input id="e" type="date" value={f.endsOn} onChange={(e) => setF({ ...f, endsOn: e.target.value })} /></div>
      </div>
      <div className="row">
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "저장 중…" : "저장"}</button>
        {msg ? <span role="status" className={`tag ${msg.kind === "ok" ? "tag-ok" : "tag-danger"}`}>{msg.text}</span> : null}
      </div>
    </form>
  );
}
