import { redirect } from "next/navigation";
import { getTeacher } from "@/lib/session";
import { studentBaseUrl } from "@/lib/origin";
import { TeacherStart } from "./TeacherStart";

export const metadata = { title: "교사 시작" };

export default async function TeacherLogin() {
  if (await getTeacher()) redirect("/teacher");
  return (
    <main className="shell">
      <div className="topbar"><a className="brand" href="/">한 해 돌아보기</a></div>
      <h1>교사로 시작하기</h1>
      <TeacherStart studentBase={await studentBaseUrl()} />
    </main>
  );
}
