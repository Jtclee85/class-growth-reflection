"use client";
import { useState } from "react";

export function ExportForm({ periodId, fileName }: { periodId: string; fileName: string }) {
  const [status, setStatus] = useState("all");
  const [includeEvaluator, setInclude] = useState(false);
  const href = `/api/periods/${periodId}/export?status=${status}&includeEvaluator=${includeEvaluator}`;
  return (
    <section className="panel">
      <h2>내보내기 범위</h2>
      <div className="field">
        <label htmlFor="st">자기평가 제출 상태</label>
        <select id="st" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">전체 학생</option>
          <option value="submitted">자기평가 제출한 학생</option>
          <option value="not_submitted">자기평가 미제출 학생</option>
        </select>
      </div>
      <div className="field">
        <span className="label">동료평가 평가자 정보</span>
        <label className="check"><input type="checkbox" checked={includeEvaluator} onChange={(e) => setInclude(e.target.checked)} /> <span>평가자 번호·이름 포함 (기본: 제외)</span></label>
        {includeEvaluator ? <div className="notice notice-warn" style={{ marginTop: 8 }}>평가자 정보가 들어간 파일은 학생 익명성을 깨뜨릴 수 있습니다. 꼭 필요한 경우에만 받고, 공유하지 마세요.</div> : null}
      </div>
      <p className="muted">파일명: {fileName}</p>
      <a className="btn btn-primary" href={href} download>엑셀로 내보내기</a>
    </section>
  );
}
