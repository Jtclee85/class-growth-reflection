import { loadTeacher } from "@/lib/teacher-view";
import { teacherAiStatus } from "@/lib/ai";
import { TeacherTop } from "@/components/TeacherChrome";
import { AiKeyForm } from "./AiKeyForm";

export const metadata = { title: "내 설정" };

export default async function SettingsPage() {
  const t = await loadTeacher();
  const status = await teacherAiStatus(t.id);
  return (
    <main className="shell">
      <TeacherTop label={t.label} />
      <h1>내 설정</h1>
      <div className="stack">
        <AiKeyForm status={status} />
        <div className="panel">
          <h2>키는 이렇게 다룹니다</h2>
          <ul className="bullets">
            <li>교사마다 자기 키를 씁니다. AI 사용 요금은 키 주인에게 청구됩니다.</li>
            <li>서버에서 암호화해 저장하고, 저장한 뒤에는 화면이나 브라우저로 다시 보내지 않습니다(끝 4자리만 표시).</li>
            <li>AI 에는 학생 실명을 가리고, 평가자 정보와 검토 전 동료평가 원문은 보내지 않습니다.</li>
            <li>AI 생성 버튼 옆의 ‘규칙 기반으로 만들기’를 쓰면 외부 AI 로 아무것도 보내지 않습니다.</li>
          </ul>
        </div>
      </div>
    </main>
  );
}
