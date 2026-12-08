import { notFound, redirect } from "next/navigation";
import { q1 } from "@/lib/db";
import { periodAcceptsAnswers } from "@/lib/authz";
import { loadStudentView } from "@/lib/student-view";
import { emptyPeer, type PeerAnswers } from "@/lib/survey";
import { StudentTop } from "../../StudentTop";
import { PeerForm } from "./PeerForm";

export const metadata = { title: "친구 평가" };
const UUID = /^[0-9a-f-]{36}$/i;

export default async function PeerPage({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { s, period } = await loadStudentView();
  if (!period) redirect("/student/home");
  const { assignmentId } = await params;
  if (!UUID.test(assignmentId) || s.status !== "active") notFound();
  // 본인에게 배정된 것만 조회 (다른 학생의 배정 ID 는 404)
  const a = await q1<{ id: string; target_name: string }>(
    `SELECT a.id, t.name AS target_name FROM peer_assignments a JOIN students t ON t.id = a.target_id
     WHERE a.id = $1 AND a.evaluator_id = $2 AND a.period_id = $3 AND a.active AND t.status = 'active'`,
    [assignmentId, s.id, period.id],
  );
  if (!a) notFound();
  const r = await q1<{ answers: PeerAnswers; status: string; revision: number }>(`SELECT answers, status, revision FROM peer_responses WHERE assignment_id = $1`, [a.id]);
  const editable = periodAcceptsAnswers(period) && (r?.status !== "submitted" || period.allow_edit_after_submit);
  return (
    <main className="shell">
      <StudentTop name={s.name} />
      <PeerForm assignmentId={a.id} targetName={a.target_name} config={period.config} initial={r?.answers ?? emptyPeer()} revision={r?.revision ?? 0} submitted={r?.status === "submitted"} editable={editable} />
    </main>
  );
}
