"use client";
import { CopyText } from "@/components/CopyText";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

type Student = { id: string; number: number; name: string; status: string; self_registered: boolean; last_login_at: string | null };

const STATUS = [
  ["active", "참여"],
  ["absent", "결석·장기 부재 (동료평가 제외)"],
  ["excluded", "참여 제외 (접속 불가)"],
  ["transferred_out", "전출 (접속 불가)"],
] as const;

export function RosterManager({ classId, classCode, studentUrl, registrationOpen, students }: { classId: string; classCode: string; studentUrl: string; registrationOpen: boolean; students: Student[] }) {
  const router = useRouter();
  const [roster, setRoster] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<{ id: string; number: string; name: string } | null>(null);

  const say = (ok: boolean, text: string) => { setMsg(ok ? text : ""); setErr(ok ? "" : text); router.refresh(); };
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const r = await api<{ added: number }>("POST", `/api/classes/${classId}/students`, { roster });
    if (r.ok) setRoster("");
    say(r.ok, r.ok ? `${r.data.added}명을 미리 등록했습니다.` : r.data.error ?? "실패");
  }
  async function toggle() {
    const r = await api("PATCH", `/api/classes/${classId}`, { registrationOpen: !registrationOpen });
    say(r.ok, r.ok ? (registrationOpen ? "등록을 마감했습니다. 이제 명단에 있는 이름만 들어올 수 있습니다." : "등록을 다시 열었습니다.") : r.data.error ?? "실패");
  }
  async function setStatus(id: string, status: string) {
    const r = await api<{ synced: unknown[] }>("PATCH", `/api/classes/${classId}/students/${id}`, { status });
    say(r.ok, r.ok ? `상태를 바꿨습니다.${r.data.synced?.length ? " 열린 평가 기간의 동료평가 배정을 다시 맞췄습니다." : ""}` : r.data.error ?? "실패");
  }
  async function saveEdit() {
    if (!edit) return;
    const r = await api("PATCH", `/api/classes/${classId}/students/${edit.id}`, { name: edit.name.trim(), number: Number(edit.number) });
    if (r.ok) setEdit(null);
    say(r.ok, r.ok ? "고쳤습니다." : r.data.error ?? "실패");
  }
  async function remove(s: Student) {
    if (!window.confirm(`${s.number}번 ${s.name} 줄을 명단에서 지울까요? (잘못 등록된 경우)`)) return;
    const r = await api("DELETE", `/api/classes/${classId}/students/${s.id}`);
    say(r.ok, r.ok ? "지웠습니다." : r.data.error ?? "실패");
  }

  return (
    <div className="stack">
      <section className="panel">
        <h2>학생은 이름만 입력하면 들어옵니다</h2>
        <dl className="kv">
          <dt>접속 주소</dt><dd><CopyText text={studentUrl} /></dd>
          <dt>학급 코드</dt><dd><strong className="code-big">{classCode}</strong></dd>
          <dt>명단 등록</dt><dd>{registrationOpen ? <span className="tag tag-ok">열림 — 처음 들어오는 이름이 자동 등록됨</span> : <span className="tag">마감 — 명단에 있는 이름만 입장</span>}</dd>
        </dl>
        <p className="muted" style={{ marginTop: 8 }}>학생이 접속 주소로 들어와 이름을 입력하면 아래 명단이 채워집니다(주소 없이 들어오면 학급 코드도 입력). 모두 들어오면 등록을 마감하세요. 마감하면 모르는 이름이나 장난 이름이 더 생기지 않습니다.</p>
        <button className={`btn ${registrationOpen ? "btn-primary" : ""}`} type="button" onClick={toggle}>{registrationOpen ? "등록 마감하기" : "등록 다시 열기"}</button>
      </section>

      {msg ? <div className="notice notice-ok" role="status">{msg}</div> : null}
      {err ? <div className="notice notice-danger" role="alert">{err}</div> : null}

      <section>
        <h2>학생 명단 {students.length}명</h2>
        {students.length ? (
          <div className="table-wrap">
            <table style={{ minWidth: 560 }}>
              <thead><tr><th className="num">번호</th><th>이름</th><th>참여 상태</th><th>최근 입장</th><th></th></tr></thead>
              <tbody>
                {students.map((s) => edit?.id === s.id ? (
                  <tr key={s.id}>
                    <td className="num"><input aria-label="번호" type="number" min={1} max={99} value={edit.number} onChange={(e) => setEdit({ ...edit, number: e.target.value })} style={{ width: 64 }} /></td>
                    <td><input aria-label="이름" type="text" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={30} /></td>
                    <td colSpan={2} />
                    <td className="row"><button className="btn btn-sm btn-primary" type="button" onClick={saveEdit}>저장</button><button className="btn btn-sm" type="button" onClick={() => setEdit(null)}>취소</button></td>
                  </tr>
                ) : (
                  <tr key={s.id}>
                    <td className="num">{s.number}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{s.name} {s.self_registered ? <span className="tag" title="학생이 직접 등록">자동</span> : null}</td>
                    <td>
                      <label className="sr-only" htmlFor={`st-${s.id}`}>{s.name} 참여 상태</label>
                      <select id={`st-${s.id}`} value={s.status} onChange={(e) => setStatus(s.id, e.target.value)} style={{ minHeight: 34, padding: "2px 8px" }}>
                        {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </td>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{s.last_login_at ? new Date(s.last_login_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "아직 안 들어옴"}</td>
                    <td className="row" style={{ flexWrap: "nowrap" }}>
                      <button className="btn btn-sm" type="button" onClick={() => setEdit({ id: s.id, number: String(s.number), name: s.name })}>고치기</button>
                      <button className="btn btn-sm btn-danger" type="button" onClick={() => remove(s)}>지우기</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty">아직 들어온 학생이 없습니다. 학생에게 접속 주소와 학급 코드를 알려 주세요.</div>}
      </section>

      <details className="panel">
        <summary>(선택) 명단 미리 넣기</summary>
        <form onSubmit={add} style={{ marginTop: 12 }}>
          <p className="muted">번호를 정해 두고 싶거나 동명이인이 있으면 미리 넣어 두세요. 학생이 같은 이름으로 들어오면 그 줄로 연결됩니다. 한 줄에 한 명씩 “번호,이름” 또는 “이름”.</p>
          <div className="field">
            <label htmlFor="roster">명단</label>
            <textarea id="roster" rows={5} placeholder={"1,가상학생\n2,예시학생"} value={roster} onChange={(e) => setRoster(e.target.value)} />
          </div>
          <div className="row">
            <label className="btn btn-sm" style={{ margin: 0 }}>
              CSV 파일 불러오기
              <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRoster(await f.text()); }} />
            </label>
            <button className="btn btn-primary" type="submit" disabled={!roster.trim()}>명단에 넣기</button>
          </div>
        </form>
      </details>
    </div>
  );
}
