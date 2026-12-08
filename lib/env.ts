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

export function devLoginEnabled(): boolean {
  return process.env.DEV_LOGIN_ENABLED === "true" && !isProduction();
}

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}
