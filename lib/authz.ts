import type pg from "pg";
import { q1 } from "./db";
import { HttpError } from "./http";
import type { TeacherSession } from "./session";
import { DEFAULT_CONFIG, FIXED_PERIOD, type SurveyConfig } from "./survey";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertUuid(v: unknown, label = "ID"): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new HttpError(404, `${label}를 찾을 수 없습니다.`);
  return v;
}

export type ClassRow = {
  id: string;
  school_year: number;
  name: string;
  class_code: string;
  retention_until: string | null;
  purpose_notice: string;
  archived_at: string | null;
  registration_open: boolean;
  role: "owner" | "editor";
};

/**
 * 교사가 학급에 권한이 있는지 매 요청 확인한다.
 * 권한이 없으면 존재 여부를 드러내지 않도록 404 를 돌려준다.
 */
export async function requireClass(t: TeacherSession, classId: unknown, db?: pg.PoolClient): Promise<ClassRow> {
  const id = assertUuid(classId, "학급");
  const row = await q1<ClassRow>(
    `SELECT c.id, c.school_year, c.name, c.class_code, c.retention_until::text, c.purpose_notice,
            c.archived_at, c.registration_open, ct.role
     FROM classes c JOIN class_teachers ct ON ct.class_id = c.id AND ct.teacher_id = $2
     WHERE c.id = $1`,
    [id, t.id],
    db,
  );
  if (!row) throw new HttpError(404, "학급을 찾을 수 없습니다.");
  return row;
}

export type PeriodRow = {
  id: string;
  class_id: string;
  title: string;
  starts_on: string;
  ends_on: string;
  status: "draft" | "open" | "closed";
  config: SurveyConfig;
  peer_mode: "assigned" | "whole_class";
  peers_per_student: number;
  allow_edit_after_submit: boolean;
  min_peer_responses: number;
  results_released: boolean;
  released_at: string | null;
};

const PERIOD_COLS = `p.id, p.class_id, p.title, p.starts_on, p.ends_on, p.status, p.config, p.peer_mode,
  p.peers_per_student, p.allow_edit_after_submit, p.min_peer_responses, p.results_released, p.released_at`;

export async function requirePeriodForTeacher(t: TeacherSession, periodId: unknown, db?: pg.PoolClient) {
  const id = assertUuid(periodId, "평가 기간");
  const p = await q1<PeriodRow>(
    `SELECT ${PERIOD_COLS} FROM evaluation_periods p
     JOIN class_teachers ct ON ct.class_id = p.class_id AND ct.teacher_id = $2
     WHERE p.id = $1`,
    [id, t.id],
    db,
  );
  if (!p) throw new HttpError(404, "평가 기간을 찾을 수 없습니다.");
  return fixed(p);
}

/** 학생이 볼 수 있는 현재 평가 기간: 자기 학급에서 열려 있거나 결과가 공개된 가장 최근 기간 */
export async function currentPeriodForStudent(classId: string): Promise<PeriodRow | null> {
  const p = await q1<PeriodRow>(
    `SELECT ${PERIOD_COLS} FROM evaluation_periods p
     WHERE p.class_id = $1 AND (p.status IN ('open', 'closed'))
     ORDER BY (p.status = 'open') DESC, p.starts_on DESC, p.created_at DESC LIMIT 1`,
    [classId],
  );
  return p && fixed(p);
}

/** 설문은 고정: 문항·선택 개수·동료평가 방식은 코드의 값을 쓴다. */
function fixed(p: PeriodRow): PeriodRow {
  return { ...p, config: DEFAULT_CONFIG, ...FIXED_PERIOD };
}

export async function requireStudentInClass(classId: string, studentId: unknown, db?: pg.PoolClient) {
  const id = assertUuid(studentId, "학생");
  const s = await q1<{ id: string; name: string; number: number; status: string }>(
    `SELECT id, name, number, status FROM students WHERE id = $1 AND class_id = $2`,
    [id, classId],
    db,
  );
  if (!s) throw new HttpError(404, "학생을 찾을 수 없습니다.");
  return s;
}

/** 오늘(한국 시간) 기준으로 학생이 응답을 저장할 수 있는지 */
export function periodAcceptsAnswers(p: PeriodRow, now = new Date()): boolean {
  if (p.status !== "open") return false;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
  return today >= p.starts_on && today <= p.ends_on;
}
