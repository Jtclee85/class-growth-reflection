-- 교사별 AI 키: 관리자 승인 없이 각 교사가 자기 키를 넣어 쓴다.
-- 키는 서버 비밀값으로 AES-256-GCM 암호화해 저장하고, 화면에는 끝 4자리만 보여 준다.
CREATE TABLE teacher_ai_settings (
  teacher_id uuid PRIMARY KEY REFERENCES teachers(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('openai', 'gemini')),
  model text NOT NULL CHECK (model ~ '^[A-Za-z0-9._:-]{1,60}$'),
  key_encrypted text NOT NULL,
  key_hint text NOT NULL,
  verified_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 관리자 승인 목록은 더 이상 쓰지 않는다.
DROP TABLE IF EXISTS approved_teacher_emails;
