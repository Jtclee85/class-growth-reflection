"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

/** 학생별로 하나씩 순서대로 생성한다(서버 함수 시간 제한 회피). */
export function BatchGenerate({ kind, periodId, studentIds, aiAvailable }: { kind: "coaching" | "draft"; periodId: string; studentIds: string[]; aiAvailable: boolean }) {
  const router = useRouter();
  const [useAi, setUseAi] = useState(aiAvailable);
  const [progress, setProgress] = useState<{ done: number; failed: number } | null>(null);
  const run = async () => {
    let done = 0, failed = 0;
    setProgress({ done, failed });
    for (const id of studentIds) {
      const r = await api<{ error?: string | null }>("POST", `/api/periods/${periodId}/students/${id}/${kind}`, { useAi });
      if (!r.ok || r.data.error) failed++;
      done++;
      setProgress({ done, failed });
    }
    router.refresh();
  };
  const running = progress !== null && progress.done < studentIds.length;
  return (
    <div className="stack-sm">
      <label className="check"><input type="checkbox" checked={useAi} disabled={!aiAvailable} onChange={(e) => setUseAi(e.target.checked)} /> <span>AI 사용 {aiAvailable ? "" : "(키 없음)"}</span></label>
      <button className="btn" type="button" onClick={run} disabled={running || !studentIds.length}>{running ? `만드는 중 ${progress!.done}/${studentIds.length}` : `전체 ${studentIds.length}명 만들기`}</button>
      {progress && !running ? <p className="muted" role="status">완료 {progress.done}명{progress.failed ? ` · AI 실패 후 규칙 기반 대체 ${progress.failed}명` : ""}</p> : null}
    </div>
  );
}
