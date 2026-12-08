# 한 해 돌아보기 (class-growth-reflection)

학생 자기평가·동료평가와 교사 관찰 기록을 모아 학생에게는 성장 코칭을, 교사에게는 행동특성 및 종합의견 작성 근거와 참고 초안을 제공하는 학급 웹앱입니다.

- Next.js 16 (App Router) + TypeScript, PostgreSQL(Neon), Vercel
- 기존 Apps Script 설문(‘나의 강점과 약점 살펴보기’)의 15개 항목·흐름을 참고했지만 코드는 독립적으로 새로 작성했습니다.

## 경로

| 사용자 | 경로 | 인증 |
|---|---|---|
| 학생 | `/student` | 학급 코드 + 이름 + 학생별 8자리 접속 코드 |
| 교사 | `/teacher` (`/teacher/login`) | Google 로그인 (승인 절차 없음, `TEACHER_ALLOWED_DOMAINS` 로 학교 도메인 제한 가능) |
| 교사 설정 | `/teacher/settings` | 교사 본인의 AI 키 등록·연결 확인·삭제 |

## 교사가 쓰는 순서

1. Google 계정으로 로그인합니다. 관리자 승인 없이 바로 시작합니다.
2. (선택) `내 설정`에서 본인의 OpenAI 또는 Gemini API 키를 등록합니다. 키가 없으면 코칭·행특 초안은 규칙 기반 문장으로 만들어집니다.
3. 학급을 만들면 학급 코드가 자동으로 생깁니다. 명단을 붙여 넣고 학생별 접속 코드를 발급·인쇄합니다.
4. 평가 기간을 만들고, 학급 화면의 `학생에게 알려 줄 접속 정보`(접속 주소 + 학급 코드)와 개인 접속 코드 카드를 학생에게 나눠 줍니다.

공동 담당 교사는 이 앱에 한 번 로그인한 계정만 추가할 수 있으며, AI 는 요청한 교사 본인의 키로만 호출됩니다.

## 데이터 모델 (`migrations/`)

`teachers`, `teacher_ai_settings`(교사별 AI 업체·모델, APP_SECRET 에서 유도한 키로 AES-256-GCM 암호화한 API 키, 끝 4자리 힌트) · `classes`, `class_teachers`(학급별 권한) · `students`(이름과 별개의 UUID), `student_credentials`(scrypt 해시) · `evaluation_periods`(설문 설정 JSON, 공개 여부, 최소 응답 수) · `self_evaluations` · `peer_assignments`(자기 자신 금지 CHECK, 중복 금지 UNIQUE) · `peer_responses` · `peer_reviews`(원문과 분리된 학생 공개 문구, 검토자, 검토한 revision) · `observations` · `student_results`(코칭, 생성 방식·시각·입력 범위) · `teacher_reports`(근거 스냅숏, 출처 달린 초안, 교사 수정본) · `sessions` · `login_throttle` · `audit_logs`.

학생 관련 행은 `(student_id, class_id)` 복합 외래 키로 학급에 묶여 다른 학급 학생과 섞일 수 없습니다. 제출은 `revision` 낙관적 잠금으로 중복·동시 요청을 막습니다.

## 환경 변수 (값은 `.env.example` 참고, Git 에 커밋하지 않음)

`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `APP_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TEACHER_ALLOWED_DOMAINS`(선택), `DEV_LOGIN_ENABLED`(운영에서는 무시, `@example.com` 가상 계정만), `AI_TIMEOUT_MS`, `CRON_SECRET`

AI API 키는 환경 변수에 두지 않습니다. 각 교사가 앱에서 등록하며 DB 에 암호화되어 저장되고 브라우저로 다시 보내지 않습니다. `APP_SECRET` 을 바꾸면 교사들이 키를 다시 등록해야 합니다.

개발(로컬 DB)·미리보기·운영은 서로 다른 Neon 데이터베이스와 `APP_SECRET` 을 씁니다.

## 로컬 개발

```bash
npm ci
cp .env.example .env.local   # DATABASE_URL, APP_SECRET, DEV_LOGIN_ENABLED=true
npm run migrate
APP_SECRET=... DATABASE_URL=... npm run seed:demo   # 가상 학급(DEMO26)과 가상 학생 접속 코드 출력
npm run dev
```

## 테스트

```bash
npm test                     # 단위 테스트 (배정 균형, 수식 방지, 검증, 초안 출처 규칙 등)
npm run build && npx next start -p 3100   # 테스트 DB 로 서버 실행
E2E_BASE_URL=http://localhost:3100 DATABASE_URL=... npm run test:e2e
```

통합 테스트는 가상 데이터만 만들며 다음을 확인합니다: 다른 학급·다른 학생 자료 조회 차단, 학생의 교사 API 호출 차단, 교차 출처 요청 차단, 중복·동시 제출, 접속 코드 연속 실패 잠금, 미검토·제외 서술과 평가자 정보 비노출, 최소 응답 수 미달 시 숨김, 교사별 AI 키 암호화 저장·원문 비반환, 승인 없는 교사 가입과 학급 격리, AI 장애 시 대체 동작, 엑셀 시트·한글·행 수·평가자 기본 제외·수식 방지·감사 기록.

## 운영 원칙

- 학생 이름·응답·접속 코드·API 키·`.env`·DB 백업·내보낸 엑셀은 Git 에 커밋하지 않습니다(`.gitignore`).
- AI 는 서버에서만 호출하며, 학생 이름을 가리고 평가자 정보를 빼고 보냅니다. 교사 본인 키로만 호출하고, 키가 없거나 실패하면 규칙 기반 문장으로 대체됩니다.
- 학급 보관 기한이 지나면 매일 실행되는 정리 작업(`/api/cron/retention`)이 학급 자료를 삭제합니다.
- 교사 화면 `개인정보·보관` 탭에 운영 전 확인 목록과 학생·보호자 안내문 편집기가 있습니다.
