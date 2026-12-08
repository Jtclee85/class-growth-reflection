import { q } from "./db";

export type StudentProgress = {
  id: string;
  number: number;
  name: string;
  status: string;
  self_status: "none" | "draft" | "submitted";
  assigned: number;
  peer_done: number;
  received: number;
  received_pending_review: number;
  received_reviewed: number;
  observations: number;
  report_status: string | null;
};

export async function classProgress(classId: string, periodId: string): Promise<StudentProgress[]> {
  return q<StudentProgress>(
    `SELECT s.id, s.number, s.name, s.status,
       COALESCE(se.status, 'none') AS self_status,
       (SELECT count(*)::int FROM peer_assignments a WHERE a.period_id = $2 AND a.evaluator_id = s.id AND a.active) AS assigned,
       (SELECT count(*)::int FROM peer_assignments a JOIN peer_responses r ON r.assignment_id = a.id
          WHERE a.period_id = $2 AND a.evaluator_id = s.id AND a.active AND r.status = 'submitted') AS peer_done,
       (SELECT count(*)::int FROM peer_assignments a JOIN peer_responses r ON r.assignment_id = a.id
          WHERE a.period_id = $2 AND a.target_id = s.id AND a.active AND r.status = 'submitted') AS received,
       (SELECT count(*)::int FROM peer_assignments a JOIN peer_responses r ON r.assignment_id = a.id
          LEFT JOIN peer_reviews v ON v.response_id = r.id
          WHERE a.period_id = $2 AND a.target_id = s.id AND a.active AND r.status = 'submitted'
            AND (v.response_id IS NULL OR v.reviewed_revision <> r.revision)) AS received_pending_review,
       (SELECT count(*)::int FROM peer_assignments a JOIN peer_responses r ON r.assignment_id = a.id
          JOIN peer_reviews v ON v.response_id = r.id AND v.reviewed_revision = r.revision
          WHERE a.period_id = $2 AND a.target_id = s.id AND a.active AND r.status = 'submitted' AND v.decision <> 'excluded') AS received_reviewed,
       (SELECT count(*)::int FROM observations o WHERE o.student_id = s.id) AS observations,
       tr.status AS report_status
     FROM students s
     LEFT JOIN self_evaluations se ON se.student_id = s.id AND se.period_id = $2
     LEFT JOIN teacher_reports tr ON tr.student_id = s.id AND tr.period_id = $2
     WHERE s.class_id = $1
     ORDER BY s.number`,
    [classId, periodId],
  );
}
