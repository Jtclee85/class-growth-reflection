import type pg from "pg";
import { randomInt } from "node:crypto";
import { q } from "./db";

export type Pair = { evaluator: string; target: string };

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export type ExistingPair = Pair & { movable?: boolean };

/**
 * 균형 배정. 이미 있는 배정은 유지하고, 각 평가자가 perStudent 명을 평가하도록 채운다.
 * - 자기 자신은 배정하지 않는다.
 * - 받는 평가 수가 가장 적은 학생부터 고른다(동점은 무작위).
 * - 그래도 받는 수 차이가 2 이상이면, 아직 시작하지 않은(movable) 배정을 적게 받은 학생 쪽으로 옮긴다(전입생 처리).
 * 처음부터 배정할 때는 무작위 순환 배정을 사용해 모든 학생이 정확히 같은 수의 평가를 받는다.
 */
export function planAssignments(students: string[], perStudent: number, existing: ExistingPair[] = []): { add: Pair[]; remove: Pair[] } {
  const n = students.length;
  const k = Math.min(perStudent, n - 1);
  if (n < 2 || k < 1) return { add: [], remove: [] };
  const ids = new Set(students);
  const live = existing.filter((p) => ids.has(p.evaluator) && ids.has(p.target) && p.evaluator !== p.target);

  if (live.length === 0) {
    const order = shuffle(students);
    const add: Pair[] = [];
    for (let i = 0; i < n; i++) for (let d = 1; d <= k; d++) add.push({ evaluator: order[i], target: order[(i + d) % n] });
    return { add, remove: [] };
  }

  const outgoing = new Map(students.map((s) => [s, new Set<string>()]));
  const incoming = new Map(students.map((s) => [s, 0]));
  for (const p of live) {
    outgoing.get(p.evaluator)!.add(p.target);
    incoming.set(p.target, incoming.get(p.target)! + 1);
  }
  const add: Pair[] = [];
  const evaluators = shuffle(students).sort((a, b) => outgoing.get(a)!.size - outgoing.get(b)!.size);
  for (const ev of evaluators) {
    const mine = outgoing.get(ev)!;
    while (mine.size < k) {
      const candidates = shuffle(students.filter((s) => s !== ev && !mine.has(s)));
      if (!candidates.length) break;
      candidates.sort((a, b) => incoming.get(a)! - incoming.get(b)!);
      const target = candidates[0];
      mine.add(target);
      incoming.set(target, incoming.get(target)! + 1);
      add.push({ evaluator: ev, target });
    }
  }

  // 재균형: 움직일 수 있는 배정(새로 추가한 것 + movable 기존 배정)을 옮긴다.
  const remove: Pair[] = [];
  const movable = (): (Pair & { fromExisting: boolean })[] => [
    ...add.map((p) => ({ ...p, fromExisting: false })),
    ...live.filter((p) => p.movable && !remove.some((r) => r.evaluator === p.evaluator && r.target === p.target)).map((p) => ({ ...p, fromExisting: true })),
  ];
  const move = (cand: Pair & { fromExisting: boolean }, to: string) => {
    if (cand.fromExisting) {
      remove.push({ evaluator: cand.evaluator, target: cand.target });
      add.push({ evaluator: cand.evaluator, target: to });
    } else {
      const i = add.findIndex((p) => p.evaluator === cand.evaluator && p.target === cand.target);
      add[i] = { evaluator: cand.evaluator, target: to };
    }
    outgoing.get(cand.evaluator)!.delete(cand.target);
    outgoing.get(cand.evaluator)!.add(to);
    incoming.set(cand.target, incoming.get(cand.target)! - 1);
    incoming.set(to, incoming.get(to)! + 1);
  };
  const canMove = (p: Pair, to: string) => p.evaluator !== to && !outgoing.get(p.evaluator)!.has(to);
  for (let guard = 0; guard < n * k * 4; guard++) {
    const min = Math.min(...students.map((s) => incoming.get(s)!));
    const max = Math.max(...students.map((s) => incoming.get(s)!));
    if (max - min <= 1) break;
    const lows = students.filter((s) => incoming.get(s) === min);
    const highs = students.filter((s) => incoming.get(s) === max);
    const pool = shuffle(movable());
    let done = false;
    for (const low of lows) {
      const cand = pool.find((p) => highs.includes(p.target) && canMove(p, low));
      if (cand) { move(cand, low); done = true; break; }
    }
    if (done) continue;
    // 직접 옮길 수 없으면 한 단계 거쳐 옮긴다: high → mid (mid 는 max-1), 다음 반복에서 mid → low
    const mids = shuffle(students.filter((s) => incoming.get(s) === max - 1));
    const lateral = pool.find((p) => highs.includes(p.target) && mids.some((m) => canMove(p, m)));
    if (!lateral) break;
    move(lateral, mids.find((m) => canMove(lateral, m))!);
  }
  return { add, remove };
}

/**
 * DB 배정 동기화. 참여 대상(active)이 아닌 학생과 관련된 미제출 배정은 비활성화하고, 빈자리를 채운다.
 * 제출된 응답이 있는 배정은 보존한다.
 */
