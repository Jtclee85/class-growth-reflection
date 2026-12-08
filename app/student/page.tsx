import { redirect } from "next/navigation";
import { getStudent } from "@/lib/session";
import { normalizeCode } from "@/lib/security";
import { q1 } from "@/lib/db";
import { StudentLogin } from "./StudentLogin";

export const metadata = { title: "학생 접속" };

export default async function StudentLoginPage({ searchParams }: { searchParams: Promise<{ c?: string | string[] }> }) {
  const raw = (await searchParams).c;
  const code = typeof raw === "string" ? normalizeCode(raw) : "";
  const linkCode = /^[A-Z0-9]{6,10}$/.test(code) ? code : "";
  const s = await getStudent();
  if (s) {
    // 이미 들어와 있는 학생: 같은 학급 주소(또는 코드 없는 주소)면 바로 홈으로
    const mine = await q1<{ class_code: string }>(`SELECT class_code FROM classes WHERE id = $1`, [s.classId]);
    if (!linkCode || mine?.class_code === linkCode) redirect("/student/home");
  }
  return (
    <main className="shell">
      <div className="topbar"><a className="brand" href="/">한 해 돌아보기</a></div>
      <StudentLogin linkCode={linkCode} />
    </main>
  );
}
