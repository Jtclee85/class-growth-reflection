"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

type Student = { id: string; number: number; name: string; status: string; issued_at: string | null; locked: boolean };
type Issued = { studentId: string; number: number; name: string; code: string };

const STATUS = [
  ["active", "참여"],
  ["absent", "결석·장기 부재 (동료평가 제외)"],
  ["excluded", "참여 제외 (접속 불가)"],
  ["transferred_out", "전출 (접속 불가)"],
] as const;

export function RosterManager({ classId, className, classCode, students }: { classId: string; className: string; classCode: string; students: Student[] }) {
  const router = useRouter();
  const [roster, setRoster] = useState("");
  const [issued, setIssued] = useState<Issued[]>([]);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const r = await api<{ issued: Issued[] }>("POST", `/api/classes/${classId}/students`, { roster });
    if (!r.ok) return setErr(r.data.error ?? "실패");
    setIssued(r.data.issued);
    setRoster("");
    router.refresh();
  }
  async function reissue(ids: string[] | "all") {
    const label = ids === "all" ? "모든 학생" : `${students.find((s) => s.id === ids[0])?.name} 학생`;
    if (!window.confirm(`${label}의 접속 코드를 새로 만듭니다. 이전 코드는 더 이상 쓸 수 없습니다. 계속할까요?`)) return;
    const r = await api<{ issued: Issued[] }>("POST", `/api/classes/${classId}/codes`, ids === "all" ? { all: true } : { studentIds: ids });
    if (!r.ok) return setErr(r.data.error ?? "실패");
    setIssued(r.data.issued);
    router.refresh();
  }
  async function setStatus(id: string, status: string) {
    const r = await api<{ synced: unknown[] }>("PATCH", `/api/classes/${classId}/students/${id}`, { status });
    setMsg(r.ok ? `상태를 바꿨습니다.${r.data.synced?.length ? " 열린 평가 기간의 동료평가 배정을 다시 맞췄습니다." : ""}` : r.data.error ?? "실패");
    router.refresh();
  }

  return (
    <div className="stack">
      {issued.length ? (
        <section className="panel">
          <div className="row-between no-print">
            <div>
              <h2 style={{ margin: 0 }}>새로 발급한 접속 코드 {issued.length}명</h2>
              <p className="muted" style={{ margin: 0 }}>코드는 암호화해 저장하므로 이 화면을 닫으면 다시 볼 수 없습니다. 지금 인쇄하세요.</p>
            </div>
            <div className="row">
              <button className="btn btn-primary" type="button" onClick={() => window.print()}>접속 안내 인쇄</button>
              <button className="btn" type="button" onClick={() => setIssued([])}>닫기</button>
            </div>
          </div>
          <div className="code-cards" style={{ marginTop: 12 }}>
            {issued.map((s) => (
              <div key={s.studentId} className="code-card">
                <div className="muted" style={{ fontSize: "0.8rem" }}>{className} · 한 해 돌아보기</div>
                <div><strong>{s.number}번 {s.name}</strong></div>
                <div style={{ fontSize: "0.85rem" }}>접속 주소: {origin}/student</div>
                <div style={{ fontSize: "0.85rem" }}>학급 코드: <strong>{classCode}</strong></div>
                <div className="code">{s.code.slice(0, 4)}-{s.code.slice(4)}</div>
                <div className="muted" style={{ fontSize: "0.75rem" }}>개인 접속 코드는 다른 사람에게 보여 주지 마세요.</div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="no-print">
        <div className="row-between" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>학생 명단 {students.length}명</h2>
          {students.length ? <button className="btn btn-sm" type="button" onClick={() => reissue("all")}>전체 접속 코드 재발급</button> : null}
        </div>
        {msg ? <p className="muted" role="status">{msg}</p> : null}
        {students.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th className="num">번호</th><th>이름</th><th>참여 상태</th><th>접속 코드</th><th></th></tr></thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="num">{s.number}</td>
                    <td>{s.name}</td>
                    <td>
                      <label className="sr-only" htmlFor={`st-${s.id}`}>{s.name} 참여 상태</label>
                      <select id={`st-${s.id}`} value={s.status} onChange={(e) => setStatus(s.id, e.target.value)} style={{ minHeight: 34, padding: "2px 8px" }}>
                        {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </td>
                    <td>{s.locked ? <span className="tag tag-danger">잠김(여러 번 틀림)</span> : s.issued_at ? <span className="tag tag-ok">발급됨</span> : <span className="tag tag-warn">없음</span>}</td>
                    <td><button className="btn btn-sm" type="button" onClick={() => reissue([s.id])}>재발급</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty">등록된 학생이 없습니다.</div>}
      </section>

      <form className="panel no-print" onSubmit={add}>
        <h2>학생 추가</h2>
        <p className="muted">한 줄에 한 명씩 “번호,이름” 또는 “이름”을 입력하거나 CSV 파일(번호,이름)을 불러오세요. 추가하면 학생별 접속 코드가 바로 발급됩니다. 전입생도 여기에서 추가합니다.</p>
        <div className="field">
          <label htmlFor="roster">명단</label>
          <textarea id="roster" rows={6} placeholder={"1,가상학생\n2,예시학생"} value={roster} onChange={(e) => setRoster(e.target.value)} />
        </div>
        <div className="row">
          <label className="btn btn-sm" style={{ margin: 0 }}>
            CSV 파일 불러오기
            <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRoster(await f.text()); }} />
          </label>
          <button className="btn btn-primary" type="submit" disabled={!roster.trim()}>추가하고 코드 발급</button>
        </div>
        {err ? <div className="notice notice-danger" role="alert" style={{ marginTop: 12 }}>{err}</div> : null}
      </form>
    </div>
  );
}
