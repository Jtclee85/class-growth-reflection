import type { PoolClient } from "pg";
import { q1 } from "./db";
import { hmac, normalizeCode, randomCode } from "./security";
import { encryptSecret } from "./crypto";
import { aiJson, type AiProvider } from "./ai";

/** 키 원문 대신 저장하는 찾기용 값. 같은 키를 다시 넣으면 같은 교사로 들어온다. */
export const keyLookup = (apiKey: string) => hmac(`teacher-ai-key:${apiKey.trim()}`);
export const recoveryLookup = (code: string) => hmac(`teacher-recovery:${normalizeCode(code)}`);

export function detectProvider(apiKey: string): AiProvider {
  return apiKey.trim().startsWith("AIza") ? "gemini" : "openai";
}

export function newRecoveryCode(): string {
  const c = randomCode(16);
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}-${c.slice(12)}`;
}

export const keyHint = (apiKey: string) => `…${apiKey.trim().slice(-4)}`;

/** 업체에 아주 짧은 요청을 보내 키가 실제로 동작하는지 확인한다. 학생 자료는 보내지 않는다. */
export async function checkKey(provider: AiProvider, model: string, apiKey: string): Promise<string | null> {
  try {
    await aiJson({ provider, model, apiKey }, '연결 확인용이다. {"ok": true} 만 JSON 으로 답한다.', "확인");
    return null;
  } catch (e) {
    return (e as Error).name === "TimeoutError" ? "응답 시간이 초과되었습니다." : (e as Error).message;
  }
}

export async function saveTeacherKey(teacherId: string, provider: AiProvider, model: string, apiKey: string, verified: boolean, c?: PoolClient) {
  await q1(
    `INSERT INTO teacher_ai_settings (teacher_id, provider, model, key_encrypted, key_hint, verified_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, CASE WHEN $6 THEN now() END, now())
     ON CONFLICT (teacher_id) DO UPDATE SET provider = EXCLUDED.provider, model = EXCLUDED.model,
       key_encrypted = EXCLUDED.key_encrypted, key_hint = EXCLUDED.key_hint, verified_at = EXCLUDED.verified_at, updated_at = now()`,
    [teacherId, provider, model, encryptSecret(apiKey.trim()), keyHint(apiKey), verified],
    c,
  );
  await q1(`UPDATE teachers SET key_lookup = $2 WHERE id = $1`, [teacherId, keyLookup(apiKey)], c);
}
