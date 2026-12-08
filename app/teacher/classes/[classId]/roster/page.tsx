import { q } from "@/lib/db";
import { loadClass } from "@/lib/teacher-view";
import { ClassHeader, TeacherTop } from "@/components/TeacherChrome";
import { RosterManager } from "./RosterManager";

export const metadata = { title: "명단·접속 코드" };

export default async function RosterPage({ params }: { params: Promise<{ classId: string }> }) {
  const { t, cls } = await loadClass((await params).classId);
  const students = await q<{ id: string; number: number; name: string; status: string; issued_at: string | null; locked: boolean }>(
    `SELECT s.id, s.number, s.name, s.status, cr.issued_at, (cr.locked_until IS NOT NULL AND cr.locked_until > now()) AS locked
     FROM students s LEFT JOIN student_credentials cr ON cr.student_id = s.id WHERE s.class_id = $1 ORDER BY s.number`,
    [cls.id],
  );
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <ClassHeader cls={cls} current="roster" />
      <RosterManager classId={cls.id} className={`${cls.school_year}학년도 ${cls.name}`} classCode={cls.class_code} students={students} />
    </main>
  );
}
