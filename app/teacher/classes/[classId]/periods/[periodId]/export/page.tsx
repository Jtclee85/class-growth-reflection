import { loadPeriod } from "@/lib/teacher-view";
import { exportFileName } from "@/lib/excel";
import { ClassHeader, PeriodTabs, TeacherTop } from "@/components/TeacherChrome";
import { ExportForm } from "./ExportForm";
import { BatchGenerate } from "@/components/BatchGenerate";
import { aiStatusFor } from "@/lib/ai";
import { classProgress } from "@/lib/progress";
import { q } from "@/lib/db";

export const metadata = { title: "엑셀로 내보내기" };

export default async function ExportPage({ params }: { params: Promise<{ classId: string; periodId: string }> }) {
  const { classId, periodId } = await params;
  const { t, cls, p } = await loadPeriod(classId, periodId);
  const rows = (await classProgress(cls.id, p.id)).filter((r) => r.status === "active" || r.status === "absent");
  const drafted = await q<{ student_id: string; draft_source: string; status: string }>(
    `SELECT student_id, draft_source, status FROM teacher_reports WHERE period_id = $1 AND draft IS NOT NULL`, [p.id]);
  const ids = new Set(rows.map((r) => r.id));
  const draftedIds = drafted.map((d) => d.student_id).filter((id) => ids.has(id));
  const aiDrafted = drafted.filter((d) => ids.has(d.student_id) && d.draft_source === "ai").length;
  const ai = await aiStatusFor(t.id);
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <ClassHeader cls={cls} current="overview" />
      <PeriodTabs classId={cls.id} period={p} current="export" />
      <section className="panel" style={{ marginBottom: 16 }} aria-labelledby="batch-draft">
        <h2 id="batch-draft">행동특성 및 종합의견 초안 일괄 만들기</h2>
        <p>내보내기 전에 학생 전체의 참고 초안을 한꺼번에 만들어 두면 엑셀의 ‘행특 참고 초안과 근거’ 시트에 함께 들어갑니다. 현재 {rows.length}명 중 <strong>{draftedIds.length}명</strong> 생성됨{draftedIds.length ? ` (AI ${aiDrafted}명, 규칙 기반 ${draftedIds.length - aiDrafted}명)` : ""}.</p>
        <p className="muted">{ai.available ? `내 AI 키(${ai.provider} · ${ai.model}) 사용. 학생 이름을 가리고 평가자 정보 없이 보냅니다. 학생 한 명당 AI 호출 1~2번.` : "AI 키가 없어 규칙 기반 초안으로 만듭니다(내 설정에서 등록)."} 교사가 확정한 수정본은 바뀌지 않으며, 초안만 새로 만들어집니다. 교사 관찰 기록을 먼저 남겨 두면 초안이 더 정확해집니다.</p>
        <BatchGenerate kind="draft" periodId={p.id} studentIds={rows.map((r) => r.id)} aiAvailable={ai.available} doneIds={draftedIds} label={ai.available ? "AI 초안" : "초안"} />
      </section>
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
