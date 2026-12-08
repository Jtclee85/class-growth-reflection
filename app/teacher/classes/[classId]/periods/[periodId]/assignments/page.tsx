import { q } from "@/lib/db";
import { loadPeriod } from "@/lib/teacher-view";
import { ClassHeader, PeriodTabs, TeacherTop } from "@/components/TeacherChrome";
import { ActionButton } from "@/components/ActionButton";
import { AddAssignment } from "./AddAssignment";

export const metadata = { title: "동료평가 배정" };

export default async function AssignmentsPage({ params }: { params: Promise<{ classId: string; periodId: string }> }) {
  const { classId, periodId } = await params;
  const { t, cls, p } = await loadPeriod(classId, periodId);
  const students = await q<{ id: string; number: number; name: string; status: string }>(`SELECT id, number, name, status FROM students WHERE class_id = $1 ORDER BY number`, [cls.id]);
  const rows = await q<{ id: string; evaluator_id: string; target_id: string; source: string; response: string | null }>(
    `SELECT a.id, a.evaluator_id, a.target_id, a.source, r.status AS response FROM peer_assignments a
     LEFT JOIN peer_responses r ON r.assignment_id = a.id WHERE a.period_id = $1 AND a.active`,
    [p.id],
  );
  const byId = new Map(students.map((s) => [s.id, s]));
  const incoming = new Map<string, number>();
  for (const r of rows) incoming.set(r.target_id, (incoming.get(r.target_id) ?? 0) + 1);
  const active = students.filter((s) => s.status === "active");
  const counts = active.map((s) => incoming.get(s.id) ?? 0);
  const k = p.peer_mode === "whole_class" ? active.length - 1 : Math.min(p.peers_per_student, active.length - 1);
  const anySubmitted = rows.some((r) => r.response === "submitted");
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <ClassHeader cls={cls} current="overview" />
      <PeriodTabs classId={cls.id} period={p} current="assignments" />
      <p className="muted-2">참여 학생 {active.length}명 · 학생당 {k > 0 ? k : 0}명 평가 ({p.peer_mode === "whole_class" ? "반 전체" : "배정"}) · 받는 평가 수 {counts.length ? `${Math.min(...counts)}~${Math.max(...counts)}건` : "-"}</p>
      <div className="row" style={{ marginBottom: 16 }}>
        <ActionButton url={`/api/periods/${p.id}/assignments`} body={{ action: "sync" }} label={rows.length ? "빈자리 채우기 (기존 유지)" : "자동 배정"} className="btn btn-primary btn-sm" />
        {rows.length ? <ActionButton url={`/api/periods/${p.id}/assignments`} body={{ action: "reset" }} label="다시 배정 (제출된 것은 유지)" confirm={anySubmitted ? "제출된 응답이 있는 배정은 유지하고, 나머지를 새로 무작위 배정합니다. 작성 중인 응답은 사라질 수 있습니다." : "모든 배정을 새로 만듭니다."} /> : null}
      </div>
      <div className="notice notice-info" style={{ marginBottom: 16 }}>자기 자신은 배정되지 않으며, 받는 평가 수가 비슷하도록 맞춥니다. 결석·제외·전출로 바꾼 학생은 자동으로 빠지고 빈자리가 다시 채워집니다. 전입생은 명단에 추가한 뒤 ‘빈자리 채우기’를 누르세요.</div>
      {rows.length ? (
        <div className="table-wrap" style={{ marginBottom: 16 }}>
          <table>
            <thead><tr><th className="num">번호</th><th>평가하는 학생</th><th>평가 대상 (제출 여부)</th><th className="num">받는 평가</th></tr></thead>
            <tbody>
              {students.map((s) => {
                const mine = rows.filter((r) => r.evaluator_id === s.id).sort((a, b) => byId.get(a.target_id)!.number - byId.get(b.target_id)!.number);
                return (
                  <tr key={s.id}>
                    <td className="num">{s.number}</td>
                    <td>{s.name} {s.status !== "active" ? <span className="tag">제외</span> : null}</td>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        {mine.map((r) => (
                          <span key={r.id} className={`tag ${r.response === "submitted" ? "tag-ok" : ""}`}>
                            {byId.get(r.target_id)?.number}. {byId.get(r.target_id)?.name}{r.source === "teacher" ? " (수동)" : r.source === "extra" ? " (학생 추가)" : ""}
                            {" "}<ActionButton url={`/api/periods/${p.id}/assignments`} body={{ action: "remove", assignmentId: r.id }} label="×" className="btn-quiet" confirm={r.response === "submitted" ? "이미 제출된 평가입니다. 배정을 빼면 이 응답은 결과와 내보내기에서 제외됩니다. 계속할까요?" : `이 배정을 뺄까요?`} />
                          </span>
                        ))}
                        {mine.length === 0 ? <span className="muted">없음</span> : null}
                      </div>
                    </td>
                    <td className="num">{incoming.get(s.id) ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <div className="empty" style={{ marginBottom: 16 }}>아직 배정이 없습니다. ‘자동 배정’을 눌러 시작하세요.</div>}
      <AddAssignment periodId={p.id} students={active.map((s) => ({ id: s.id, label: `${s.number}. ${s.name}` }))} />
    </main>
  );
}
