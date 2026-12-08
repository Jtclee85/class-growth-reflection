import { z } from "zod";
import { q, q1 } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { assertUuid, requirePeriodForTeacher } from "@/lib/authz";
import { audit } from "@/lib/audit";

type Ctx = { params: Promise<{ periodId: string; responseId: string }> };

const schema = z.object({
  decision: z.enum(["approved", "edited", "excluded"]),
  publicTexts: z.record(z.string(), z.string().max(1000)).optional(),
  note: z.string().max(300).optional(),
  revision: z.number().int(),
});

/**
 * 동료평가 검토. 원문은 그대로 두고 학생 공개 문구를 따로 저장한다.
 * - approved: 원문 그대로 공개, edited: 교사가 고친 문구 공개, excluded: 공개하지 않음
 */
export const PUT = route(async (req, ctx: Ctx) => {
  const t = await requireTeacher();
  const { periodId, responseId } = await ctx.params;
  const p = await requirePeriodForTeacher(t, periodId);
  const id = assertUuid(responseId, "응답");
  const r = await q1<{ answers: { strengths: string[]; texts: Record<string, string> }; revision: number }>(
    `SELECT r.answers, r.revision FROM peer_responses r JOIN peer_assignments a ON a.id = r.assignment_id
     WHERE r.id = $1 AND a.period_id = $2 AND r.status = 'submitted'`,
    [id, p.id],
  );
  if (!r) throw new HttpError(404, "응답을 찾을 수 없습니다.");
  const input = schema.parse(await body(req));
  if (input.revision !== r.revision) throw new HttpError(409, "학생이 응답을 고쳤습니다. 새로고침 후 다시 검토해 주세요.");
  const keys = p.config.peer.texts.map((x) => x.key);
  let publicTexts: Record<string, string> = {};
  if (input.decision === "approved") publicTexts = Object.fromEntries(keys.map((k) => [k, r.answers.texts[k] ?? ""]));
  if (input.decision === "edited") {
    publicTexts = Object.fromEntries(keys.map((k) => [k, (input.publicTexts?.[k] ?? "").trim()]));
  }
  const publicAnswers = input.decision === "excluded" ? { strengths: [], texts: {} } : { strengths: r.answers.strengths, texts: publicTexts };
  await q(
    `INSERT INTO peer_reviews (response_id, decision, public_answers, reviewer_id, reviewed_revision, note)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (response_id) DO UPDATE SET decision = EXCLUDED.decision, public_answers = EXCLUDED.public_answers,
       reviewer_id = EXCLUDED.reviewer_id, reviewed_at = now(), reviewed_revision = EXCLUDED.reviewed_revision, note = EXCLUDED.note`,
    [id, input.decision, JSON.stringify(publicAnswers), t.id, r.revision, input.note ?? ""],
  );
  await audit(t, "review.save", p.class_id, { period_id: p.id, response_id: id, decision: input.decision });
  return ok();
});
