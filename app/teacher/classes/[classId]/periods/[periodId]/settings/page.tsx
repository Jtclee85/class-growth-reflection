import { q1 } from "@/lib/db";
import { loadPeriod } from "@/lib/teacher-view";
import { ClassHeader, PeriodTabs, TeacherTop } from "@/components/TeacherChrome";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "설문 설정" };

export default async function SettingsPage({ params }: { params: Promise<{ classId: string; periodId: string }> }) {
  const { classId, periodId } = await params;
  const { t, cls, p } = await loadPeriod(classId, periodId);
  const answered = Boolean(await q1(
    `SELECT 1 FROM self_evaluations WHERE period_id = $1 UNION ALL
     SELECT 1 FROM peer_responses r JOIN peer_assignments a ON a.id = r.assignment_id WHERE a.period_id = $1 LIMIT 1`, [p.id]));
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <ClassHeader cls={cls} current="overview" />
      <PeriodTabs classId={cls.id} period={p} current="settings" />
      <SettingsForm period={p} answered={answered} />
    </main>
  );
}
