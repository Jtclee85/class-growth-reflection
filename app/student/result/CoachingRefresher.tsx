"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

/** 결과 화면을 열면 서버에 코칭 확인을 한 번 요청하고, 새로 만들어졌으면 화면을 다시 그린다. */
export function CoachingRefresher({ hasCoaching }: { hasCoaching: boolean }) {
  const router = useRouter();
  const asked = useRef(false);
  const [busy, setBusy] = useState(!hasCoaching);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void api<{ status: string }>("POST", "/api/student/coaching").then((r) => {
      setBusy(false);
      if (r.ok && r.data.status === "generated") router.refresh();
    });
  }, [router]);
  return busy ? <p className="muted-2" role="status">코칭을 만들고 있어요. 잠시만 기다려 주세요…</p> : null;
}
