import { q } from "@/lib/db";
import { loadClass } from "@/lib/teacher-view";
import { ClassHeader, TeacherTop } from "@/components/TeacherChrome";
import { aiStatusFor } from "@/lib/ai";
import { CHECKLIST, DEFAULT_NOTICE } from "@/lib/privacy";
import { PrivacyForms } from "./PrivacyForms";

export const metadata = { title: "개인정보·보관" };

export default async function PrivacyPage({ params }: { params: Promise<{ classId: string }> }) {
  const { t, cls } = await loadClass((await params).classId);
  const teachers = await q<{ email: string; role: string }>(
    `SELECT t.email, ct.role FROM class_teachers ct JOIN teachers t ON t.id = ct.teacher_id WHERE ct.class_id = $1 ORDER BY ct.role DESC, t.email`,
    [cls.id],
  );
  const logs = await q<{ at: string; action: string; actor_email: string | null; detail: Record<string, unknown> }>(
    `SELECT at, action, actor_email, detail FROM audit_logs WHERE class_id = $1 AND action LIKE ANY (ARRAY['export.%','results.%','codes.%','class.%'])
     ORDER BY at DESC LIMIT 20`,
    [cls.id],
  );
  const ai = await aiStatusFor(t.id);
  return (
    <main className="shell-wide">
      <TeacherTop email={t.email} />
      <ClassHeader cls={cls} current="privacy" />
      <div className="grid-2">
        <div className="stack">
          <section className="panel">
            <h2>운영 전 확인 목록</h2>
            <p className="muted">실제 학생 자료를 입력하기 전에 확인하세요. 이 목록은 저장되지 않는 점검표입니다.</p>
            <ul className="stack-sm" style={{ listStyle: "none", padding: 0 }}>
              {CHECKLIST.map((c, i) => <li key={i}><label className="check"><input type="checkbox" /> <span>{c}</span></label></li>)}
            </ul>
          </section>
          <section className="panel">
            <h2>AI 처리 현황</h2>
            <dl className="kv">
              <dt>사용 업체</dt><dd>{ai.available ? `${ai.provider} (${ai.model})` : "내 키 미등록 — 규칙 기반 문장만 사용 (각 교사가 자기 키를 등록해 씀)"}</dd>
              <dt>보내는 내용</dt><dd>이름을 가린 자기평가·교사 승인 동료평가 문구·교사 관찰 기록</dd>
              <dt>보내지 않는 내용</dt><dd>학생 실명, 평가자 정보, 접속 코드, 검토 전 동료평가 원문(학생 코칭)</dd>
            </dl>
          </section>
          <section className="panel">
            <h2>최근 감사 기록</h2>
            {logs.length ? (
              <ul className="bullets" style={{ fontSize: "0.9rem" }}>
                {logs.map((l, i) => <li key={i}>{new Date(l.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} · {l.action} · {l.actor_email ?? "시스템"}{l.action === "export.xlsx" ? ` · 평가자 정보 ${l.detail.include_evaluator ? "포함" : "제외"}, 학생 ${l.detail.students}명` : ""}</li>)}
              </ul>
            ) : <p className="muted">기록이 없습니다.</p>}
          </section>
        </div>
        <PrivacyForms classId={cls.id} className={cls.name} notice={cls.purpose_notice || DEFAULT_NOTICE} retentionUntil={cls.retention_until} isOwner={cls.role === "owner"} archived={Boolean(cls.archived_at)} teachers={teachers} />
      </div>
    </main>
  );
}
