"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

/** 학생별로 하나씩 순서대로 생성한다(서버 함수 시간 제한 회피). */
export function BatchGenerate({ kind, periodId, studentIds, aiAvailable }: { kind: "coaching" | "draft"; periodId: string; studentIds: string[]; aiAvailable: boolean }) {
  const router = useRouter();
  const [useAi, setUseAi] = useState(aiAvailable);
  const [progress, setProgress] = useState<{ done: number; failed: number; aiStopped: boolean } | null>(null);
  const run = async () => {
    let done = 0, failed = 0, streak = 0, ai = useAi;
    setProgress({ done, failed, aiStopped: false });
    for (const id of studentIds) {
      const r = await api<{ error?: string | null }>("POST", `/api/periods/${periodId}/students/${id}/${kind}`, { useAi: ai });
      const bad = !r.ok || Boolean(r.data.error);
      if (bad) failed++;
      // AI 가 연속 두 번 실패하면 나머지 학생은 AI 를 부르지 않고 규칙 기반으로 바로 만든다(학생마다 30초씩 기다리지 않게)
      streak = ai && bad ? streak + 1 : 0;
      if (ai && streak >= 2) ai = false;
      done++;
      setProgress({ done, failed, aiStopped: useAi && !ai });
    }
    router.refresh();
  };
  const running = progress !== null && progress.done < studentIds.length;
  return (
    <div className="stack-sm">
      <label className="check"><input type="checkbox" checked={useAi} disabled={!aiAvailable} onChange={(e) => setUseAi(e.target.checked)} /> <span>AI 사용 {aiAvailable ? "" : "(키 없음)"}</span></label>
      <button className="btn" type="button" onClick={run} disabled={running || !studentIds.length}>{running ? `만드는 중 ${progress!.done}/${studentIds.length}` : `전체 ${studentIds.length}명 만들기`}</button>
      {progress && !running ? <p className="muted" role="status">완료 {progress.done}명{progress.failed ? ` · AI 실패 후 규칙 기반 대체 ${progress.failed}명` : ""}{progress.aiStopped ? " · AI 가 연속으로 실패해 나머지는 규칙 기반으로 만들었습니다. 내 설정에서 ‘모델 동작 확인’을 눌러 보세요." : ""}</p> : null}
    </div>
  );
}
