import type pg from "pg";
import { q } from "./db";

export type Actor =
  | { kind: "teacher"; id: string; label: string }
  | { kind: "student"; id: string }
  | { kind: "system" };

/** 감사 기록. detail 에는 범위·개수 같은 메타데이터만 넣고 응답 원문은 넣지 않는다. */
export async function audit(
  actor: Actor,
  action: string,
  classId: string | null,
  detail: Record<string, unknown> = {},
  db?: pg.PoolClient,
) {
  await q(
    `INSERT INTO audit_logs (actor_kind, actor_id, actor_email, class_id, action, detail)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      actor.kind,
      actor.kind === "system" ? null : actor.id,
      actor.kind === "teacher" ? actor.label : null,
      classId,
      action,
      JSON.stringify(detail),
    ],
    db,
  );
}
