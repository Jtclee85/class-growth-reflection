import { redirect } from "next/navigation";
import { getStudent } from "@/lib/session";
import { StudentLogin } from "./StudentLogin";

export const metadata = { title: "학생 접속" };

export default async function StudentLoginPage() {
  if (await getStudent()) redirect("/student/home");
  return (
    <main className="shell">
      <div className="topbar"><a className="brand" href="/">한 해 돌아보기</a></div>
      <StudentLogin />
    </main>
  );
}
