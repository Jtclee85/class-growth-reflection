-- 코칭 자동 생성: 학생이 결과를 열 때 입력(자기평가·승인된 동료 문구)이 바뀌었을 때만 다시 만든다.
ALTER TABLE student_results ADD COLUMN input_hash text;
