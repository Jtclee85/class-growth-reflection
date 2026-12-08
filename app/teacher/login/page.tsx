import { redirect } from "next/navigation";
import { getTeacher } from "@/lib/session";
import { devLoginEnabled, googleConfigured } from "@/lib/env";
import { DevLogin } from "./DevLogin";

export const metadata = { title: "교사 로그인" };

const ERRORS: Record<string, string> = {
  domain_not_allowed: "이 서비스에서 허용한 학교 도메인의 계정이 아닙니다. 학교 Google 계정으로 로그인하세요.",
  google_not_configured: "Google 로그인이 아직 설정되지 않았습니다. 관리자에게 문의하세요.",
  unverified: "이메일 인증이 완료된 Google 계정만 사용할 수 있습니다.",
};

export default async function TeacherLogin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getTeacher()) redirect("/teacher");
  const { error } = await searchParams;
  return (
    <main className="shell">
      <div className="topbar"><a className="brand" href="/">한 해 돌아보기</a></div>
      <h1>교사 로그인</h1>
      <p className="muted-2">Google 계정으로 로그인하면 바로 학급을 만들 수 있습니다. 승인 절차는 없습니다.</p>
      {error ? <div className="notice notice-danger" role="alert" style={{ marginBottom: 16 }}>{ERRORS[error] ?? "로그인하지 못했습니다. 다시 시도해 주세요."}</div> : null}
      {googleConfigured() ? (
        <a className="btn btn-primary btn-block" href="/api/auth/google/start">Google 계정으로 로그인</a>
      ) : (
        <div className="notice notice-warn">Google 로그인 설정(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET)이 없습니다.</div>
      )}
      {devLoginEnabled() ? <DevLogin /> : null}
    </main>
  );
}
