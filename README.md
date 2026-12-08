# 한 해 돌아보기 (class-growth-reflection)

학생 자기평가·동료평가와 교사 관찰 기록을 모아 학생에게는 성장 코칭을, 교사에게는 행동특성 및 종합의견 작성 근거와 참고 초안을 제공하는 학급 웹앱입니다.

- Next.js 16 (App Router) + TypeScript, PostgreSQL(Neon), Vercel
- 기존 Apps Script 설문(‘나의 강점과 약점 살펴보기’)의 15개 항목·흐름을 참고했지만 코드는 독립적으로 새로 작성했습니다.

## 경로

| 사용자 | 경로 | 인증 |
|---|---|---|
| 학생 | `/student` | 학급 코드 + 이름 (처음 들어오면 명단에 자동 등록, 동명이인은 번호로 구분, 교사가 등록 마감 가능) |
| 교사 | `/teacher` (`/teacher/login`) | 교사 본인의 OpenAI 또는 Gemini API 키 입력 (Google 로그인·승인 없음), 분실 시 복구 코드 |
| 교사 (비밀번호) | `/teacher/password` | 개발자에게 받은 비밀번호(`DEVELOPER_ACCESS_PASSWORD`)로 시작, 개발자 OpenAI 키(`SHARED_OPENAI_API_KEY`) 사용, 재입장은 교사 코드 |
| 교사 설정 | `/teacher/settings` | 키·모델 바꾸기, 연결 확인, 복구 코드 재발급 |

## 교사가 쓰는 순서

1. `교사로 시작하기`에서 OpenAI(`sk-…`) 또는 Gemini(`AIza…`) API 키를 입력합니다. 처음 보는 키면 업체의 모델 목록 조회로 키가 유효한지 확인한 뒤(토큰 비용 없음) 교사 계정과 첫 학급을 만듭니다.
2. 바로 **학급 코드**, **학생 접속 주소**, **교사 복구 코드**(한 번만 표시)가 나옵니다.
3. 학생에게 접속 주소와 학급 코드를 알려 줍니다. 학생이 자기 이름을 입력하면 명단이 자동으로 채워지고, 모두 들어오면 `학생 명단`에서 등록을 마감합니다. 평가 기간을 만들어 응답을 엽니다.
4. 다음부터는 같은 키를 다시 넣으면 내 학급으로 들어옵니다. 키를 바꿨거나 잃어버렸으면 복구 코드로 들어옵니다.

기본 모델은 OpenAI `gpt-6-luna`, Gemini `gemini-3.5-flash-lite`(2026-12 기준 각 업체 최신 저가형)이며 `내 설정`에서 바꿀 수 있습니다.

키는 서버에서 AES-256-GCM 으로 암호화해 저장하고, 교사 찾기에는 키의 HMAC 값만 씁니다. 저장한 키는 화면이나 브라우저로 다시 보내지 않으며(끝 4자리만 표시), 행특 초안은 버튼을 누른 교사 본인의 키로, 학생 코칭은 결과 공개 후 학생이 결과 화면을 처음 열 때 학급 담당 교사의 키로 자동 생성됩니다(교사가 검토·공개한 동료 문구만 사용, 입력이 바뀌었을 때만 다시 생성, 학생당 AI 호출 1시간 3회 제한, AI 실패 시 기존 코칭 유지·없으면 규칙 기반). 교사의 일괄 생성은 미리 만들어 두고 싶을 때만 쓰며, AI 가 연속 2번 실패하면 나머지 학생은 규칙 기반으로 바로 만듭니다. 학급은 만든 교사만 볼 수 있습니다.

## 데이터 모델 (`migrations/`)

`teachers`(표시용 이름, 키 HMAC, 복구 코드 HMAC), `teacher_ai_settings`(교사별 AI 업체·모델, APP_SECRET 에서 유도한 키로 AES-256-GCM 암호화한 API 키, 끝 4자리 힌트) · `classes`, `class_teachers`(학급별 권한) · `students`(이름과 별개의 UUID, 자동 등록 여부) · `evaluation_periods`(설문 설정 JSON, 공개 여부, 최소 응답 수) · `self_evaluations` · `peer_assignments`(자기 자신 금지 CHECK, 중복 금지 UNIQUE) · `peer_responses` · `peer_reviews`(원문과 분리된 학생 공개 문구, 검토자, 검토한 revision) · `observations` · `student_results`(코칭, 생성 방식·시각·입력 범위·입력 해시) · `teacher_reports`(근거 스냅숏, 출처 달린 초안, 교사 수정본) · `sessions` · `login_throttle` · `audit_logs`.

