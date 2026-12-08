import { z } from "zod";
import { q1, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { newClassCode } from "@/lib/security";
import { audit } from "@/lib/audit";

const schema = z.object({
  schoolYear: z.number().int().min(2020).max(2100),
  name: z.string().trim().min(1).max(40),
  retentionUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export const POST = route(async (req) => {
  const t = await requireTeacher();
  const input = schema.parse(await body(req));
  const created = await tx(async (c) => {
    for (let i = 0; i < 5; i++) {
      const code = newClassCode();
      const row = await q1<{ id: string }>(
        `INSERT INTO classes (school_year, name, class_code, retention_until, created_by)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (class_code) DO NOTHING RETURNING id`,
        [input.schoolYear, input.name, code, input.retentionUntil ?? `${input.schoolYear + 1}-02-28`, t.id],
        c,
      );
      if (row) {
        await q1(`INSERT INTO class_teachers (class_id, teacher_id, role) VALUES ($1, $2, 'owner')`, [row.id, t.id], c);
        await audit(t, "class.create", row.id, {}, c);
        return row;
      }
    }
    throw new HttpError(500, "학급 코드를 만들지 못했습니다.");
  });
  return ok({ id: created.id }, 201);
});
