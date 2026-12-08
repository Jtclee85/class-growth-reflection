import { redirect } from "next/navigation";
import { q1 } from "@/lib/db";
import { periodAcceptsAnswers } from "@/lib/authz";
import { loadStudentView } from "@/lib/student-view";
import { emptySelf, type SelfAnswers } from "@/lib/survey";
import { StudentTop } from "../StudentTop";
import { SelfForm } from "./SelfForm";

export const metadata = { title: "자기평가" };

export default async function SelfPage() {
  const { s, period } = await loadStudentView();
  if (!period) redirect("/student/home");
  const row = await q1<{ answers: SelfAnswers; status: string; revision: number }>(
    `SELECT answers, status, revision FROM self_evaluations WHERE period_id = $1 AND student_id = $2`,
    [period.id, s.id],
  );
  const editable = periodAcceptsAnswers(period) && (row?.status !== "submitted" || period.allow_edit_after_submit);
  return (
    <main className="shell">
      <StudentTop name={s.name} />
      <SelfForm
        config={period.config}
        initial={row?.answers ?? emptySelf()}
        revision={row?.revision ?? 0}
        submitted={row?.status === "submitted"}
        editable={editable}
      />
    </main>
  );
}
