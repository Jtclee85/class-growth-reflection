import { redirect } from "next/navigation";
import { getTeacher } from "@/lib/session";
import { studentBaseUrl } from "@/lib/origin";
import { PasswordStart } from "./PasswordStart";

export const metadata = { title: "비밀번호로 시작" };

export default async function PasswordPage() {
  if (await getTeacher()) redirect("/teacher");
  const enabled = Boolean(process.env.DEVELOPER_ACCESS_PASSWORD);
  return (
    <main className="shell">
      <div className="topbar"><a className="brand" href="/">한 해 돌아보기</a></div>
      <h1>개발자에게 받은 비밀번호로 시작하기</h1>
      {enabled ? <PasswordStart studentBase={await studentBaseUrl()} /> : <div className="notice notice-warn">이 방식은 현재 사용할 수 없습니다. 내 API 키로 시작해 주세요.</div>}
    </main>
  );
}
