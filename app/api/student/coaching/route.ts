import { HttpError, ok, route } from "@/lib/http";
import { requireStudent } from "@/lib/session";
import { studentPeriod } from "@/lib/student-access";
import { ensureCoaching } from "@/lib/generate";

export const maxDuration = 60;

/** 결과가 공개된 뒤 학생이 결과 화면을 열면 본인 코칭을 (필요할 때만) 만든다. 응답에는 상태만 돌려준다. */
export const POST = route(async () => {
  const s = await requireStudent();
  const p = await studentPeriod(s);
  if (!p.results_released) throw new HttpError(409, "아직 결과가 공개되지 않았어요.");
  return ok({ status: await ensureCoaching(p, s.id) });
});
