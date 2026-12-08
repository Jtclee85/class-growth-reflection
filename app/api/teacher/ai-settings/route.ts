import { z } from "zod";
import { q, q1 } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { aiJson, DEFAULT_MODELS, teacherAiConfig, teacherAiStatus } from "@/lib/ai";
import { checkKey, detectProvider, keyLookup, saveTeacherKey } from "@/lib/teachers";
import { skipAiKeyCheck } from "@/lib/env";
import { audit } from "@/lib/audit";

export const maxDuration = 60;

const saveSchema = z.object({
  provider: z.enum(["openai", "gemini"]).optional(),
  model: z.string().trim().regex(/^[A-Za-z0-9._:-]{1,60}$/, "모델 이름 형식이 올바르지 않습니다.").optional().or(z.literal("")),
  apiKey: z.string().trim().min(20, "API 키가 너무 짧습니다.").max(300).regex(/^\S+$/, "API 키에 공백이 들어갈 수 없습니다."),
});

// 키 원문은 절대 돌려주지 않는다. 업체·모델·끝 4자리만.
export const GET = route(async () => {
  const t = await requireTeacher();
  return ok(await teacherAiStatus(t.id));
});

/** 키 바꾸기. 키가 곧 입장 수단이므로, 새 키는 동작을 확인한 뒤에만 저장한다. */
export const PUT = route(async (req) => {
  const t = await requireTeacher();
  const b = saveSchema.parse(await body(req));
  const provider = b.provider ?? detectProvider(b.apiKey);
  const model = b.model || DEFAULT_MODELS[provider];
  const other = await q1<{ id: string }>(`SELECT id FROM teachers WHERE key_lookup = $1 AND id <> $2`, [keyLookup(b.apiKey), t.id]);
  if (other) throw new HttpError(409, "이 키는 다른 교사 계정에 이미 등록되어 있습니다.");
  const skip = skipAiKeyCheck();
  if (!skip) {
    const err = await checkKey(provider, model, b.apiKey);
    if (err) throw new HttpError(400, `키를 확인하지 못해 저장하지 않았습니다. ${err}`);
  }
  await saveTeacherKey(t.id, provider, model, b.apiKey, !skip);
  await audit(t, "ai_key.save", null, { provider, model });
  return ok({ saved: true, status: await teacherAiStatus(t.id) });
});

/** 저장된 키와 모델로 짧은 요청을 보내 실제 생성까지 되는지 확인 (학생 자료는 보내지 않음) */
export const POST = route(async () => {
  const t = await requireTeacher();
  const cfg = await teacherAiConfig(t.id);
  if (!cfg) return ok({ verified: false, error: "등록된 키가 없습니다." });
  let error: string | null = null;
  try {
    await aiJson(cfg, '연결 확인용이다. {"ok": true} 만 JSON 으로 답한다.', "확인");
  } catch (e) {
    error = (e as Error).name === "TimeoutError" ? "응답 시간이 초과되었습니다." : (e as Error).message;
  }
  await q(`UPDATE teacher_ai_settings SET verified_at = CASE WHEN $2 THEN now() END WHERE teacher_id = $1`, [t.id, !error]);
  return ok({ verified: !error, error });
});
