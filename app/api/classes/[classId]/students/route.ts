import { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requireClass } from "@/lib/authz";
import { parseRoster } from "@/lib/roster";
import { resyncOpenPeriods } from "@/lib/assign";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ classId: string }> };

/** (선택) 교사가 미리 명단 추가: 직접 입력 또는 CSV. 학생이 같은 이름으로 들어오면 이 줄에 연결된다. */
export const POST = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const cls = await requireClass(t, (await ctx.params).classId);
  const { roster } = z.object({ roster: z.string().max(20000) }).parse(await body(req));
  const max = await q1<{ n: number }>(`SELECT COALESCE(max(number), 0)::int AS n FROM students WHERE class_id = $1`, [cls.id]);
  const rows = parseRoster(roster, (max?.n ?? 0) + 1);
  if (!rows.length) throw new HttpError(400, "학생 이름을 한 줄에 한 명씩 입력해 주세요.");
  if (rows.length > 60) throw new HttpError(400, "한 학급에는 60명까지 등록할 수 있습니다.");
  const nums = rows.map((r) => r.number);
  if (new Set(nums).size !== nums.length) throw new HttpError(400, "번호가 중복됩니다.");
  const added = await tx(async (c) => {
    const ids: string[] = [];
    for (const r of rows) {
      const row = await q1<{ id: string }>(
        `INSERT INTO students (class_id, number, name) VALUES ($1, $2, $3) ON CONFLICT (class_id, number) DO NOTHING RETURNING id`,
        [cls.id, r.number, r.name],
        c,
      );
      if (!row) throw new HttpError(409, `${r.number}번은 이미 등록되어 있습니다.`);
      ids.push(row.id);
    }
    await resyncOpenPeriods(c, cls.id);
    await audit(t, "roster.add", cls.id, { count: ids.length }, c);
    return ids.length;
  });
  return ok({ added }, 201);
});

export const GET = route(async (_req, ctx: Ctx) => {
  const t = await requireTeacher();
  const cls = await requireClass(t, (await ctx.params).classId);
  const students = await q(`SELECT id, number, name, status FROM students WHERE class_id = $1 ORDER BY number`, [cls.id]);
  return ok({ students });
});
