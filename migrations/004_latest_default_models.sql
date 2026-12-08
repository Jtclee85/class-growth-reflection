-- 기본 모델 갱신: 종료 예정·종료된 이전 기본값을 쓰던 교사를 새 기본값으로 옮긴다.
UPDATE teacher_ai_settings SET model = 'gpt-6-luna', updated_at = now() WHERE provider = 'openai' AND model = 'gpt-4o-mini';
UPDATE teacher_ai_settings SET model = 'gemini-3.5-flash-lite', updated_at = now() WHERE provider = 'gemini' AND model = 'gemini-2.5-flash';
