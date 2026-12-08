export function appSecret(): string {
  const s = process.env.APP_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview") {
    throw new Error("APP_SECRET(32자 이상)이 필요합니다.");
  }
  return "local-development-secret-do-not-use-in-production";
}

export function isProduction(): boolean {
  return process.env.VERCEL_ENV === "production";
}

/**
 * 자동 테스트 전용: 처음 들어올 때 AI 업체에 키를 확인하는 단계를 건너뛴다.
 * 운영(VERCEL_ENV=production)에서는 값과 무관하게 항상 확인한다.
 */
export function skipAiKeyCheck(): boolean {
  return process.env.TEST_SKIP_AI_KEY_CHECK === "true" && !isProduction();
}
