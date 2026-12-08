import Link from "next/link";

export default function Home() {
  return (
    <main className="shell">
      <div className="topbar"><span className="brand">한 해 돌아보기</span></div>
      <h1>한 해 돌아보기</h1>
      <p className="muted-2">올해 학교생활을 돌아보고, 친구에게 본 좋은 점을 전하는 학급 활동이에요.</p>
      <div className="stack" style={{ marginTop: 24 }}>
        <Link href="/student" className="btn btn-primary btn-block">학생으로 시작하기</Link>
        <Link href="/teacher" className="btn btn-block">교사로 시작하기 (API 키 입력)</Link>
        <Link href="/teacher/password" className="btn btn-block">개발자에게 받은 비밀번호로 시작하기</Link>
      </div>
    </main>
  );
}
