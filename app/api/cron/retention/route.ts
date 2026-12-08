import { NextResponse } from "next/server";
import { q } from "@/lib/db";
import { safeEqual } from "@/lib/security";
import { audit } from "@/lib/audit";

/** 매일 실행: 보관 기한이 지난 학급과 만료 세션·시도 기록 삭제 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await q(`DELETE FROM sessions WHERE expires_at < now()`);
  await q(`DELETE FROM login_throttle WHERE attempted_at < now() - interval '1 day'`);
  const expired = await q<{ id: string; school_year: number }>(
    `DELETE FROM classes WHERE retention_until IS NOT NULL AND retention_until < (now() AT TIME ZONE 'Asia/Seoul')::date RETURNING id, school_year`,
  );
  for (const c of expired) await audit({ kind: "system" }, "class.retention.delete", null, { deleted_class_id: c.id, school_year: c.school_year });
  return NextResponse.json({ deletedClasses: expired.length });
}
