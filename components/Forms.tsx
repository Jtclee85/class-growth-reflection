"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

export function CreateClassForm() {
  const router = useRouter();
  const year = new Date().getFullYear();
  const [schoolYear, setYear] = useState(year);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await api<{ id: string }>("POST", "/api/classes", { schoolYear, name });
        if (!r.ok) return setErr(r.data.error ?? "실패");
        router.push(`/teacher/classes/${r.data.id}/roster`);
      }}
    >
      <h2>새 학급 만들기</h2>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div className="field" style={{ width: 120, marginBottom: 0 }}><label htmlFor="cy">학년도</label><input id="cy" type="number" value={schoolYear} onChange={(e) => setYear(Number(e.target.value))} /></div>
        <div className="field" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}><label htmlFor="cn">학급명</label><input id="cn" type="text" placeholder="예) 6학년 1반" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <button className="btn btn-primary" type="submit">만들기</button>
      </div>
      {err ? <div className="notice notice-danger" role="alert" style={{ marginTop: 12 }}>{err}</div> : null}
    </form>
  );
}

export function CreatePeriodForm({ classId }: { classId: string }) {
  const router = useRouter();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const [title, setTitle] = useState("한 해 돌아보기");
  const [startsOn, setStart] = useState(today);
  const [endsOn, setEnd] = useState(today);
  const [err, setErr] = useState("");
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await api<{ id: string }>("POST", `/api/classes/${classId}/periods`, { title, startsOn, endsOn });
        if (!r.ok) return setErr(r.data.error ?? "실패");
        router.push(`/teacher/classes/${classId}/periods/${r.data.id}/settings`);
      }}
    >
      <h2>새 평가 기간</h2>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div className="field" style={{ flex: 2, minWidth: 180, marginBottom: 0 }}><label htmlFor="pt">이름</label><input id="pt" type="text" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="field" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}><label htmlFor="ps">시작일</label><input id="ps" type="date" value={startsOn} onChange={(e) => setStart(e.target.value)} /></div>
        <div className="field" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}><label htmlFor="pe">종료일</label><input id="pe" type="date" value={endsOn} onChange={(e) => setEnd(e.target.value)} /></div>
        <button className="btn btn-primary" type="submit">만들기</button>
      </div>
      {err ? <div className="notice notice-danger" role="alert" style={{ marginTop: 12 }}>{err}</div> : null}
    </form>
  );
}
