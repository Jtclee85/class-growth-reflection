import Link from "next/link";
import { LogoutButton } from "./LogoutButton";

export function TeacherTop({ label }: { label: string }) {
  return (
    <div className="topbar">
      <Link className="brand" href="/teacher">한 해 돌아보기 · 교사</Link>
      <span className="row" style={{ gap: 4 }}><span className="muted">{label}</span><Link className="btn btn-sm btn-ghost" href="/teacher/settings">내 설정</Link><LogoutButton kind="teacher" /></span>
    </div>
  );
}

export function Tabs({ items, current }: { items: { href: string; label: string; key: string }[]; current: string }) {
  return (
    <nav className="tabs" aria-label="메뉴">
      {items.map((i) => <Link key={i.key} href={i.href} aria-current={i.key === current ? "page" : undefined}>{i.label}</Link>)}
    </nav>
  );
}

export function ClassHeader({ cls, current }: { cls: { id: string; name: string; school_year: number; class_code: string; archived_at: string | null }; current: string }) {
  const base = `/teacher/classes/${cls.id}`;
  return (
    <>
      <div className="row-between" style={{ marginBottom: 8 }}>
        <div>
          <p className="muted" style={{ margin: 0 }}><Link href="/teacher">학급 목록</Link> / {cls.school_year}학년도</p>
          <h1 style={{ margin: 0 }}>{cls.name} {cls.archived_at ? <span className="tag">보관됨</span> : null}</h1>
        </div>
        <div className="muted">학급 코드 <strong style={{ letterSpacing: "0.1em", color: "var(--ink)" }}>{cls.class_code}</strong></div>
      </div>
      <Tabs current={current} items={[
        { key: "overview", href: base, label: "평가 기간" },
        { key: "roster", href: `${base}/roster`, label: "명단·접속 코드" },
        { key: "privacy", href: `${base}/privacy`, label: "개인정보·보관" },
      ]} />
    </>
  );
}

export function PeriodTabs({ classId, period, current }: { classId: string; period: { id: string; title: string; status: string; results_released: boolean }; current: string }) {
  const base = `/teacher/classes/${classId}/periods/${period.id}`;
  const status = { draft: "준비 중", open: "응답 받는 중", closed: "응답 마감" }[period.status] ?? period.status;
  return (
    <>
      <div className="row" style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>{period.title}</h2>
        <span className={`tag ${period.status === "open" ? "tag-ok" : ""}`}>{status}</span>
        <span className={`tag ${period.results_released ? "tag-accent" : ""}`}>{period.results_released ? "결과 공개 중" : "결과 비공개"}</span>
      </div>
      <Tabs current={current} items={[
        { key: "progress", href: base, label: "진행 현황" },
        { key: "settings", href: `${base}/settings`, label: "설문 설정" },
        { key: "assignments", href: `${base}/assignments`, label: "동료평가 배정" },
        { key: "reviews", href: `${base}/reviews`, label: "서술 검토" },
        { key: "release", href: `${base}/release`, label: "결과 공개" },
        { key: "export", href: `${base}/export`, label: "엑셀로 내보내기" },
      ]} />
    </>
  );
}
