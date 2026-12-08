"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

export function PrivacyForms({ classId, className, notice, retentionUntil, isOwner, archived, teachers }: {
  classId: string; className: string; notice: string; retentionUntil: string | null; isOwner: boolean; archived: boolean; teachers: { email: string; role: string }[];
}) {
  const router = useRouter();
  const [text, setText] = useState(notice);
  const [retention, setRetention] = useState(retentionUntil ?? "");
  const [email, setEmail] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [msg, setMsg] = useState("");
  const patch = async (b: unknown, done: string) => {
    const r = await api("PATCH", `/api/classes/${classId}`, b);
    setMsg(r.ok ? done : r.data.error ?? "실패");
    router.refresh();
  };
  return (
    <div className="stack">
      {msg ? <div className="notice notice-info" role="status">{msg}</div> : null}
      <section className="panel">
        <h2>학생·보호자 안내문</h2>
        <p className="muted">학생 화면의 ‘활동 안내’에 표시됩니다. 학교 기준에 맞게 고치세요.</p>
        <div className="field"><label htmlFor="notice" className="sr-only">안내문</label><textarea id="notice" rows={10} value={text} onChange={(e) => setText(e.target.value)} /></div>
        <button className="btn" type="button" onClick={() => patch({ purposeNotice: text }, "안내문을 저장했습니다.")}>안내문 저장</button>
      </section>
      <section className="panel">
        <h2>보관 기간</h2>
        <p className="muted">이 날짜가 지나면 학급과 모든 학생 자료(응답, 검토, 관찰, 초안)가 자동 삭제됩니다.</p>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0 }}><label htmlFor="ret">삭제 예정일</label><input id="ret" type="date" value={retention} onChange={(e) => setRetention(e.target.value)} /></div>
          <button className="btn" type="button" onClick={() => patch({ retentionUntil: retention || null }, "보관 기간을 저장했습니다.")}>저장</button>
        </div>
      </section>
      <section className="panel">
        <h2>학급 교사</h2>
        <ul className="bullets">{teachers.map((t) => <li key={t.email}>{t.email} · {t.role === "owner" ? "담당" : "공동"}</li>)}</ul>
        {isOwner ? (
          <div className="row" style={{ alignItems: "flex-end", marginTop: 8 }}>
            <div className="field" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}><label htmlFor="co">공동 교사 이메일 (이 앱에 한 번 로그인한 계정)</label><input id="co" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <button className="btn" type="button" onClick={async () => { const r = await api("POST", `/api/classes/${classId}/teachers`, { email }); setMsg(r.ok ? "추가했습니다." : r.data.error ?? "실패"); router.refresh(); }}>추가</button>
          </div>
        ) : null}
      </section>
      <section className="panel">
        <h2>학급 보관·삭제</h2>
        <div className="row">
          <button className="btn" type="button" onClick={() => patch({ archived: !archived }, archived ? "보관을 해제했습니다." : "보관했습니다. 학생 접속이 막힙니다.")}>{archived ? "보관 해제" : "학급 보관 (학생 접속 중지)"}</button>
          <button className="btn" type="button" onClick={() => window.confirm("학급 코드를 바꾸면 기존 코드로는 접속할 수 없습니다. 계속할까요?") && patch({ regenerateClassCode: true }, "학급 코드를 바꿨습니다.")}>학급 코드 바꾸기</button>
        </div>
        {isOwner ? (
          <div style={{ marginTop: 16 }}>
            <p className="muted">영구 삭제: 학급명 “{className}”을 입력하면 모든 학생 자료가 즉시 삭제되며 되돌릴 수 없습니다.</p>
            <div className="row" style={{ alignItems: "flex-end" }}>
              <div className="field" style={{ marginBottom: 0 }}><label htmlFor="del">학급명 확인</label><input id="del" type="text" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} /></div>
              <button className="btn btn-danger" type="button" disabled={confirmName !== className} onClick={async () => { const r = await api("DELETE", `/api/classes/${classId}`, { confirmName }); if (r.ok) router.replace("/teacher"); else setMsg(r.data.error ?? "실패"); }}>영구 삭제</button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
