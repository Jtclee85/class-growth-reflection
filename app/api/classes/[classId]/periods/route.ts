import { z } from "zod";
import { q1 } from "@/lib/db";
import { body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requireClass } from "@/lib/authz";
import { DEFAULT_CONFIG } from "@/lib/survey";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ classId: string }> };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const POST = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const cls = await requireClass(t, (await ctx.params).classId);
  const input = z
    .object({ title: z.string().trim().min(1).max(60), startsOn: date, endsOn: date })
    .refine((v) => v.endsOn >= v.startsOn, { message: "끝나는 날이 시작일보다 빠릅니다.", path: ["endsOn"] })
    .parse(await body(req));
  const row = await q1<{ id: string }>(
    `INSERT INTO evaluation_periods (class_id, title, starts_on, ends_on, config) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [cls.id, input.title, input.startsOn, input.endsOn, JSON.stringify(DEFAULT_CONFIG)],
  );
  await audit(t, "period.create", cls.id, { period_id: row!.id });
  return ok({ id: row!.id }, 201);
});
