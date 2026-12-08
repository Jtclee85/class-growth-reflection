-- 설문은 고정: 문항·선택 개수·동료평가 방식을 교사가 바꾸지 않는다.
-- 동료평가 친구 수 5명(학급 인원이 적으면 자동으로 줄어듦), 결과 공개 최소 응답 3개, 제출 후 수정 불가.
UPDATE evaluation_periods SET peer_mode = 'assigned', peers_per_student = 5, min_peer_responses = 3, allow_edit_after_submit = false;
