import ExcelJS from "exceljs";
import { q } from "./db";
import type { ClassRow, PeriodRow } from "./authz";
import { buildStudentResult, isReviewedCurrent, receivedPeerResponses, selfEvaluation, observationsFor, type Draft, type EvidenceItem } from "./results";
import { traitLabel } from "./survey";

/**
 * 스프레드시트 수식 삽입 방지 (OWASP CSV Injection 권고).
 * =, +, -, @, 탭, CR 및 전각 기호로 시작하는 문자열 앞에 작은따옴표를 붙여 텍스트로 고정한다.
 */
export function safeCell(v: unknown): string | number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  const s = String(v);
  return /^[\s]*[=+\-@\t\r＝＋－＠]/.test(s) ? `'${s}` : s;
}

export type ExportOptions = {
  status: "all" | "submitted" | "not_submitted";
  includeEvaluator: boolean;
};

type Col = { header: string; width: number };

function sheet(wb: ExcelJS.Workbook, name: string, notice: string, cols: Col[], rows: unknown[][]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 2 }] });
  ws.columns = cols.map((c) => ({ width: c.width }));
  ws.mergeCells(1, 1, 1, cols.length);
  const n = ws.getCell(1, 1);
  n.value = safeCell(notice);
  n.font = { bold: true, color: { argb: "FF7A3E00" } };
  n.alignment = { wrapText: true, vertical: "middle" };
  ws.getRow(1).height = 36;
  const h = ws.getRow(2);
  cols.forEach((c, i) => {
    const cell = h.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDEAE3" } };
    cell.alignment = { wrapText: true, vertical: "middle" };
    cell.border = { bottom: { style: "thin", color: { argb: "FF999999" } } };
  });
  h.height = 32;
  for (const r of rows) {
    const row = ws.addRow(r.map(safeCell));
    row.alignment = { wrapText: true, vertical: "top" };
  }
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: cols.length } };
  return ws;
}

const fmt = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" }).format(new Date(d)) : "";

const DECISION: Record<string, string> = { approved: "승인(원문 공개)", edited: "수정 후 공개", excluded: "제외(비공개)" };

