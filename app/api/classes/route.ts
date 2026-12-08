import { z } from "zod";
import { tx } from "@/lib/db";
import { body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { createClass } from "@/lib/classes";

const schema = z.object({
  schoolYear: z.number().int().min(2020).max(2100),
  name: z.string().trim().min(1).max(40),
  retentionUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export const POST = route(async (req) => {
  const t = await requireTeacher();
  const input = schema.parse(await body(req));
  const created = await tx((c) => createClass(t, input, c));
  return ok({ id: created.id, classCode: created.class_code }, 201);
});
