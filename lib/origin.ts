import { headers } from "next/headers";

/** 학생에게 안내할 접속 주소 (현재 배포 주소 기준) */
export async function studentUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/student`;
}
