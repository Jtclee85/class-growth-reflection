// 서버 전용 AI 호출. 교사마다 자기 API 키를 넣어 쓰며, 키는 암호화해 DB 에 두고 브라우저로 보내지 않는다.
import { q1 } from "./db";
import { decryptSecret } from "./crypto";

export class AiUnavailable extends Error {}

export type AiProvider = "openai" | "gemini";
export type AiConfig = { provider: AiProvider; model: string; apiKey: string };
export type AiMeta = { provider: string; model: string };

// 2026-12 기준 각 업체의 최신 저가형 모델 (공식 문서 확인).
// gpt-4o-mini 는 2027-01-14 종료 예정, gemini-2.5-flash 는 2026-12-01 종료되어 아래 모델로 바뀜.
export const DEFAULT_MODELS: Record<AiProvider, string> = { openai: "gpt-6-luna", gemini: "gemini-3.5-flash-lite" };

export type TeacherAiStatus =
  | { configured: false; shared?: boolean }
  | { configured: true; shared: boolean; provider: AiProvider; model: string; keyHint: string; verifiedAt: string | null };

/** 비밀번호로 들어온 교사가 쓰는 개발자 OpenAI 키 (서버 환경 변수에만 존재) */
function sharedConfig(): AiConfig | null {
  const apiKey = process.env.SHARED_OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return { provider: "openai", model: process.env.SHARED_OPENAI_MODEL?.trim() || DEFAULT_MODELS.openai, apiKey };
}

async function isSharedTeacher(teacherId: string): Promise<boolean> {
  return Boolean((await q1<{ shared_ai: boolean }>(`SELECT shared_ai FROM teachers WHERE id = $1`, [teacherId]))?.shared_ai);
}

/** 화면 표시용: 키 원문은 돌려주지 않는다. */
export async function teacherAiStatus(teacherId: string): Promise<TeacherAiStatus> {
  const r = await q1<{ provider: AiProvider; model: string; key_hint: string; verified_at: string | null }>(
    `SELECT provider, model, key_hint, verified_at FROM teacher_ai_settings WHERE teacher_id = $1`,
    [teacherId],
  );
  if (r) return { configured: true, shared: false, provider: r.provider, model: r.model, keyHint: r.key_hint, verifiedAt: r.verified_at };
  // 자기 키가 없고 비밀번호로 들어온 교사면 개발자 키 (키 내용은 표시하지 않음)
  if (await isSharedTeacher(teacherId)) {
    const sc = sharedConfig();
    return sc ? { configured: true, shared: true, provider: sc.provider, model: sc.model, keyHint: "개발자 제공 키", verifiedAt: null } : { configured: false, shared: true };
  }
  return { configured: false };
}

/** 서버 내부 전용: AI 를 호출하는 교사의 키를 복호화한다. */
export async function teacherAiConfig(teacherId: string): Promise<AiConfig | null> {
  const r = await q1<{ provider: AiProvider; model: string; key_encrypted: string }>(
    `SELECT provider, model, key_encrypted FROM teacher_ai_settings WHERE teacher_id = $1`,
    [teacherId],
  );
  if (!r) return (await isSharedTeacher(teacherId)) ? sharedConfig() : null;
  try {
    return { provider: r.provider, model: r.model, apiKey: decryptSecret(r.key_encrypted) };
  } catch {
    return null;
  }
}

export async function aiJson(cfg: AiConfig | null, system: string, user: string): Promise<{ data: unknown; meta: AiMeta }> {
  if (!cfg) throw new AiUnavailable("AI 키가 설정되지 않았습니다.");
  const signal = AbortSignal.timeout(Number(process.env.AI_TIMEOUT_MS || 30000));
  let text: string;
  if (cfg.provider === "gemini") {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    });
    if (!res.ok) throw new Error(`Gemini 응답 오류 ${res.status}.`);
    const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  } else {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI 응답 오류 ${res.status}.`);
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    text = j.choices?.[0]?.message?.content ?? "";
  }
  try {
    return { data: JSON.parse(text), meta: { provider: cfg.provider, model: cfg.model } };
  } catch {
    throw new Error("AI 응답을 해석하지 못했습니다.");
  }
}

/** 외부로 보내기 전 학급 학생 이름을 가린다. */
export function maskNames(text: string, names: string[]): string {
  let out = text;
  for (const n of [...names].sort((a, b) => b.length - a.length)) {
    if (n.length < 2) continue;
    out = out.split(n).join("○○");
    if (n.length >= 3) out = out.split(n.slice(1)).join("○○");
  }
  return out;
}

/** 화면용 요약: 이 교사가 AI 를 쓸 수 있는지. */
export async function aiStatusFor(teacherId: string): Promise<{ available: boolean; provider: string; model: string }> {
  const s = await teacherAiStatus(teacherId);
  return s.configured ? { available: true, provider: s.provider, model: s.model } : { available: false, provider: "", model: "" };
}
