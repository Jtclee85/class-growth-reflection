import { q, q1 } from "./db";

/** 최근 windowMin 분 동안의 시도 수가 limit 을 넘으면 false */
export async function allowAttempt(bucket: string, limit: number, windowMin: number): Promise<boolean> {
  const row = await q1<{ n: number }>(
    `SELECT count(*)::int AS n FROM login_throttle WHERE bucket = $1 AND attempted_at > now() - make_interval(mins => $2)`,
    [bucket, windowMin],
  );
  return (row?.n ?? 0) < limit;
}

export async function recordAttempt(bucket: string) {
  await q(`INSERT INTO login_throttle (bucket) VALUES ($1)`, [bucket]);
  if (Math.random() < 0.02) await q(`DELETE FROM login_throttle WHERE attempted_at < now() - interval '1 day'`);
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}
