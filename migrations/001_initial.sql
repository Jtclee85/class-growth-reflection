-- 학생 성장 성찰 앱 초기 스키마
-- 모든 학생 관련 행은 class_id 로 학급에 귀속되며, 서버 코드는 매 요청 class_id 권한을 확인한다.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

-- 승인된 교사 계정 목록 (환경 변수 TEACHER_ALLOWED_EMAILS 와 함께 사용)
CREATE TABLE approved_teacher_emails (
  email text PRIMARY KEY CHECK (email = lower(email)),
  note text NOT NULL DEFAULT '',
  added_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_year integer NOT NULL CHECK (school_year BETWEEN 2000 AND 2100),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  class_code text NOT NULL UNIQUE CHECK (class_code ~ '^[A-Z0-9]{6,10}$'),
  retention_until date,
  purpose_notice text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES teachers(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);

CREATE TABLE class_teachers (
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'editor')),
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, teacher_id)
);

CREATE TABLE students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  number integer NOT NULL CHECK (number BETWEEN 1 AND 99),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 30),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'absent', 'excluded', 'transferred_out')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, number),
  UNIQUE (id, class_id)
);
CREATE INDEX students_class_name ON students (class_id, name);

CREATE TABLE student_credentials (
  student_id uuid PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  issued_by uuid REFERENCES teachers(id),
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz
);

CREATE TABLE evaluation_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 60),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  config jsonb NOT NULL,
  peer_mode text NOT NULL DEFAULT 'assigned' CHECK (peer_mode IN ('assigned', 'whole_class')),
  peers_per_student integer NOT NULL DEFAULT 5 CHECK (peers_per_student BETWEEN 1 AND 40),
  allow_edit_after_submit boolean NOT NULL DEFAULT false,
  min_peer_responses integer NOT NULL DEFAULT 3 CHECK (min_peer_responses BETWEEN 2 AND 20),
  results_released boolean NOT NULL DEFAULT false,
  released_at timestamptz,
  released_by uuid REFERENCES teachers(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on),
  UNIQUE (id, class_id)
);

CREATE TABLE self_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL,
  class_id uuid NOT NULL,
  student_id uuid NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted')),
  revision integer NOT NULL DEFAULT 1,
  submitted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period_id, student_id),
  FOREIGN KEY (period_id, class_id) REFERENCES evaluation_periods(id, class_id) ON DELETE CASCADE,
  FOREIGN KEY (student_id, class_id) REFERENCES students(id, class_id) ON DELETE CASCADE
);

CREATE TABLE peer_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL,
  class_id uuid NOT NULL,
  evaluator_id uuid NOT NULL,
  target_id uuid NOT NULL,
  source text NOT NULL DEFAULT 'auto' CHECK (source IN ('auto', 'teacher')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (evaluator_id <> target_id),
  UNIQUE (period_id, evaluator_id, target_id),
  FOREIGN KEY (period_id, class_id) REFERENCES evaluation_periods(id, class_id) ON DELETE CASCADE,
  FOREIGN KEY (evaluator_id, class_id) REFERENCES students(id, class_id) ON DELETE CASCADE,
  FOREIGN KEY (target_id, class_id) REFERENCES students(id, class_id) ON DELETE CASCADE
);
CREATE INDEX peer_assignments_target ON peer_assignments (period_id, target_id) WHERE active;

CREATE TABLE peer_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL UNIQUE REFERENCES peer_assignments(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted')),
  revision integer NOT NULL DEFAULT 1,
  submitted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 교사 검토: 원문(peer_responses.answers)은 바꾸지 않고, 학생 공개 문구를 별도로 저장한다.
CREATE TABLE peer_reviews (
  response_id uuid PRIMARY KEY REFERENCES peer_responses(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('approved', 'edited', 'excluded')),
  public_answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  reviewer_id uuid NOT NULL REFERENCES teachers(id),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  reviewed_revision integer NOT NULL,
  note text NOT NULL DEFAULT ''
);

CREATE TABLE observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL,
  student_id uuid NOT NULL,
  period_id uuid REFERENCES evaluation_periods(id) ON DELETE SET NULL,
  observed_on date NOT NULL,
  context text NOT NULL CHECK (length(context) BETWEEN 1 AND 200),
  behavior text NOT NULL CHECK (length(behavior) BETWEEN 1 AND 1000),
  change_note text NOT NULL DEFAULT '' CHECK (length(change_note) <= 1000),
  created_by uuid NOT NULL REFERENCES teachers(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (student_id, class_id) REFERENCES students(id, class_id) ON DELETE CASCADE
);
CREATE INDEX observations_student ON observations (student_id, observed_on);

-- 학생용 결과: 교사 공개 승인 이후 학생에게 보이는 내용과 AI 코칭
CREATE TABLE student_results (
  period_id uuid NOT NULL REFERENCES evaluation_periods(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  coaching jsonb,
  coaching_source text CHECK (coaching_source IN ('ai', 'rule')),
  ai_provider text,
  ai_model text,
  input_scope jsonb,
  generated_at timestamptz,
  last_error text,
  PRIMARY KEY (period_id, student_id)
);

-- 교사용 근거 요약과 행동특성 및 종합의견 참고 초안
CREATE TABLE teacher_reports (
  period_id uuid NOT NULL REFERENCES evaluation_periods(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  evidence jsonb,
  draft jsonb,
  draft_source text CHECK (draft_source IN ('ai', 'rule')),
  ai_provider text,
  ai_model text,
  input_scope jsonb,
  generated_at timestamptz,
  last_error text,
  final_text text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed')),
  confirmed_by uuid REFERENCES teachers(id),
  confirmed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (period_id, student_id)
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('teacher', 'student')),
  teacher_id uuid REFERENCES teachers(id) ON DELETE CASCADE,
  student_id uuid REFERENCES students(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  CHECK ((kind = 'teacher' AND teacher_id IS NOT NULL AND student_id IS NULL)
      OR (kind = 'student' AND student_id IS NOT NULL AND teacher_id IS NULL))
);
CREATE INDEX sessions_expiry ON sessions (expires_at);

-- 접속 코드 추측 방지 (IP·학급 코드 단위 제한)
CREATE TABLE login_throttle (
  bucket text NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_throttle_bucket ON login_throttle (bucket, attempted_at);

-- 감사 기록: 응답 원문은 저장하지 않는다.
CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor_kind text NOT NULL CHECK (actor_kind IN ('teacher', 'student', 'system')),
  actor_id uuid,
  actor_email text,
  class_id uuid REFERENCES classes(id) ON DELETE SET NULL,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_logs_class ON audit_logs (class_id, at);