export async function buildWorkbook(cls: ClassRow, p: PeriodRow, opt: ExportOptions) {
  const cfg = p.config;
  const all = await q<{ id: string; number: number; name: string; status: string; self_status: string | null }>(
    `SELECT s.id, s.number, s.name, s.status, se.status AS self_status FROM students s
     LEFT JOIN self_evaluations se ON se.student_id = s.id AND se.period_id = $2
     WHERE s.class_id = $1 ORDER BY s.number`,
    [cls.id, p.id],
  );
  const students = all.filter((s) =>
    opt.status === "all" ? true : opt.status === "submitted" ? s.self_status === "submitted" : s.self_status !== "submitted",
  );
  const STATUS: Record<string, string> = { active: "참여", absent: "결석·장기 부재", excluded: "참여 제외", transferred_out: "전출" };

  const wb = new ExcelJS.Workbook();
  wb.creator = "class-growth-reflection";
  wb.created = new Date();

  const guide = wb.addWorksheet("안내");
  guide.columns = [{ width: 110 }];
  [
    `${cls.school_year}학년도 ${cls.name} · ${p.title} (${p.starts_on} ~ ${p.ends_on})`,
    `내보낸 시각: ${fmt(new Date())} · 대상 학생 ${students.length}명 · 제출 상태 필터: ${{ all: "전체", submitted: "자기평가 제출", not_submitted: "자기평가 미제출" }[opt.status]}`,
    `동료평가 평가자 정보: ${opt.includeEvaluator ? "포함 (교사가 명시적으로 선택함)" : "제외 (기본값)"}`,
    "",
    "이 파일은 교사 전용 자료입니다. 학생·학부모에게 그대로 배포하지 마세요.",
    "열 이름의 [원자료·교사 전용]은 학생이 쓴 원문이며 학생에게 공개되지 않습니다.",
    "열 이름의 [학생 공개]는 교사가 승인하거나 수정해 학생 결과 화면에 표시되는(또는 표시될) 내용입니다.",
    "AI 초안과 코칭은 참고용입니다. 생활기록부에는 교사가 확인·수정한 문장만 사용하세요.",
    "작은따옴표(')로 시작하는 칸은 수식 실행을 막기 위해 앞에 따옴표를 붙인 서술입니다.",
    "보관 기간이 지나면 파일을 삭제하고, 개인 저장 장치나 메신저로 옮기지 마세요.",
  ].forEach((t, i) => {
    const c = guide.getCell(i + 1, 1);
    c.value = safeCell(t);
    c.alignment = { wrapText: true };
    if (i === 0) c.font = { bold: true, size: 13 };
  });

  const summaryRows: unknown[][] = [];
  const selfRows: unknown[][] = [];
  const peerRows: unknown[][] = [];
  const obsRows: unknown[][] = [];
  const resultRows: unknown[][] = [];
  const draftRows: unknown[][] = [];

  for (const s of students) {
    const se = await selfEvaluation(p.id, s.id);
    const peers = await receivedPeerResponses(p.id, s.id);
    const obs = await observationsFor(s.id, cls.id);
    const report = (await q<{ draft: Draft | null; evidence: EvidenceItem[] | null; draft_source: string | null; generated_at: string | null; final_text: string; status: string }>(
      `SELECT draft, evidence, draft_source, generated_at, final_text, status FROM teacher_reports WHERE period_id = $1 AND student_id = $2`,
      [p.id, s.id],
    ))[0];
    const result = await buildStudentResult(p, s.id);
    const sr = (await q<{ coaching_source: string | null; generated_at: string | null }>(
      `SELECT coaching_source, generated_at FROM student_results WHERE period_id = $1 AND student_id = $2`,
      [p.id, s.id],
    ))[0];

    const a = se?.answers;
    const counts = new Map<string, number>();
    for (const r of peers) for (const k of r.answers.strengths) counts.set(k, (counts.get(k) ?? 0) + 1);
    const peerAgg = [...counts.entries()].sort((x, y) => y[1] - x[1]).map(([k, c]) => `${traitLabel(cfg, k)} ${c}`).join(", ");

    summaryRows.push([
      s.number, s.name, STATUS[s.status] ?? s.status,
      se?.status === "submitted" ? "제출" : se ? "작성 중" : "미작성",
      a ? a.strengths.map((x) => traitLabel(cfg, x.trait)).join(", ") : "",
      a ? a.growth.map((x) => traitLabel(cfg, x.trait)).join(", ") : "",
      a?.texts.goal ?? "",
      peers.length,
      peers.filter((r) => !isReviewedCurrent(r)).length,
      peerAgg,
      obs.length,
      p.results_released ? (result.peer.shown ? "공개 중" : "공개 중(동료 결과는 최소 응답 수 미달로 숨김)") : "비공개",
      report ? (report.status === "confirmed" ? "교사 확인 완료" : "초안 검토 중") : "초안 없음",
    ]);

    if (se) {
      const line = (list: { trait: string; score: number | null; scene: string }[]) =>
        list.map((x) => `${traitLabel(cfg, x.trait)} (${x.score ?? "-"}/${cfg.self.scoreMax}) — ${x.scene}`).join("\n");
      selfRows.push([
        s.number, s.name, se.status === "submitted" ? "제출" : "작성 중", fmt(se.submitted_at),
        line(a!.strengths), line(a!.growth), ...cfg.self.texts.map((t) => a!.texts[t.key] ?? ""),
      ]);
    }

    for (const r of peers) {
      const reviewed = isReviewedCurrent(r);
      peerRows.push([
        s.number, s.name,
        ...(opt.includeEvaluator ? [r.evaluator_number, r.evaluator_name] : []),
        r.answers.strengths.map((k) => traitLabel(cfg, k)).join(", "),
        ...cfg.peer.texts.map((t) => r.answers.texts[t.key] ?? ""),
        fmt(r.submitted_at),
        reviewed ? DECISION[r.decision!] : r.decision ? "재검토 필요(제출 후 수정됨)" : "검토 대기",
        reviewed ? r.reviewer_email ?? "" : "",
        ...cfg.peer.texts.map((t) => (reviewed && r.decision !== "excluded" ? r.public_answers?.texts?.[t.key] ?? "" : "")),
      ]);
    }

    for (const o of obs) obsRows.push([s.number, s.name, o.observed_on, o.context, o.behavior, o.change_note]);

    resultRows.push([
      s.number, s.name, p.results_released ? "공개" : "비공개",
      result.peer.shown ? "충족" : `미달 (최소 ${p.min_peer_responses}건)`,
      result.selfStrengths.join(", "), result.selfGrowth.join(", "),
      result.peer.shown ? result.peer.frequentStrengths.join(", ") : "",
      result.peer.shown ? result.peer.examples.join("\n") : "",
      result.peer.shown ? result.peer.suggestions.join("\n") : "",
      result.coaching ? [result.coaching.encouragement, result.coaching.strengthStory, result.coaching.friendsView, result.coaching.commonPoints, result.coaching.growthTip, result.coaching.suggestionSummary, result.coaching.closing].filter(Boolean).join("\n") : "",
      result.coaching ? result.coaching.actionPlan.map((x, i) => `${i + 1}. ${x}`).join("\n") : "",
      sr?.coaching_source === "ai" ? "AI" : sr?.coaching_source === "rule" ? "규칙 기반" : "",
      fmt(sr?.generated_at),
    ]);

    if (report?.draft) {
      const evMap = new Map((report.evidence ?? []).map((e) => [e.id, e.text]));
      report.draft.sentences.forEach((d, i) => {
        draftRows.push([
          s.number, s.name, i + 1, d.text, d.sources.map((id) => `${id}: ${evMap.get(id) ?? ""}`).join("\n"),
          d.needsCheck ? "교사 관찰 근거 없음 — 확인 필요" : "교사 관찰 근거 있음",
          i === 0 ? report.final_text : "", i === 0 ? (report.status === "confirmed" ? "확인 완료" : "검토 중") : "",
          report.draft_source === "ai" ? "AI" : "규칙 기반", fmt(report.generated_at),
        ]);
      });
      report.draft.checks.forEach((c) => {
        draftRows.push([s.number, s.name, "확인", `[추가 관찰 필요] ${c}`, "", "", "", "", report.draft_source === "ai" ? "AI" : "규칙 기반", fmt(report.generated_at)]);
      });
      if (!report.draft.sentences.length && report.final_text) {
        draftRows.push([s.number, s.name, "", "", "", "", report.final_text, report.status === "confirmed" ? "확인 완료" : "검토 중", "", ""]);
      }
    }
  }

  sheet(wb, "1 학생별 요약", "교사 전용 요약입니다. 동료평가 집계는 제출된 원자료 기준(검토 전 포함)이며 학생 화면과 다를 수 있습니다.", [
    { header: "번호", width: 6 }, { header: "이름", width: 10 }, { header: "참여 상태", width: 12 }, { header: "자기평가", width: 10 },
    { header: "자기평가 강점", width: 28 }, { header: "자기평가 성장할 점", width: 24 }, { header: "내년 행동 목표 [원자료]", width: 40 },
    { header: "받은 동료평가 수", width: 10 }, { header: "검토 대기 수", width: 10 }, { header: "동료평가 강점 집계 [원자료]", width: 36 },
    { header: "교사 관찰 기록 수", width: 10 }, { header: "학생 결과 공개", width: 22 }, { header: "행특 초안 확인 상태", width: 16 },
  ], summaryRows);

  sheet(wb, "2 자기평가 원자료", "[원자료·교사 전용] 학생이 작성한 자기평가 원문입니다.", [
    { header: "번호", width: 6 }, { header: "이름", width: 10 }, { header: "상태", width: 9 }, { header: "제출 시각", width: 17 },
    { header: "강점 (점수) — 구체적 장면", width: 55 }, { header: "성장할 점 (점수) — 구체적 장면", width: 50 },
    ...cfg.self.texts.map((t) => ({ header: t.label, width: 40 })),
  ], selfRows);

  sheet(wb, "3 동료평가 원자료", `[원자료·교사 전용] 학생이 쓴 동료평가 원문과, 교사 검토 후 [학생 공개] 문구를 구분했습니다. 평가자 정보: ${opt.includeEvaluator ? "포함" : "제외"}.`, [
    { header: "평가 대상 번호", width: 8 }, { header: "평가 대상", width: 10 },
    ...(opt.includeEvaluator ? [{ header: "평가자 번호 [교사 전용]", width: 10 }, { header: "평가자 [교사 전용]", width: 10 }] : []),
    { header: "선택한 강점", width: 22 },
    ...cfg.peer.texts.map((t) => ({ header: `${t.label} [원문·교사 전용]`, width: 38 })),
    { header: "제출 시각", width: 17 }, { header: "교사 검토 상태", width: 16 }, { header: "검토자", width: 22 },
    ...cfg.peer.texts.map((t) => ({ header: `${t.label} [학생 공개]`, width: 34 })),
  ], peerRows);

  sheet(wb, "4 교사 관찰 기록", "교사가 직접 관찰해 입력한 사실 기록입니다.", [
    { header: "번호", width: 6 }, { header: "이름", width: 10 }, { header: "관찰 날짜", width: 12 },
    { header: "교육활동·상황", width: 30 }, { header: "관찰한 행동", width: 60 }, { header: "변화 내용", width: 45 },
  ], obsRows);

  sheet(wb, "5 학생용 결과 및 AI 코칭", "[학생 공개] 결과 공개가 켜져 있을 때 학생 화면에 보이는 내용입니다. 교사 승인 문구만 포함됩니다.", [
    { header: "번호", width: 6 }, { header: "이름", width: 10 }, { header: "결과 공개", width: 9 }, { header: "최소 응답 수", width: 14 },
    { header: "내가 고른 강점 [학생 공개]", width: 24 }, { header: "내가 고른 성장할 점 [학생 공개]", width: 22 },
    { header: "친구들이 자주 말한 강점 [학생 공개]", width: 24 }, { header: "승인된 익명 사례 [학생 공개]", width: 50 },
    { header: "승인된 성장 제안 [학생 공개]", width: 45 }, { header: "코칭 [학생 공개]", width: 55 }, { header: "실천 계획 [학생 공개]", width: 50 },
    { header: "생성 방식", width: 10 }, { header: "생성 시각", width: 17 },
  ], resultRows);

  sheet(wb, "6 행특 참고 초안과 근거", "교사 전용 참고 초안입니다. 근거 S=자기평가, P=동료평가 서술, A=동료평가 집계, O=교사 관찰. 생활기록부에는 교사가 확인·수정한 문장만 쓰세요.", [
    { header: "번호", width: 6 }, { header: "이름", width: 10 }, { header: "순번", width: 6 }, { header: "AI·규칙 초안 문장", width: 50 },
    { header: "연결된 근거", width: 60 }, { header: "근거 확인", width: 20 }, { header: "교사 수정본", width: 50 },
    { header: "확인 상태", width: 10 }, { header: "생성 방식", width: 10 }, { header: "생성 시각", width: 17 },
  ], draftRows);

  const counts = {
    students: students.length,
    self_rows: selfRows.length,
    peer_rows: peerRows.length,
    observation_rows: obsRows.length,
    draft_rows: draftRows.length,
  };
  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), counts };
}

export function exportFileName(cls: ClassRow, now = new Date()) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
  const name = cls.name.replace(/[\\/:*?"<>|\s]+/g, "");
  return `${cls.school_year}_${name}_평가결과_${date}.xlsx`;
}
