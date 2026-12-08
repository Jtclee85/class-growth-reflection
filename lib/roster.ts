import type pg from "pg";
import { q } from "./db";
import { hashAccessCode, newAccessCode } from "./security";

export type IssuedCode = { studentId: string; number: number; name: string; code: string };

/** 접속 코드를 새로 만들어 해시만 저장하고, 원래 코드는 이번 응답에서만 돌려준다. */
export async function issueCodes(c: pg.PoolClient, classId: string, teacherId: string, studentIds: string[]): Promise<IssuedCode[]> {
  const students = await q<{ id: string; number: number; name: string }>(
    `SELECT id, number, name FROM students WHERE class_id = $1 AND id = ANY($2::uuid[]) ORDER BY number`,
    [classId, studentIds],
    c,
  );
  const out: IssuedCode[] = [];
  for (const s of students) {
    const code = newAccessCode();
    await q(
      `INSERT INTO student_credentials (student_id, code_hash, issued_by) VALUES ($1, $2, $3)
       ON CONFLICT (student_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, issued_at = now(),
         issued_by = EXCLUDED.issued_by, failed_attempts = 0, locked_until = NULL`,
      [s.id, await hashAccessCode(code), teacherId],
      c,
    );
    // 코드를 재발급하면 기존 로그인 세션도 끊는다
    await q(`DELETE FROM sessions WHERE student_id = $1`, [s.id], c);
    out.push({ studentId: s.id, number: s.number, name: s.name, code });
  }
  return out;
}

/** "번호,이름" 또는 "번호 이름" 또는 "이름" 줄 목록을 해석한다. CSV 첫 줄 머리글은 건너뛴다. */
export function parseRoster(text: string, startNumber = 1): { number: number; name: string }[] {
  const rows: { number: number; name: string }[] = [];
  let next = startNumber;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/^﻿/, "").trim();
    if (!line) continue;
    const parts = line.split(/[,\t;]|\s+/).map((p) => p.trim().replace(/^"|"$/g, "")).filter(Boolean);
    if (!parts.length) continue;
    if (/^(번호|no|number)$/i.test(parts[0]) || /^(이름|name)$/i.test(parts[0])) continue;
    let number: number;
    let name: string;
    if (/^\d{1,2}$/.test(parts[0]) && parts.length >= 2) {
      number = Number(parts[0]);
      name = parts.slice(1).join("");
    } else {
      number = next;
      name = parts.join("");
    }
    next = number + 1;
    rows.push({ number, name: name.slice(0, 30) });
  }
  return rows;
}
