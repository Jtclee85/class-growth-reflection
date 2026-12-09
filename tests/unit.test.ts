import { test } from "node:test";
import assert from "node:assert/strict";
import { planAssignments } from "../lib/assign.ts";
import { safeCell } from "../lib/excel.ts";
import { checkPeer, checkSelf, DEFAULT_CONFIG, configSchema } from "../lib/survey.ts";
import { sanitizeDraft, ruleDraft, type Evidence } from "../lib/results.ts";
import { parseRoster } from "../lib/roster.ts";
import { maskNames } from "../lib/ai.ts";
import { normalizeCode, normalizeName } from "../lib/security.ts";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`);

test("배정: 자기 자신 제외, 학생당 k명, 받는 수 동일", () => {
  for (const n of [2, 3, 6, 25, 31]) {
    const k = Math.min(5, n - 1);
    const plan = planAssignments(ids(n), 5).add;
    assert.equal(plan.length, n * k);
    assert.ok(plan.every((p) => p.evaluator !== p.target));
    const pairs = new Set(plan.map((p) => `${p.evaluator}>${p.target}`));
    assert.equal(pairs.size, plan.length, "중복 배정 없음");
    const incoming = new Map<string, number>();
    plan.forEach((p) => incoming.set(p.target, (incoming.get(p.target) ?? 0) + 1));
    assert.ok([...incoming.values()].every((v) => v === k), `n=${n} 받는 수 모두 ${k}`);
  }
});

test("배정: 기존 배정을 유지하며 전입생 빈자리 채우기 (차이 1 이하)", () => {
  for (let round = 0; round < 40; round++) {
  const base = planAssignments(ids(20), 5).add;
  const withNew = [...ids(20), "new"];
  // 앞의 절반은 이미 응답을 시작해 옮길 수 없다고 가정
  const existing = base.map((p, i) => ({ ...p, movable: i >= base.length / 2 }));
  const { add, remove } = planAssignments(withNew, 5, existing);
  assert.ok(remove.every((r) => existing.find((e) => e.evaluator === r.evaluator && e.target === r.target)?.movable), "시작된 배정은 옮기지 않음");
  const all = [...base.filter((p) => !remove.some((r) => r.evaluator === p.evaluator && r.target === p.target)), ...add];
  assert.equal(new Set(all.map((p) => `${p.evaluator}>${p.target}`)).size, all.length, "중복 없음");
  const out = new Map<string, number>();
  const inc = new Map<string, number>();
  all.forEach((p) => { out.set(p.evaluator, (out.get(p.evaluator) ?? 0) + 1); inc.set(p.target, (inc.get(p.target) ?? 0) + 1); });
  assert.equal(out.get("new"), 5);
  assert.ok(all.every((p) => p.evaluator !== p.target));
  const vals = withNew.map((s) => inc.get(s) ?? 0);
  assert.ok(Math.max(...vals) - Math.min(...vals) <= 1, `받는 수 차이 1 이하: ${vals.join(",")}`);
  assert.ok([...out.entries()].every(([, v]) => v === 5), "모든 학생이 5명 평가");
  }
});

test("배정: 반 전체 모드", () => {
  const plan = planAssignments(ids(8), 7).add;
  assert.equal(plan.length, 8 * 7);
});

test("엑셀 수식 삽입 방지", () => {
  for (const v of ["=HYPERLINK(\"http://x\")", "+1+1", "-2+3", "@SUM(A1)", "\t=1", "＝1", " =cmd|' /C calc'!A0"]) {
    assert.equal(String(safeCell(v))[0], "'", v);
  }
  assert.equal(safeCell("친구를 도와주었다"), "친구를 도와주었다");
  assert.equal(safeCell(3), 3);
});

test("자기평가: 임시 저장은 관대, 제출은 엄격", () => {
  const draft = checkSelf(DEFAULT_CONFIG, { strengths: [{ trait: "focus", score: 3, scene: "" }], growth: [], texts: {} }, "draft");
  assert.equal(draft.problems.length, 0);
  const sub = checkSelf(DEFAULT_CONFIG, { strengths: [{ trait: "focus", score: 3, scene: "" }], growth: [], texts: {} }, "submit");
  assert.ok(sub.problems.some((p) => p.field === "strengths"));
  assert.ok(sub.problems.some((p) => p.field === "growth"));
  const bad = checkSelf(DEFAULT_CONFIG, { strengths: [{ trait: "nope", score: 3, scene: "x" }], growth: [{ trait: "focus", score: 2, scene: "" }], texts: { proud: "a\u0000b" } }, "draft");
  assert.equal(bad.answers.strengths.length, 0, "없는 항목은 버림");
  assert.equal(bad.answers.texts.proud, "ab", "제어 문자 제거");
  const overlap = checkSelf(DEFAULT_CONFIG, { strengths: [{ trait: "focus", score: 3, scene: "" }], growth: [{ trait: "focus", score: 2, scene: "" }], texts: {} }, "draft");
  assert.ok(overlap.problems.length > 0, "강점·성장 중복 불가");
});

test("동료평가: 필수 서술 확인", () => {
  const r = checkPeer(DEFAULT_CONFIG, { strengths: ["teamwork"], texts: { behavior: "짧음" } }, "submit");
  assert.ok(r.problems.some((p) => p.field === "texts.behavior"));
  assert.ok(r.problems.some((p) => p.field === "texts.suggestion"));
});

test("설정 검증", () => {
  assert.ok(configSchema.safeParse(DEFAULT_CONFIG).success);
  const bad = structuredClone(DEFAULT_CONFIG);
  bad.self.strengthMin = 6;
  assert.equal(configSchema.safeParse(bad).success, false);
});

const ev: Evidence = {
  items: [
    { id: "S1", kind: "self", text: "[자기평가 강점] 협동" },
    { id: "A1", kind: "peer_agg", text: "동료평가 5건 중 3건이 ‘협동’" },
    { id: "O1", kind: "obs", text: "[교사 관찰 2026-05-01] 과학 실험 — 모둠 기록을 맡아 정리함" },
  ],
  traitSummary: [{ trait: "teamwork", label: "협동", self: "strength", peerCount: 3, peerTotal: 5 }],
  peerTotal: 5,
  observationCount: 1,
};

test("초안: 출처 없는 문장 제거, 관찰 없는 문장은 확인 필요", () => {
  const d = sanitizeDraft({ sentences: [
    { text: "모둠 기록을 끝까지 정리함.", kind: "strength", sources: ["O1"] },
    { text: "친구들이 협동을 강점으로 언급함.", kind: "strength", sources: ["A1", "X9"] },
    { text: "근거 없는 문장.", sources: [] },
    { text: "지어낸 출처.", sources: ["Z1"] },
  ], checks: ["추가 관찰 필요: 발표"] }, ev);
  assert.equal(d.sentences.length, 2);
  assert.equal(d.sentences[0].needsCheck, false);
  assert.equal(d.sentences[1].needsCheck, true);
  assert.deepEqual(d.sentences[1].sources, ["A1"]);
});

test("규칙 기반 초안: 교사 시점 문단, 관찰은 근거 확정, 강점 문구는 확인 필요", async () => {
  const { checkReportStyle } = await import("../lib/report-style.ts");
  const d = ruleDraft(ev);
  assert.equal(d.sentences[0].text, "과학 실험에서 모둠 기록을 맡아 정리함.");
  assert.equal(d.sentences[0].needsCheck, false);
  const team = d.sentences.find((x) => x.kind === "strength")!;
  assert.ok(team.text.includes("협력"));
  assert.deepEqual(team.sources.sort(), ["A1", "S1"]);
  assert.equal(team.needsCheck, true);
  const para = d.sentences.map((x) => x.text).join(" ");
  assert.ok(!/언급|평가받|돌아봄|꼽/.test(para), "자료 설명 표현 없음");
  assert.deepEqual(checkReportStyle(para), []);
  const none = ruleDraft({ ...ev, items: [], traitSummary: [], observationCount: 0 });
  assert.equal(none.sentences.length, 0);
  assert.ok(none.checks[0].includes("근거가 부족"));
});

test("문체 점검: 자료 설명 표현·수상 실적", async () => {
  const { checkReportStyle } = await import("../lib/report-style.ts");
  const codes = (t: string) => checkReportStyle(t).map((i) => i.code);
  assert.ok(codes("수업에 집중하는 모습을 친구들로부터 강점으로 평가받음.").includes("meta"));
  assert.ok(codes("콩쿠르에서 대상을 받은 일을 뿌듯한 경험으로 꼽음.").includes("award"));
});

test("명단 해석", () => {
  assert.deepEqual(parseRoster("번호,이름\n1,가상학생\n2\t예시 학생\n\n가상셋"), [
    { number: 1, name: "가상학생" }, { number: 2, name: "예시학생" }, { number: 3, name: "가상셋" },
  ]);
});

test("이름 가리기", () => {
  assert.equal(maskNames("김가상이 박예시를 도왔다. 가상이는 착하다", ["김가상", "박예시"]), "○○이 ○○를 도왔다. ○○이는 착하다");
});

test("학급 코드·이름 정규화", () => {
  assert.equal(normalizeCode(" ab-cd "), "ABCD");
  assert.equal(normalizeName(" 김 가상 "), "김가상");
});

test("행특 문체 점검: 명사형 종결·존댓말·주어·이름·비교·종결 반복", async () => {
  const { checkReportStyle, toNounEnding } = await import("../lib/report-style.ts");
  const good = "모둠 활동에서 역할을 고르게 나누자고 먼저 제안하며 협력적인 분위기를 이끎. 과학 실험 결과를 표로 꼼꼼하게 정리하는 모습이 돋보임. 1학기에 비해 발표 횟수가 늘어나 자신의 생각을 조리 있게 말할 수 있음.";
  assert.deepEqual(checkReportStyle(good, ["가상하늘"]), []);
  const codes = (t: string, n: string[] = []) => checkReportStyle(t, n).map((i) => i.code);
  assert.ok(codes("친구를 잘 도와줘요.").includes("polite"));
  assert.ok(codes("친구를 잘 도와주었다.").includes("plain"));
  assert.ok(codes("이 학생은 책임감이 강함.").includes("subject"));
  assert.ok(codes("가상하늘은 성실함.", ["가상하늘"]).includes("name"));
  assert.ok(codes("반에서 가장 성실함.").includes("compare"));
  assert.ok(codes("수업에 집중함. 숙제를 끝까지 함. 청소를 꼼꼼히 함.").includes("repeat_ending"));
  assert.ok(codes("매우 성실함. 항상 웃음. 매우 친절함.").includes("emphasis"));
  assert.equal(toNounEnding("결과표를 끝까지 정리했다"), "결과표를 끝까지 정리함.");
  assert.equal(toNounEnding("발표 횟수가 늘어남"), "발표 횟수가 늘어남.");
  assert.equal(toNounEnding("기록을 맡아 정리해요."), "기록을 맡아 정리함.");
});
