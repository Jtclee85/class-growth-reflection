-- 학생이 원하면 배정된 친구 외에 무작위로 1명씩 더 평가할 수 있다(source = 'extra').
-- 추가 배정은 자동 재배정(균형 맞추기)의 대상이 아니다.
ALTER TABLE peer_assignments DROP CONSTRAINT IF EXISTS peer_assignments_source_check;
ALTER TABLE peer_assignments ADD CONSTRAINT peer_assignments_source_check CHECK (source IN ('auto', 'teacher', 'extra'));
