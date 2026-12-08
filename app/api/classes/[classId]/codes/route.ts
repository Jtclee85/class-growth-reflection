import { z } from "zod";
import { q, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { requireClass } from "@/lib/authz";
import { issueCodes } from "@/lib/roster";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ classId: string }> };

/** 접속 코드 재발급. 저장된 것은 해시뿐이라 기존 코드는 다시 볼 수 없고, 새 코드를 이 응답에서만 보여 준다. */
export const POST = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const cls = await requireClass(t, (await ctx.params).classId);
  const input = z.object({ studentIds: z.array(z.string().uuid()).max(60).optional(), all: z.boolean().optional() }).parse(await body(req));
  const ids = input.all
    ? (await q<{ id: string }>(`SELECT id FROM students WHERE class_id = $1 AND status IN ('active','absent')`, [cls.id])).map((r) => r.id)
    : input.studentIds ?? [];
  if (!ids.length) throw new HttpError(400, "재발급할 학생을 골라 주세요.");
  const issued = await tx(async (c) => {
    const out = await issueCodes(c, cls.id, t.id, ids);
    await audit(t, "codes.reissue", cls.id, { count: out.length }, c);
    return out;
  });
  return ok({ issued });
});
