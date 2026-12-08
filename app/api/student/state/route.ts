import { ok, route } from "@/lib/http";
import { requireStudent } from "@/lib/session";
import { currentPeriodForStudent } from "@/lib/authz";
import { periodStateKey } from "@/lib/student-access";

/** 학생 홈이 교사의 '응답 받기 시작'·마감·결과 공개를 알아채도록 상태 키만 돌려준다. */
export const GET = route(async () => {
  const s = await requireStudent();
  return ok({ key: periodStateKey(await currentPeriodForStudent(s.classId)) });
});
