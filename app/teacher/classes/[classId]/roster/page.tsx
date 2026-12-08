import { q } from "@/lib/db";
import { loadClass } from "@/lib/teacher-view";
import { studentUrl } from "@/lib/origin";
import { ClassHeader, TeacherTop } from "@/components/TeacherChrome";
import { RosterManager } from "./RosterManager";

export const metadata = { title: "학생 명단" };

export default async function RosterPage({ params }: { params: Promise<{ classId: string }> }) {
  const { t, cls } = await loadClass((await params).classId);
  const students = await q<{ id: string; number: number; name: string; status: string; self_registered: boolean; last_login_at: string | null }>(
    `SELECT id, number, name, status, self_registered, last_login_at FROM students WHERE class_id = $1 ORDER BY number`,
    [cls.id],
  );
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <ClassHeader cls={cls} current="roster" />
      <RosterManager classId={cls.id} classCode={cls.class_code} studentUrl={await studentUrl(cls.class_code)} registrationOpen={cls.registration_open} students={students} />
    </main>
  );
}
