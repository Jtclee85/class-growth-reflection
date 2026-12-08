import type { PoolClient } from "pg";
import { q1 } from "./db";
import { hmac, normalizeCode, randomCode } from "./security";
import { encryptSecret } from "./crypto";
import type { AiProvider } from "./ai";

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

/**
 * 키가 실제로 유효한지 업체의 모델 목록 조회로 확인한다.
 * 토큰 비용이 들지 않고, 학생 자료는 물론 어떤 프롬프트도 보내지 않는다.
 */
export async function checkKey(provider: AiProvider, _model: string, apiKey: string): Promise<string | null> {
  try {
    const signal = AbortSignal.timeout(15000);
    const res = provider === "gemini"
      ? await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { signal, headers: { "x-goog-api-key": apiKey.trim() } })
      : await fetch("https://api.openai.com/v1/models", { signal, headers: { authorization: `Bearer ${apiKey.trim()}` } });
    if (res.ok) return null;
    return res.status === 401 || res.status === 403 || res.status === 400 ? `키가 유효하지 않습니다(${res.status}).` : `업체 응답 오류 ${res.status}.`;
  } catch (e) {
    return (e as Error).name === "TimeoutError" ? "응답 시간이 초과되었습니다." : "업체에 연결하지 못했습니다.";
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