export async function syncAssignments(c: pg.PoolClient, periodId: string, classId: string, perStudent: number, mode: "assigned" | "whole_class", reset = false) {
  const students = (await q<{ id: string }>(`SELECT id FROM students WHERE class_id = $1 AND status = 'active' ORDER BY number`, [classId], c)).map((r) => r.id);
  const activeSet = new Set(students);

  if (reset) {
    await q(
      `UPDATE peer_assignments a SET active = false
       WHERE a.period_id = $1 AND a.active AND NOT EXISTS (
         SELECT 1 FROM peer_responses r WHERE r.assignment_id = a.id AND r.status = 'submitted')`,
      [periodId],
      c,
    );
  }

  const rows = await q<{ id: string; evaluator_id: string; target_id: string; active: boolean; has_submit: boolean; has_response: boolean; source: string }>(
    `SELECT a.id, a.evaluator_id, a.target_id, a.active, a.source,
            EXISTS (SELECT 1 FROM peer_responses r WHERE r.assignment_id = a.id AND r.status = 'submitted') AS has_submit,
            EXISTS (SELECT 1 FROM peer_responses r WHERE r.assignment_id = a.id) AS has_response
     FROM peer_assignments a WHERE a.period_id = $1`,
    [periodId],
    c,
  );
  // 참여하지 않는 학생과 관련된 미제출 배정 비활성화
  const deactivate = rows.filter((r) => r.active && !r.has_submit && (!activeSet.has(r.evaluator_id) || !activeSet.has(r.target_id)));
  if (deactivate.length) {
    await q(`UPDATE peer_assignments SET active = false WHERE id = ANY($1::uuid[])`, [deactivate.map((r) => r.id)], c);
  }
  const deactivatedIds = new Set(deactivate.map((r) => r.id));
  const existing = rows
    // 학생이 스스로 더 받은 추가 배정은 기본 배정 수 계산·재배정에서 뺀다
    .filter((r) => r.active && !deactivatedIds.has(r.id) && r.source !== "extra")
    // 학생이 아직 시작하지 않은 자동 배정만 옮길 수 있다
    .map((r) => ({ evaluator: r.evaluator_id, target: r.target_id, movable: !r.has_response && r.source === "auto" }));

  const k = mode === "whole_class" ? students.length - 1 : perStudent;
  const plan = planAssignments(students, k, existing);
  for (const p of plan.remove) {
    await q(`UPDATE peer_assignments SET active = false WHERE period_id = $1 AND evaluator_id = $2 AND target_id = $3`, [periodId, p.evaluator, p.target], c);
  }
  for (const p of plan.add) {
    await q(
      `INSERT INTO peer_assignments (period_id, class_id, evaluator_id, target_id, source, active)
       VALUES ($1, $2, $3, $4, 'auto', true)
       ON CONFLICT (period_id, evaluator_id, target_id) DO UPDATE SET active = true, source = 'auto'`,
      [periodId, classId, p.evaluator, p.target],
      c,
    );
  }
  return { added: plan.add.length, moved: plan.remove.length, deactivated: deactivate.length, participants: students.length };
}

/** 학생 구성이 바뀌었을 때, 배정이 이미 있는 열린 평가 기간의 동료평가 배정을 다시 맞춘다. */
export async function resyncOpenPeriods(c: pg.PoolClient, classId: string) {
  const periods = await q<{ id: string; peers_per_student: number; peer_mode: "assigned" | "whole_class" }>(
    `SELECT id, peers_per_student, peer_mode FROM evaluation_periods WHERE class_id = $1 AND status <> 'closed'`,
    [classId],
    c,
  );
  const synced = [];
  for (const p of periods) {
    const has = await q(`SELECT 1 FROM peer_assignments WHERE period_id = $1 LIMIT 1`, [p.id], c);
    if (has.length) synced.push(await syncAssignments(c, p.id, classId, p.peers_per_student, p.peer_mode));
  }
  return synced;
}

/**
 * 학생이 원할 때 친구 1명을 무작위로 더 배정한다.
 * 아직 평가하지 않은 친구 중, 받은 평가가 가장 적은 친구들 가운데에서 고른다(응답이 한쪽으로 몰리지 않게).
 * 남은 친구가 없으면 null.
 */
export async function addExtraAssignment(c: pg.PoolClient, periodId: string, classId: string, evaluatorId: string) {
  const candidates = await q<{ id: string; incoming: number }>(
    `SELECT s.id, (SELECT count(*)::int FROM peer_assignments a WHERE a.period_id = $1 AND a.target_id = s.id AND a.active) AS incoming
     FROM students s
     WHERE s.class_id = $2 AND s.status = 'active' AND s.id <> $3
       AND NOT EXISTS (SELECT 1 FROM peer_assignments a WHERE a.period_id = $1 AND a.evaluator_id = $3 AND a.target_id = s.id AND a.active)`,
    [periodId, classId, evaluatorId],
    c,
  );
  if (!candidates.length) return null;
  const min = Math.min(...candidates.map((x) => x.incoming));
  const pool = candidates.filter((x) => x.incoming === min);
  const target = pool[randomInt(pool.length)];
  return (await q<{ id: string }>(
    `INSERT INTO peer_assignments (period_id, class_id, evaluator_id, target_id, source, active)
     VALUES ($1, $2, $3, $4, 'extra', true)
     ON CONFLICT (period_id, evaluator_id, target_id) DO UPDATE SET active = true, source = 'extra'
     RETURNING id`,
    [periodId, classId, evaluatorId, target.id],
    c,
  ))[0];
}
