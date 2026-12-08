import { notFound, redirect } from "next/navigation";
import { getTeacher } from "./session";
import { requireClass, requirePeriodForTeacher } from "./authz";
import { HttpError } from "./http";

export async function loadTeacher() {
  const t = await getTeacher();
  if (!t) redirect("/teacher/login");
  return t;
}

/** 교사 페이지 공통: 매 요청 학급·평가 기간 권한을 확인한다. 권한이 없으면 404. */
export async function loadClass(classId: string) {
  const t = await loadTeacher();
  try {
    return { t, cls: await requireClass(t, classId) };
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
}

export async function loadPeriod(classId: string, periodId: string) {
  const { t, cls } = await loadClass(classId);
  try {
    const p = await requirePeriodForTeacher(t, periodId);
    if (p.class_id !== cls.id) notFound();
    return { t, cls, p };
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
}
