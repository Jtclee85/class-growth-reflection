"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

/**
 * 학생 홈을 열어 둔 채 기다리는 동안 교사가 응답 받기를 시작하거나 결과를 공개하면 새로고침 없이 화면을 바꾼다.
 * 기다리는 중에는 4초, 그 밖에는 20초마다 확인하고, 화면이 가려져 있으면 확인하지 않는다.
 */
export function LiveState({ stateKey, waiting, goSelf }: { stateKey: string; waiting: boolean; goSelf: boolean }) {
  const router = useRouter();
  const key = useRef(stateKey);
  key.current = stateKey;
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      if (stop) return;
      if (document.visibilityState === "visible") {
        const r = await api<{ key: string }>("GET", "/api/student/state");
        if (stop) return;
        if (r.ok && r.data.key !== key.current) {
          key.current = r.data.key;
          // 응답 받기가 막 시작됐고 자기평가를 아직 안 했으면 바로 자기평가 화면으로
          if (r.data.key.includes(":write:") && goSelf) router.push("/student/self");
          else router.refresh();
        }
      }
      timer = setTimeout(check, waiting ? 4000 : 20000);
    };
    timer = setTimeout(check, waiting ? 4000 : 20000);
    const onVisible = () => { if (document.visibilityState === "visible") { clearTimeout(timer); void check(); } };
    document.addEventListener("visibilitychange", onVisible);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [router, waiting, goSelf]);
  return null;
}
