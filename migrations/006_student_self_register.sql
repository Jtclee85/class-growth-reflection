-- 학생은 학급 코드와 이름만으로 들어오고, 처음 들어오면 명단에 자동 등록된다.
-- 교사는 등록을 마감해 이후 새 이름이 추가되지 않게 할 수 있다.
ALTER TABLE classes ADD COLUMN registration_open boolean NOT NULL DEFAULT true;
ALTER TABLE students ADD COLUMN self_registered boolean NOT NULL DEFAULT false;
ALTER TABLE students ADD COLUMN last_login_at timestamptz;
-- 개인 접속 코드는 더 이상 쓰지 않는다.
DROP TABLE IF EXISTS student_credentials;
