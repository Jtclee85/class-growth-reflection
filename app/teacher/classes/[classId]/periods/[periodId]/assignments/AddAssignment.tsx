"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

export function AddAssignment({ periodId, students }: { periodId: string; students: { id: string; label: string }[] }) {
  const router = useRouter();
  const [ev, setEv] = useState("");
  const [tg, setTg] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <form className="panel" onSubmit={async (e) => {
      e.preventDefault();
      const r = await api("POST", `/api/periods/${periodId}/assignments`, { action: "add", evaluatorId: ev, targetId: tg });
      setMsg(r.ok ? "추가했습니다." : r.data.error ?? "실패");
      router.refresh();
    }}>
      <h2>배정 직접 추가</h2>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div className="field" style={{ marginBottom: 0 }}><label htmlFor="ev">평가하는 학생</label><select id="ev" value={ev} onChange={(e) => setEv(e.target.value)}><option value="">선택</option>{students.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
        <div className="field" style={{ marginBottom: 0 }}><label htmlFor="tg">평가 대상</label><select id="tg" value={tg} onChange={(e) => setTg(e.target.value)}><option value="">선택</option>{students.filter((s) => s.id !== ev).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
        <button className="btn" type="submit" disabled={!ev || !tg}>추가</button>
      </div>
      {msg ? <p className="muted" role="status" style={{ marginTop: 8 }}>{msg}</p> : null}
    </form>
  );
}
