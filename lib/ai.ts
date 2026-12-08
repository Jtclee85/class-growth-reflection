// 서버 전용 AI 호출. API 키는 환경 변수에만 있고 브라우저로 전달되지 않는다.
export class AiUnavailable extends Error {}

export type AiMeta = { provider: string; model: string };

export function aiStatus(): { available: boolean; provider: string; model: string } {
  const provider = (process.env.AI_PROVIDER ?? "openai").toLowerCase();
  if (provider === "gemini") {
    return { available: Boolean(process.env.GEMINI_API_KEY), provider, model: process.env.GEMINI_MODEL || "gemini-2.5-flash" };
  }
  return { available: Boolean(process.env.OPENAI_API_KEY), provider: "openai", model: process.env.OPENAI_MODEL || "gpt-4o-mini" };
}

export async function aiJson(system: string, user: string): Promise<{ data: unknown; meta: AiMeta }> {
  const st = aiStatus();
  if (!st.available) throw new AiUnavailable("AI API 키가 설정되지 않았습니다.");
  const signal = AbortSignal.timeout(Number(process.env.AI_TIMEOUT_MS || 30000));
  let text: string;
  if (st.provider === "gemini") {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(st.model)}:generateContent`,
      {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
        }),
      },
    );
    if (!res.ok) throw new Error(`Gemini 응답 오류 ${res.status}`);
    const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  } else {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: st.model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI 응답 오류 ${res.status}`);
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    text = j.choices?.[0]?.message?.content ?? "";
  }
  try {
    return { data: JSON.parse(text), meta: { provider: st.provider, model: st.model } };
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
    // 성을 뺀 이름(예: 민준)도 가린다
    if (n.length >= 3) out = out.split(n.slice(1)).join("○○");
  }
  return out;
}
