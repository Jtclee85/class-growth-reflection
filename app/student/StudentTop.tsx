import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";

export function StudentTop({ name }: { name: string }) {
  return (
    <div className="topbar">
      <Link className="brand" href="/student/home">한 해 돌아보기</Link>
      <span className="row" style={{ gap: 4 }}><span className="muted">{name}</span><LogoutButton kind="student" /></span>
    </div>
  );
}
