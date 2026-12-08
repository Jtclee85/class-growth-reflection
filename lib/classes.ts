import type { PoolClient } from "pg";
import { q1 } from "./db";
import { newClassCode } from "./security";
import { HttpError } from "./http";
import { audit } from "./audit";
import type { TeacherSession } from "./session";

export async function createClass(t: Pick<TeacherSession, "kind" | "id" | "label">, input: { schoolYear: number; name: string; retentionUntil?: string | null }, c: PoolClient) {
  for (let i = 0; i < 5; i++) {
    const row = await q1<{ id: string; class_code: string }>(
      `INSERT INTO classes (school_year, name, class_code, retention_until, created_by)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (class_code) DO NOTHING RETURNING id, class_code`,
      [input.schoolYear, input.name, newClassCode(), input.retentionUntil ?? `${input.schoolYear + 1}-02-28`, t.id],
      c,
    );
    if (row) {
      await q1(`INSERT INTO class_teachers (class_id, teacher_id, role) VALUES ($1, $2, 'owner')`, [row.id, t.id], c);
      await audit(t, "class.create", row.id, {}, c);
      return row;
    }
  }
  throw new HttpError(500, "학급 코드를 만들지 못했습니다.");
}
