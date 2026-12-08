import Link from "next/link";
import { q1 } from "@/lib/db";
import { periodAcceptsAnswers } from "@/lib/authz";
import { loadStudentView, myAssignments } from "@/lib/student-view";
import { DEFAULT_NOTICE } from "@/lib/privacy";
import { StudentTop } from "../StudentTop";
import { ExtraPeerButton } from "./ExtraPeerButton";
import { LiveState } from "./LiveState";
import { periodStateKey } from "@/lib/student-access";

export const metadata = { title: "내 활동" };

export default async function StudentHome() {
  const { s, period } = await loadStudentView();
  if (!period) {
    return (
      <main className="shell">
        <StudentTop name={s.name} />
        <LiveState stateKey={periodStateKey(null)} waiting goSelf />
        <h1>아직 시작 전이에요</h1>
        <p className="muted-2">선생님이 활동을 열면 자동으로 시작 화면으로 넘어가요. 이 화면을 켜 두고 기다려 주세요.</p>
      </main>
    );
  }
  const notice = (await q1<{ purpose_notice: string }>(`SELECT purpose_notice FROM classes WHERE id = $1`, [s.classId]))?.purpose_notice || DEFAULT_NOTICE;
  const self = await q1<{ status: string }>(`SELECT status FROM self_evaluations WHERE period_id = $1 AND student_id = $2`, [period.id, s.id]);
  const peers = s.status === "active" ? await myAssignments(s.id, period.id) : [];
  const writable = periodAcceptsAnswers(period);
  const selfDone = self?.status === "submitted";
  const peerDone = peers.filter((p) => p.status === "submitted").length;
  const nextPeer = peers.find((p) => p.status !== "submitted");
  const allDone = selfDone && peerDone === peers.length;
  const extraCount = peers.filter((p) => p.extra).length;
  const baseCount = peers.length - extraCount;
  // 지금 배정된 친구를 모두 제출했고 반에 아직 평가하지 않은 친구가 있으면 1명 더 받을 수 있다
  const classmates = s.status === "active" ? (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM students WHERE class_id = $1 AND status = 'active' AND id <> $2`, [s.classId, s.id]))!.n : 0;
  const canExtra = writable && s.status === "active" && peers.length > 0 && peerDone === peers.length && peers.length < classmates;

  let next: { href: string; label: string } | null = null;
  if (period.results_released) next = { href: "/student/result", label: "내 결과 보기" };
  else if (writable && !selfDone) next = { href: "/student/self", label: self ? "자기평가 이어서 쓰기" : "자기평가 시작하기" };
  else if (writable && nextPeer) next = { href: `/student/peers/${nextPeer.id}`, label: `${nextPeer.target_name} 평가하기` };

  return (
    <main className="shell">
      <StudentTop name={s.name} />
      <LiveState stateKey={periodStateKey(period)} waiting={!writable && !period.results_released} goSelf={!selfDone} />
      <p className="muted">{period.title} · {period.starts_on} ~ {period.ends_on}</p>
      <h1>{period.results_released ? "결과가 공개됐어요" : allDone ? "모두 제출했어요" : "할 일"}</h1>
      {!writable && !period.results_released ? (
        <div className="notice notice-info" style={{ marginBottom: 16 }}>
          {period.status === "closed" ? "응답 기간이 끝났어요. 선생님이 결과를 공개하면 볼 수 있어요." : "지금은 응답 기간이 아니에요."}
        </div>
      ) : null}
      {allDone && !period.results_released ? (
        <div className="notice notice-ok" style={{ marginBottom: 16 }}>수고했어요. 선생님이 친구들의 응답을 확인한 뒤 결과를 공개하면 여기에서 볼 수 있어요.</div>
      ) : null}

      <ol className="list" style={{ marginBottom: 24 }}>
        <li>
          <div className="row-between">
            <span><strong>1. 자기평가</strong><br /><small>강점과 성장할 점, 내년 목표</small></span>
            {selfDone ? <span className="tag tag-ok">제출함</span> : self ? <span className="tag tag-warn">작성 중</span> : <span className="tag">시작 전</span>}
          </div>
          {writable && (!selfDone || period.allow_edit_after_submit) ? (
            <Link className="btn btn-sm" href="/student/self" style={{ marginTop: 8 }}>{selfDone ? "확인·고치기" : self ? "이어서 쓰기" : "시작하기"}</Link>
          ) : null}
        </li>
        <li>
          <div className="row-between">
            <span><strong>2. 친구 평가</strong><br /><small>배정된 친구 {baseCount}명{extraCount ? ` + 더 평가한 친구 ${extraCount}명` : ""}</small></span>
            <span className={`tag ${peers.length && peerDone === peers.length ? "tag-ok" : ""}`}>{peerDone}/{peers.length} 제출</span>
          </div>
          {s.status !== "active" ? <p className="muted" style={{ margin: "8px 0 0" }}>이번에는 친구 평가 대상이 아니에요.</p> : null}
          {peers.length ? (
            <ul className="list" style={{ marginTop: 8 }}>
              {peers.map((p) => (
                <li key={p.id}>
                  {writable && (p.status !== "submitted" || period.allow_edit_after_submit) ? (
                    <Link className="item" href={`/student/peers/${p.id}`}>
                      <span>{p.target_name}</span>
                      <span className={`tag ${p.status === "submitted" ? "tag-ok" : p.status ? "tag-warn" : ""}`}>{p.status === "submitted" ? "제출함" : p.status ? "작성 중" : "시작 전"}</span>
                    </Link>
                  ) : (
                    <div className="row-between"><span>{p.target_name}</span><span className={`tag ${p.status === "submitted" ? "tag-ok" : ""}`}>{p.status === "submitted" ? "제출함" : "미제출"}</span></div>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          {canExtra ? <ExtraPeerButton /> : null}
        </li>
        <li>
          <div className="row-between">
            <span><strong>3. 내 결과</strong><br /><small>선생님이 공개하면 볼 수 있어요</small></span>
            {period.results_released ? <span className="tag tag-accent">공개됨</span> : <span className="tag">비공개</span>}
          </div>
        </li>
      </ol>
      {next ? <Link className="btn btn-primary btn-block" href={next.href}>{next.label}</Link> : null}
      <details style={{ marginTop: 24 }}>
        <summary>활동 안내 (모으는 내용, AI 사용, 공개 범위)</summary>
        <p className="muted-2" style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{notice}</p>
      </details>
    </main>
  );
}
