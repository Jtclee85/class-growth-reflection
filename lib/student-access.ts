import { q1 } from "./db";
import { HttpError } from "./http";
import { assertUuid, currentPeriodForStudent, periodAcceptsAnswers, type PeriodRow } from "./authz";
import type { StudentSession } from "./session";

export async function studentPeriod(s: StudentSession): Promise<PeriodRow> {
  const p = await currentPeriodForStudent(s.classId);
  if (!p) throw new HttpError(404, "진행 중인 평가가 없어요.");
  return p;
}

export function assertWritable(p: PeriodRow) {
  if (!periodAcceptsAnswers(p)) throw new HttpError(409, "지금은 응답을 저장할 수 없는 기간이에요.", "closed");
}

/** 학생 본인에게 배정된 활성 배정만 허용. 다른 학생의 배정 ID 는 404. */
export async function requireOwnAssignment(s: StudentSession, p: PeriodRow, assignmentId: unknown) {
  const id = assertUuid(assignmentId, "배정");
  if (s.status !== "active") throw new HttpError(404, "배정을 찾을 수 없어요.");
  const a = await q1<{ id: string; target_id: string; target_name: string; target_number: number }>(
    `SELECT a.id, a.target_id, t.name AS target_name, t.number AS target_number
     FROM peer_assignments a JOIN students t ON t.id = a.target_id
     WHERE a.id = $1 AND a.evaluator_id = $2 AND a.period_id = $3 AND a.active AND t.status = 'active'`,
    [id, s.id, p.id],
  );
  if (!a) throw new HttpError(404, "배정을 찾을 수 없어요.");
  return a;
}

/** 학생 화면이 바뀌어야 하는 상태(기간·응답 가능 여부·결과 공개)를 짧은 문자열로. 학생 자료는 담지 않는다. */
export function periodStateKey(p: PeriodRow | null): string {
  if (!p) return "none";
  return `${p.id}:${periodAcceptsAnswers(p) ? "write" : p.status}:${p.results_released ? "released" : "hidden"}`;
}
