-- Google 로그인 대신, 교사가 자기 AI API 키를 입력해 들어온다.
-- 키 자체는 teacher_ai_settings 에 암호화해 두고, 여기에는 찾기용 HMAC 만 둔다.
ALTER TABLE teachers ALTER COLUMN email DROP NOT NULL;
ALTER TABLE teachers ADD COLUMN label text NOT NULL DEFAULT '';
ALTER TABLE teachers ADD COLUMN key_lookup text UNIQUE;
ALTER TABLE teachers ADD COLUMN recovery_lookup text UNIQUE;
UPDATE teachers SET label = coalesce(email, '') WHERE label = '';
-- 기존(이메일 로그인) 교사 세션은 모두 끝낸다.
DELETE FROM sessions WHERE kind = 'teacher';
