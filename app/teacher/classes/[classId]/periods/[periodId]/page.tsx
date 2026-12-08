import Link from "next/link";
import { loadPeriod } from "@/lib/teacher-view";
import { classProgress } from "@/lib/progress";
import { periodAcceptsAnswers } from "@/lib/authz";
import { ClassHeader, PeriodTabs, TeacherTop } from "@/components/TeacherChrome";
import { ActionButton } from "@/components/ActionButton";

export const metadata = { title: "진행 현황" };

export default async function ProgressPage({ params }: { params: Promise<{ classId: string; periodId: string }> }) {
  const { classId, periodId } = await params;
  const { t, cls, p } = await loadPeriod(classId, periodId);
  const rows = await classProgress(cls.id, p.id);
  const participants = rows.filter((r) => r.status === "active" || r.status === "absent");
  const selfDone = participants.filter((r) => r.self_status === "submitted").length;
  const assignedTotal = rows.reduce((a, r) => a + r.assigned, 0);
  const peerDone = rows.reduce((a, r) => a + r.peer_done, 0);
  const pending = rows.reduce((a, r) => a + r.received_pending_review, 0);
  const missing = participants.filter((r) => r.self_status !== "submitted" || r.peer_done < r.assigned);
  const STATUS: Record<string, string> = { active: "참여", absent: "부재", excluded: "제외", transferred_out: "전출" };
  const base = `/teacher/classes/${cls.id}/periods/${p.id}`;
  const accepting = periodAcceptsAnswers(p);
  return (
    <main className="shell-wide">
      <TeacherTop label={t.label} />
      <ClassHeader cls={cls} current="overview" />
      <PeriodTabs classId={cls.id} period={p} current="progress" />

      <div className="row" style={{ marginBottom: 16 }}>
        {p.status === "draft" ? <ActionButton method="PATCH" url={`/api/periods/${p.id}`} body={{ status: "open" }} label="응답 받기 시작" className="btn btn-primary btn-sm" confirm="학생들이 응답을 시작할 수 있게 엽니다. 설문 설정과 동료평가 배정을 확인했나요?" /> : null}
        {p.status === "open" ? <ActionButton method="PATCH" url={`/api/periods/${p.id}`} body={{ status: "closed" }} label="응답 마감" confirm="응답을 마감하면 학생이 더 이상 저장·제출할 수 없습니다." /> : null}
        {p.status === "closed" ? <ActionButton method="PATCH" url={`/api/periods/${p.id}`} body={{ status: "open" }} label="응답 다시 열기" /> : null}
        {p.status === "open" && !accepting ? <span className="tag tag-warn">열려 있지만 오늘은 응답 기간({p.starts_on}~{p.ends_on}) 밖입니다</span> : null}
      </div>

      <dl className="kv panel" style={{ marginBottom: 16 }}>
        <dt>자기평가 제출</dt><dd><strong>{selfDone}</strong> / {participants.length}명</dd>
        <dt>동료평가 제출</dt><dd><strong>{peerDone}</strong> / {assignedTotal}건 {assignedTotal === 0 ? <Link href={`${base}/assignments`}>배정하기</Link> : null}</dd>
        <dt>검토 대기 서술</dt><dd>{pending ? <Link href={`${base}/reviews`}>{pending}건 검토하기</Link> : "없음"}</dd>
        <dt>미완료 학생</dt><dd>{missing.length ? missing.map((m) => `${m.number}번 ${m.name}`).join(", ") : "없음"}</dd>
        <dt>결과 공개</dt><dd>{p.results_released ? "공개 중" : "비공개"} · <Link href={`${base}/release`}>관리</Link></dd>
      </dl>

      {rows.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th className="num">번호</th><th>이름</th><th>상태</th><th>자기평가</th><th className="num">친구 평가 (한 것)</th><th className="num">받은 평가</th><th className="num">검토 대기</th><th className="num">관찰 기록</th><th>행특 초안</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="num">{r.number}</td>
                  <td><Link href={`${base}/students/${r.id}`}>{r.name}</Link></td>
                  <td>{STATUS[r.status]}</td>
                  <td>{r.self_status === "submitted" ? <span className="tag tag-ok">제출</span> : r.self_status === "draft" ? <span className="tag tag-warn">작성 중</span> : <span className="tag">미작성</span>}</td>
                  <td className="num">{r.peer_done}/{r.assigned}</td>
                  <td className="num">{r.received}</td>
                  <td className="num">{r.received_pending_review ? <span className="tag tag-warn">{r.received_pending_review}</span> : 0}</td>
                  <td className="num">{r.observations}</td>
                  <td>{r.report_status === "confirmed" ? <span className="tag tag-ok">확인 완료</span> : r.report_status ? <span className="tag">검토 중</span> : <span className="muted">없음</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="empty">학생 명단이 없습니다.</div>}
    </main>
  );
}
