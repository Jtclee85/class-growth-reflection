"use client";
import { useRouter } from "next/navigation";
import { api } from "./api";

export function LogoutButton({ kind }: { kind: "student" | "teacher" }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-sm btn-quiet"
      onClick={async () => {
        await api("POST", kind === "student" ? "/api/student/logout" : "/api/auth/logout");
        router.replace(kind === "student" ? "/student" : "/teacher/login");
        router.refresh();
      }}
    >
      나가기
    </button>
  );
}
