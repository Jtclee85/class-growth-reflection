-- 개발자에게 받은 비밀번호로 들어온 교사: 자기 키 대신 서버 환경 변수의 개발자 OpenAI 키를 쓴다.
-- 교사마다 계정과 학급은 따로이며, 다시 들어올 때는 각자의 교사 코드(복구 코드)를 쓴다.
ALTER TABLE teachers ADD COLUMN shared_ai boolean NOT NULL DEFAULT false;
