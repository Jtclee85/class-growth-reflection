import { q } from "@/lib/db";
import { loadPeriod } from "@/lib/teacher-view";
import { ClassHeader, PeriodTabs, TeacherTop } from "@/components/TeacherChrome";
import type { PeerAnswers } from "@/lib/survey";
import { ReviewCard } from "./ReviewCard";

export const metadata = { title: "서술 검토" };

export default async function ReviewsPage({ params, searchParams }: { params: Promise<{ classId: string; periodId: string }>; searchParams: Promise<{ show?: string }> }) {
  const { classId, periodId } = await params;
  const show = (await searchParams).show === "all" ? "all" : "pending";
  const { t, cls, p } = await loadPeriod(classId, periodId);
  const rows = await q<{
    id: string; revision: number; answers: PeerAnswers; submitted_at: string; target_number: number; target_name: string;
    evaluator_number: number; evaluator_name: string; decision: string | null; public_answers: PeerAnswers | null; reviewed_revision: number | null; note: string | null;
  }>(
    `SELECT r.id, r.revision, r.answers, r.submitted_at, tg.number AS target_number, tg.name AS target_name,
            ev.number AS evaluator_number, ev.name AS evaluator_name, v.decision, v.public_answers, v.reviewed_revision, v.note
     FROM peer_responses r JOIN peer_assignments a ON a.id = r.assignment_id
     JOIN students tg ON tg.id = a.target_id JOIN students ev ON ev.id = a.evaluator_id
     LEFT JOIN peer_reviews v ON v.response_id = r.id
     WHERE a.period_id = $1 AND a.active AND r.status = 'submitted'
     ORDER BY tg.number, r.submitted_at`,
    [p.id],
  );
  const names = (await q<{ name: string }>(`SELECT name FROM students WHERE class_id = $1`, [cls.id])).map((r) => r.name);
  const pending = rows.filter((r) => r.decision === null || r.reviewed_revision !== r.revision);
  const list = show === "all" ? rows : pending;
  const base = `/teacher/classes/${cls.id}/periods/${p.id}/reviews`;
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <ClassHeader cls={cls} current="overview" />
      <PeriodTabs classId={cls.id} period={p} current="reviews" />
      <div className="row-between" style={{ marginBottom: 12 }}>
        <p className="muted-2" style={{ margin: 0 }}>검토 대기 <strong>{pending.length}</strong>건 · 전체 제출 {rows.length}건</p>
        <div className="row" style={{ gap: 4 }}>
          <a className={`btn btn-sm ${show === "pending" ? "btn-primary" : ""}`} href={base}>검토 대기</a>
          <a className={`btn btn-sm ${show === "all" ? "btn-primary" : ""}`} href={`${base}?show=all`}>전체</a>
        </div>
      </div>
      <div className="notice notice-info" style={{ marginBottom: 16 }}>
        원문은 그대로 보관되고, 학생에게는 ‘학생 공개 문구’만 보입니다. 성격 단정·놀림·평가자를 짐작할 수 있는 표현(“같은 모둠인 내가”, 특정 사건 등)은 고치거나 빼 주세요. 검토하지 않은 응답은 학생에게 보이지 않습니다.
      </div>
      {list.length ? (
        <div className="stack">
          {list.map((r) => (
            <ReviewCard key={r.id} periodId={p.id} config={p.config} response={r} names={names} />
          ))}
        </div>
      ) : <div className="empty">{show === "pending" ? "검토할 서술이 없습니다." : "제출된 동료평가가 없습니다."}</div>}
    </main>
  );
}
