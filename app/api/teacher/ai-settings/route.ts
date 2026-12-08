import { z } from "zod";
import { body, ok, route } from "@/lib/http";
import { requireTeacher } from "@/lib/session";
import { q } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto";
import { aiJson, DEFAULT_MODELS, teacherAiConfig, teacherAiStatus } from "@/lib/ai";
import { audit } from "@/lib/audit";

export const maxDuration = 60;

const saveSchema = z.object({
  provider: z.enum(["openai", "gemini"]),
  model: z.string().trim().regex(/^[A-Za-z0-9._:-]{1,60}$/, "모델 이름 형식이 올바르지 않습니다.").optional().or(z.literal("")),
  apiKey: z.string().trim().min(20, "API 키가 너무 짧습니다.").max(300).regex(/^\S+$/, "API 키에 공백이 들어갈 수 없습니다."),
  test: z.boolean().default(true),
});

async function testKey(teacherId: string): Promise<string | null> {
  const cfg = await teacherAiConfig(teacherId);
  try {
    await aiJson(cfg, '연결 확인용이다. {"ok": true} 만 JSON 으로 답한다.', "확인");
    await q(`UPDATE teacher_ai_settings SET verified_at = now() WHERE teacher_id = $1`, [teacherId]);
    return null;
  } catch (e) {
    await q(`UPDATE teacher_ai_settings SET verified_at = NULL WHERE teacher_id = $1`, [teacherId]);
    return (e as Error).name === "TimeoutError" ? "응답 시간이 초과되었습니다." : (e as Error).message;
  }
}

// 키 원문은 절대 돌려주지 않는다. 업체·모델·끝 4자리만.
export const GET = route(async () => {
  const t = await requireTeacher();
  return ok(await teacherAiStatus(t.id));
});

export const PUT = route(async (req) => {
  const t = await requireTeacher();
  const b = saveSchema.parse(await body(req));
  const model = b.model || DEFAULT_MODELS[b.provider];
  await q(
    `INSERT INTO teacher_ai_settings (teacher_id, provider, model, key_encrypted, key_hint, verified_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, NULL, now())
     ON CONFLICT (teacher_id) DO UPDATE SET provider = EXCLUDED.provider, model = EXCLUDED.model,
       key_encrypted = EXCLUDED.key_encrypted, key_hint = EXCLUDED.key_hint, verified_at = NULL, updated_at = now()`,
    [t.id, b.provider, model, encryptSecret(b.apiKey), `…${b.apiKey.slice(-4)}`],
  );
  await audit(t, "ai_key.save", null, { provider: b.provider, model });
  const error = b.test ? await testKey(t.id) : null;
  return ok({ saved: true, tested: b.test, verified: b.test && !error, error, status: await teacherAiStatus(t.id) });
});

export const POST = route(async () => {
  const t = await requireTeacher();
  const s = await teacherAiStatus(t.id);
  if (!s.configured) return ok({ verified: false, error: "등록된 키가 없습니다." });
  const error = await testKey(t.id);
  return ok({ verified: !error, error });
});

export const DELETE = route(async () => {
  const t = await requireTeacher();
  await q(`DELETE FROM teacher_ai_settings WHERE teacher_id = $1`, [t.id]);
  await audit(t, "ai_key.delete", null, {});
  return ok({ deleted: true });
});
