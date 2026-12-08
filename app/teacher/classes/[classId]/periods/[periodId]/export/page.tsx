import { loadPeriod } from "@/lib/teacher-view";
import { exportFileName } from "@/lib/excel";
import { ClassHeader, PeriodTabs, TeacherTop } from "@/components/TeacherChrome";
import { ExportForm } from "./ExportForm";

export const metadata = { title: "엑셀로 내보내기" };

export default async function ExportPage({ params }: { params: Promise<{ classId: string; periodId: string }> }) {
  const { classId, periodId } = await params;
  const { t, cls, p } = await loadPeriod(classId, periodId);
  return (
    <main className="shell-wide">
      <TeacherTop email={t.email} />
      <ClassHeader cls={cls} current="overview" />
      <PeriodTabs classId={cls.id} period={p} current="export" />
      <div className="grid-2">
        <ExportForm periodId={p.id} fileName={exportFileName(cls)} />
        <section className="panel">
          <h2>파일 구성</h2>
          <ol className="bullets">
            <li>학생별 요약</li>
            <li>자기평가 원자료 <span className="tag">교사 전용</span></li>
            <li>동료평가 원자료 <span className="tag">교사 전용</span> — 원문과 [학생 공개] 문구를 열로 구분</li>
            <li>교사 관찰 기록</li>
            <li>학생용 결과 및 AI 코칭 <span className="tag tag-accent">학생 공개</span></li>
            <li>행특 참고 초안과 근거</li>
          </ol>
          <p className="muted" style={{ marginTop: 12 }}>서술 앞의 =, +, -, @ 는 수식으로 실행되지 않도록 작은따옴표를 붙여 저장합니다. 내보내기 기록(교사·학급·시각·범위)은 감사 기록에 남습니다.</p>
        </section>
      </div>
    </main>
  );
}
