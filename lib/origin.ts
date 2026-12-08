import { headers } from "next/headers";
import { studentLink } from "./student-link";

/** 학생 접속 주소의 앞부분 (현재 배포 주소 기준, 학급 코드 없음) */
export async function studentBaseUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/student`;
}

/** 학생에게 안내할 접속 주소: 학급 코드가 들어 있어 학생은 이름만 입력하면 된다 */
export async function studentUrl(classCode: string): Promise<string> {
  return studentLink(await studentBaseUrl(), classCode);
}
