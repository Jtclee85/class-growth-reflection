import { redirect } from "next/navigation";
import { q } from "./db";
import { getStudent } from "./session";
import { currentPeriodForStudent } from "./authz";

/** 학생 페이지 공통: 로그인 확인 후 본인 정보·현재 기간만 불러온다. */
export async function loadStudentView() {
  const s = await getStudent();
  if (!s) redirect("/student");
  const period = await currentPeriodForStudent(s.classId);
  return { s, period };
}

export async function myAssignments(studentId: string, periodId: string) {
  return q<{ id: string; target_name: string; status: string | null; extra: boolean }>(
    `SELECT a.id, t.name AS target_name, r.status, a.source = 'extra' AS extra
     FROM peer_assignments a JOIN students t ON t.id = a.target_id
     LEFT JOIN peer_responses r ON r.assignment_id = a.id
     WHERE a.period_id = $1 AND a.evaluator_id = $2 AND a.active AND t.status = 'active'
     ORDER BY a.source = 'extra', a.created_at, t.number`,
    [periodId, studentId],
  );
}