학생 관련 행은 `(student_id, class_id)` 복합 외래 키로 학급에 묶여 다른 학급 학생과 섞일 수 없습니다. 제출은 `revision` 낙관적 잠금으로 중복·동시 요청을 막습니다.

## 환경 변수 (값은 `.env.example` 참고, Git 에 커밋하지 않음)

`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `APP_SECRET`, `AI_TIMEOUT_MS`, `CRON_SECRET`, `DEVELOPER_ACCESS_PASSWORD`·`SHARED_OPENAI_API_KEY`·`SHARED_OPENAI_MODEL`(선택), `TEST_SKIP_AI_KEY_CHECK`(자동 테스트 전용, 운영에서는 무시)

AI API 키는 환경 변수에 두지 않습니다. 운영 중 `APP_SECRET` 을 바꾸면 교사 키·교사 코드가 모두 맞지 않게 되므로 바꾸지 마세요.

개발(로컬 DB)·미리보기·운영은 서로 다른 Neon 데이터베이스와 `APP_SECRET` 을 씁니다.

## 로컬 개발

```bash
npm ci
cp .env.example .env.local   # DATABASE_URL, APP_SECRET
npm run migrate
APP_SECRET=... DATABASE_URL=... npm run seed:demo   # 가상 학급(DEMO26)과 가상 학생 이름 출력
npm run dev
```

## 테스트

```bash
npm test                     # 단위 테스트 (배정 균형, 수식 방지, 검증, 초안 출처 규칙 등)
npm run build && TEST_SKIP_AI_KEY_CHECK=true DEVELOPER_ACCESS_PASSWORD=e2e-test-password SHARED_OPENAI_API_KEY=sk-fake-shared-e2e-key-9999 npx next start -p 3100   # 테스트 DB 로 서버 실행
E2E_BASE_URL=http://localhost:3100 DATABASE_URL=... npm run test:e2e
```

통합 테스트는 가상 데이터만 만들며 다음을 확인합니다: 다른 학급·다른 학생 자료 조회 차단, 학생의 교사 API 호출 차단, 교차 출처 요청 차단, 중복·동시 제출, 학생 이름 입장·자동 등록·동명이인·등록 마감·장난 이름 거부, 기간 중 입장 학생 배정 포함, 미검토·제외 서술과 평가자 정보 비노출, 최소 응답 수 미달 시 숨김, API 키만으로 교사 시작·같은 키 재입장·복구 코드, 교사별 키 암호화 저장·원문 비반환, 교사 간 학급 격리, AI 장애 시 대체 동작, 엑셀 시트·한글·행 수·평가자 기본 제외·수식 방지·감사 기록.

## 운영 원칙

- 학생 이름·응답·API 키·`.env`·DB 백업·내보낸 엑셀은 Git 에 커밋하지 않습니다(`.gitignore`).
- AI 는 서버에서만 호출하며, 학생 이름을 가리고 평가자 정보를 빼고 보냅니다. 교사 본인 키로만 호출하고, 키가 없거나 실패하면 규칙 기반 문장으로 대체됩니다.
- 학급 보관 기한이 지나면 매일 실행되는 정리 작업(`/api/cron/retention`)이 학급 자료를 삭제합니다.
- 교사 화면 `개인정보·보관` 탭에 운영 전 확인 목록과 학생·보호자 안내문 편집기가 있습니다.

## 학생 입장 방식과 한계

학생은 학급 코드와 이름만으로 들어옵니다. 개인 비밀번호가 없으므로 학급 코드를 아는 사람이 친구 이름을 입력하면 그 친구로 들어갈 수 있습니다. 그래서 다음을 둡니다: 교실에서 교사가 지켜보는 가운데 입장, 모두 들어오면 등록 마감(이후 새 이름 등록 불가), 한글·영문 이름만 허용, 학생별 최근 입장 시각 표시, 잘못 등록된 이름 고치기·지우기, 참여 제외 시 즉시 접속 차단.

## 설문은 고정

문항·평가 항목(15개)·선택 개수·동료평가 방식은 모든 학급 공통으로 코드(`lib/survey.ts`의 `DEFAULT_CONFIG`, `FIXED_PERIOD`)에 고정되어 있고 교사가 바꾸지 않습니다. 교사는 평가 기간 이름과 날짜만 정합니다. 동료평가는 한 명당 친구 5명(학급 인원이 적으면 자동 축소)이고, 배정된 평가를 모두 제출한 학생은 원하면 아직 평가하지 않은 친구를 무작위로 1명씩 더 받아 반 친구 전체까지 평가할 수 있습니다(받은 평가가 적은 친구 우선, 교사의 재배정에 영향 없음). 결과 공개는 교사 승인 응답 3개 이상, 제출 후 수정 불가입니다.
