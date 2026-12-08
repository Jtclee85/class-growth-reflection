import { Fragment } from "react";
import { loadPeriod } from "@/lib/teacher-view";
import { DEFAULT_CONFIG, FIXED_PERIOD } from "@/lib/survey";
import { ClassHeader, PeriodTabs, TeacherTop } from "@/components/TeacherChrome";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "기간·설문" };

export default async function SettingsPage({ params }: { params: Promise<{ classId: string; periodId: string }> }) {
  const { classId, periodId } = await params;
  const { t, cls, p } = await loadPeriod(classId, periodId);
  const c = DEFAULT_CONFIG;
  const groups = [...new Set(c.traits.map((x) => x.group))];
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <ClassHeader cls={cls} current="overview" />
      <PeriodTabs classId={cls.id} period={p} current="settings" />
      <div className="stack">
        <SettingsForm period={p} />
        <section className="panel">
          <h2>설문 (모든 학급 공통, 바꿀 필요 없음)</h2>
          <dl className="kv">
            <dt>자기평가</dt><dd>강점 {c.self.strengthMin}~{c.self.strengthMax}개, 성장할 점 {c.self.growthMin}~{c.self.growthMax}개를 고르고 1~{c.self.scoreMax}점과 구체적 장면을 적음</dd>
            <dt>서술</dt><dd>{c.self.texts.map((x) => x.label).join(" · ")}</dd>
            <dt>동료평가</dt><dd>배정된 친구 {FIXED_PERIOD.peers_per_student}명(학급 인원이 적으면 자동으로 줄어듦)에게 강점 {c.peer.strengthMin}~{c.peer.strengthMax}개와 {c.peer.texts.map((x) => x.label).join(" · ")}</dd>
            <dt>결과 공개</dt><dd>교사가 승인한 친구 응답이 {FIXED_PERIOD.min_peer_responses}개 이상인 학생만 동료평가 결과를 보여 줌</dd>
            <dt>제출 후 수정</dt><dd>제출하면 고칠 수 없음(제출 전까지는 자동 저장)</dd>
          </dl>
          <h3 style={{ marginTop: 16 }}>평가 항목 {c.traits.length}개</h3>
          <dl className="kv">
            {groups.map((g) => <Fragment key={g}><dt>{g}</dt><dd>{c.traits.filter((x) => x.group === g).map((x) => x.label).join(", ")}</dd></Fragment>)}
          </dl>
        </section>
      </div>
    </main>
  );
}
