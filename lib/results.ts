import { toNounEnding } from "./report-style";
import { STRENGTH_PHRASES, growthPhrase } from "./report-phrases";
import { createHash } from "node:crypto";
import { q, q1 } from "./db";
import type { PeriodRow } from "./authz";
import { emptySelf, traitLabel, type PeerAnswers, type SelfAnswers, type SurveyConfig } from "./survey";

const stableOrder = (id: string) => createHash("sha256").update(id).digest("hex");

export type PeerRow = {
  response_id: string;
  assignment_id: string;
  evaluator_id: string;
  evaluator_name: string;
  evaluator_number: number;
  answers: PeerAnswers;
  status: string;
  revision: number;
  submitted_at: string | null;
  decision: "approved" | "edited" | "excluded" | null;
  public_answers: PeerAnswers | null;
  reviewed_revision: number | null;
  reviewer_email: string | null;
  reviewed_at: string | null;
};

/** 특정 학생이 받은 동료평가(제출분). 평가자 정보는 교사 화면에서만 쓴다. */
export async function receivedPeerResponses(periodId: string, targetId: string): Promise<PeerRow[]> {
  return q<PeerRow>(
    `SELECT r.id AS response_id, a.id AS assignment_id, a.evaluator_id, ev.name AS evaluator_name, ev.number AS evaluator_number,
            r.answers, r.status, r.revision, r.submitted_at, v.decision, v.public_answers, v.reviewed_revision,
            t.label AS reviewer_email, v.reviewed_at
     FROM peer_assignments a
     JOIN peer_responses r ON r.assignment_id = a.id AND r.status = 'submitted'
     JOIN students ev ON ev.id = a.evaluator_id
     LEFT JOIN peer_reviews v ON v.response_id = r.id
     LEFT JOIN teachers t ON t.id = v.reviewer_id
     WHERE a.period_id = $1 AND a.target_id = $2 AND a.active
     ORDER BY r.submitted_at`,
    [periodId, targetId],
  );
}

export const isReviewedCurrent = (r: PeerRow) => r.decision !== null && r.reviewed_revision === r.revision;
export const isPublishable = (r: PeerRow) => isReviewedCurrent(r) && r.decision !== "excluded";

export async function selfEvaluation(periodId: string, studentId: string) {
  return q1<{ answers: SelfAnswers; status: string; submitted_at: string | null; updated_at: string; revision: number }>(
    `SELECT answers, status, submitted_at, updated_at, revision FROM self_evaluations WHERE period_id = $1 AND student_id = $2`,
    [periodId, studentId],
  );
}

export type Coaching = {
  encouragement: string;
  suggestionSummary: string;
  commonPoints: string;
  actionPlan: string[];
};

export type StudentResult = {
  selfStrengths: string[];
  selfGrowth: string[];
  goal: string;
  peer:
    | { shown: false; reason: string }
    | { shown: true; frequentStrengths: string[]; examples: string[]; suggestions: string[]; cheers: string[] };
  common: string[];
  coaching: (Coaching & { source: string; generatedAt: string }) | null;
};

/**
 * 학생에게 보여 줄 결과. 교사가 승인(또는 수정)한 공개 문구만 사용하며,
 * 공개 가능한 응답이 최소 응답 수보다 적으면 동료평가 부분 전체를 숨긴다.
 * 평가자 ID·이름·제출 시각은 결과에 포함하지 않는다.
 */
export async function buildStudentResult(p: PeriodRow, studentId: string): Promise<StudentResult> {
  const cfg = p.config;
  const self = (await selfEvaluation(p.id, studentId))?.answers ?? emptySelf();
  const submittedSelf = (await selfEvaluation(p.id, studentId))?.status === "submitted";
  const selfStrengths = submittedSelf ? self.strengths.map((s) => traitLabel(cfg, s.trait)) : [];
  const selfGrowth = submittedSelf ? self.growth.map((s) => traitLabel(cfg, s.trait)) : [];

  const rows = (await receivedPeerResponses(p.id, studentId)).filter(isPublishable);
  let peer: StudentResult["peer"];
  let frequentKeys: string[] = [];
  if (rows.length < p.min_peer_responses) {
    peer = { shown: false, reason: "친구 응답이 아직 충분하지 않아 표시하지 않아요." };
  } else {
    const counts = new Map<string, number>();
    for (const r of rows) for (const k of r.answers.strengths) counts.set(k, (counts.get(k) ?? 0) + 1);
    frequentKeys = [...counts.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([k]) => k);
    const ordered = [...rows].sort((a, b) => stableOrder(a.response_id).localeCompare(stableOrder(b.response_id)));
    const pick = (key: string) => ordered.map((r) => (r.public_answers?.texts?.[key] ?? "").trim()).filter(Boolean);
    peer = {
      shown: true,
      frequentStrengths: frequentKeys.map((k) => traitLabel(cfg, k)),
      examples: [...pick("behavior"), ...pick("thanks")].slice(0, 6),
      suggestions: pick("suggestion").slice(0, 4),
      cheers: pick("cheer").slice(0, 6),
    };
  }
  const selfKeys = new Set(self.strengths.map((s) => s.trait));
  const common = submittedSelf ? frequentKeys.filter((k) => selfKeys.has(k)).map((k) => traitLabel(cfg, k)) : [];

  const sr = await q1<{ coaching: Coaching | null; coaching_source: string | null; generated_at: string | null }>(
    `SELECT coaching, coaching_source, generated_at FROM student_results WHERE period_id = $1 AND student_id = $2`,
    [p.id, studentId],
  );
  return {
    selfStrengths,
    selfGrowth,
    goal: submittedSelf ? self.texts.goal ?? "" : "",
    peer,
    common,
    coaching: sr?.coaching ? { ...sr.coaching, source: sr.coaching_source ?? "rule", generatedAt: sr.generated_at ?? "" } : null,
  };
}

// ---------------- 교사용 근거 ----------------

export type EvidenceItem = { id: string; kind: "self" | "peer" | "peer_agg" | "obs"; text: string; reviewed?: boolean };

export type Evidence = {
  items: EvidenceItem[];
  traitSummary: { trait: string; label: string; self: "strength" | "growth" | null; peerCount: number; peerTotal: number }[];
  peerTotal: number;
  observationCount: number;
};

export type Observation = { id: string; observed_on: string; context: string; behavior: string; change_note: string };

export async function observationsFor(studentId: string, classId: string): Promise<Observation[]> {
  return q<Observation>(
    `SELECT id, observed_on, context, behavior, change_note FROM observations
     WHERE student_id = $1 AND class_id = $2 ORDER BY observed_on, created_at`,
    [studentId, classId],
  );
}

/** 교사용 근거 묶음. 각 항목에 S/P/A/O 출처 번호를 붙여 초안 문장과 연결한다. 평가자 정보는 넣지 않는다. */
export async function buildEvidence(p: PeriodRow, studentId: string): Promise<Evidence> {
  const cfg = p.config;
  const se = await selfEvaluation(p.id, studentId);
  const self = se?.status === "submitted" ? se.answers : null;
  const peers = (await receivedPeerResponses(p.id, studentId)).filter((r) => r.decision !== "excluded" || !isReviewedCurrent(r));
  const obs = await observationsFor(studentId, p.class_id);
  const items: EvidenceItem[] = [];
  let n = 0;
  if (self) {
    for (const s of self.strengths) items.push({ id: `S${++n}`, kind: "self", text: `[자기평가 강점] ${traitLabel(cfg, s.trait)} (${s.score ?? "-"}/${cfg.self.scoreMax}): ${s.scene}` });
    for (const s of self.growth) items.push({ id: `S${++n}`, kind: "self", text: `[자기평가 성장할 점] ${traitLabel(cfg, s.trait)} (${s.score ?? "-"}/${cfg.self.scoreMax}): ${s.scene}` });
    for (const t of cfg.self.texts) {
      const v = self.texts[t.key];
      if (v) items.push({ id: `S${++n}`, kind: "self", text: `[자기평가 ${t.label}] ${v}` });
    }
  }
  n = 0;
  const counts = new Map<string, number>();
  for (const r of peers) {
    for (const k of r.answers.strengths) counts.set(k, (counts.get(k) ?? 0) + 1);
    const reviewed = isReviewedCurrent(r);
    const texts = reviewed ? r.public_answers?.texts ?? {} : r.answers.texts;
    for (const t of cfg.peer.texts) {
      const v = (texts[t.key] ?? "").trim();
      if (v && t.key !== "cheer") items.push({ id: `P${++n}`, kind: "peer", reviewed, text: `[동료평가 ${t.label}] ${v}` });
    }
  }
  n = 0;
  const sortedCounts = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [k, c] of sortedCounts) {
    items.push({ id: `A${++n}`, kind: "peer_agg", text: `동료평가 ${peers.length}건 중 ${c}건이 ‘${traitLabel(cfg, k)}’을 강점으로 선택` });
  }
  n = 0;
  for (const o of obs) {
    items.push({ id: `O${++n}`, kind: "obs", text: `[교사 관찰 ${o.observed_on}] ${o.context} — ${o.behavior}${o.change_note ? ` / 변화: ${o.change_note}` : ""}` });
  }
  const traitKeys = new Set<string>([...counts.keys(), ...(self?.strengths ?? []).map((s) => s.trait), ...(self?.growth ?? []).map((s) => s.trait)]);
  const traitSummary = [...traitKeys]
    .map((k) => ({
      trait: k,
      label: traitLabel(cfg, k),
      self: self?.strengths.some((s) => s.trait === k) ? ("strength" as const) : self?.growth.some((s) => s.trait === k) ? ("growth" as const) : null,
      peerCount: counts.get(k) ?? 0,
      peerTotal: peers.length,
    }))
    .sort((a, b) => b.peerCount - a.peerCount || a.label.localeCompare(b.label));
  return { items, traitSummary, peerTotal: peers.length, observationCount: obs.length };
}

export type DraftSentence = { text: string; kind: "strength" | "growth" | "general"; sources: string[]; needsCheck: boolean; styleNotes?: string[] };
export type Draft = { sentences: DraftSentence[]; checks: string[] };

/** AI 초안 검증: 존재하지 않는 출처는 버리고, 출처 없는 문장은 제외하며, 교사 관찰(O)이 없는 문장은 확인 필요로 표시한다. */
export function sanitizeDraft(raw: unknown, ev: Evidence): Draft {
  const ids = new Set(ev.items.map((i) => i.id));
  const obj = (raw ?? {}) as { sentences?: unknown; checks?: unknown };
  const sentences: DraftSentence[] = [];
  if (Array.isArray(obj.sentences)) {
    for (const s of obj.sentences.slice(0, 12)) {
      const x = s as { text?: unknown; kind?: unknown; sources?: unknown };
      if (typeof x.text !== "string" || !x.text.trim()) continue;
      const sources = Array.isArray(x.sources) ? x.sources.filter((id): id is string => typeof id === "string" && ids.has(id)) : [];
      if (!sources.length) continue;
      const kind = x.kind === "strength" || x.kind === "growth" ? x.kind : "general";
      sentences.push({ text: x.text.trim().slice(0, 300), kind, sources: [...new Set(sources)], needsCheck: !sources.some((id) => id.startsWith("O")) });
    }
  }
  const checks = Array.isArray(obj.checks) ? obj.checks.filter((c): c is string => typeof c === "string").map((c) => c.slice(0, 200)).slice(0, 8) : [];
  return { sentences, checks };
}

/**
 * AI 없이 만드는 규칙 기반 초안: 교사 관찰을 생활기록부 문체로 다듬고,
 * 자기평가와 친구 평가가 함께 가리킨 강점·학생이 고른 성장할 점을 교사 시점의 문장으로 쓴다.
 */
export function ruleDraft(ev: Evidence): Draft {
  const sentences: DraftSentence[] = [];
  for (const i of ev.items.filter((x) => x.kind === "obs")) {
    const m = i.text.match(/^\[교사 관찰 [^\]]+\]\s*(.*?) — (.*?)(?: \/ 변화: (.*))?$/);
    if (!m) continue;
    const [, context, behavior, change] = m;
    const act = toNounEnding(behavior);
    sentences.push({ text: context.trim() ? `${context.trim()}에서 ${act}` : act, kind: "general", sources: [i.id], needsCheck: false });
    if (change?.trim()) sentences.push({ text: toNounEnding(change), kind: "growth", sources: [i.id], needsCheck: false });
  }
  const srcFor = (label: string) => ev.items.filter((i) => (i.kind === "self" || i.kind === "peer_agg") && i.text.includes(label)).map((i) => i.id);
  // 강점: 자기평가와 친구가 함께 고른 것 → 친구 여러 명이 고른 것 순, 최대 3개
  const strengths = ev.traitSummary
    .filter((t) => t.self !== "growth" && (t.peerCount >= 2 || (t.self === "strength" && t.peerCount >= 1)))
    .sort((x, y) => Number(y.self === "strength") - Number(x.self === "strength") || y.peerCount - x.peerCount)
    .slice(0, 3);
  for (const t of strengths) {
    const text = STRENGTH_PHRASES[t.trait];
    const sources = srcFor(t.label);
    if (text && sources.length) sentences.push({ text, kind: "strength", sources, needsCheck: true });
  }
  const growth = ev.traitSummary.find((t) => t.self === "growth");
  if (growth) {
    const sources = srcFor(growth.label);
    if (sources.length) sentences.push({ text: growthPhrase(growth.trait, growth.label), kind: "growth", sources, needsCheck: true });
  }
  const checks: string[] = [];
  if (!sentences.length) checks.push("초안을 만들 근거가 부족합니다. 교사 관찰 기록을 먼저 입력하세요.");
  if (sentences.some((x) => x.needsCheck)) checks.push("규칙 기반 초안의 강점·성장 문장은 학생과 친구들이 고른 항목에 맞춘 일반 문구입니다. 실제 모습과 맞는지 확인하고 구체적인 장면으로 바꿔 주세요.");
  return { sentences, checks };
}

/** 학생용 규칙 기반 코칭 (AI 없음 또는 실패 시) */
export function ruleCoaching(r: StudentResult): Coaching {
  const strengths = r.common.length ? r.common : r.selfStrengths.slice(0, 2);
  return {
    encouragement: strengths.length
      ? `올해 ${strengths.join(", ")}에서 보여 준 행동을 스스로 돌아본 점이 의미 있어요. 그 행동을 내년에도 이어 가 보세요.`
      : "한 해를 차분히 돌아본 것만으로도 좋은 출발이에요.",
    suggestionSummary: r.peer.shown && r.peer.suggestions.length ? "친구들의 제안 중 하나를 골라 이번 달에 한 번 시도해 보세요." : "",
    commonPoints: r.common.length ? `나와 친구들이 함께 ${r.common.join(", ")}을(를) 강점으로 보았어요.` : "",
    actionPlan: [
      r.goal ? `내가 정한 목표: ${r.goal}` : "내년에 해 보고 싶은 행동을 하나 정해 보세요.",
      r.selfGrowth.length ? `‘${r.selfGrowth[0]}’를 위해 일주일에 한 번, 한 일을 짧게 기록해 보세요.` : "일주일에 한 번, 잘한 일과 아쉬운 일을 한 줄씩 적어 보세요.",
      "한 달 뒤에 기록을 다시 읽고 무엇이 달라졌는지 확인해 보세요.",
    ],
  };
}

export function sanitizeCoaching(raw: unknown): Coaching | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const plan = Array.isArray(o.actionPlan) ? o.actionPlan.map((v) => str(v, 200)).filter(Boolean).slice(0, 4) : [];
  const c = { encouragement: str(o.encouragement, 500), suggestionSummary: str(o.suggestionSummary, 400), commonPoints: str(o.commonPoints, 300), actionPlan: plan };
  return c.encouragement && plan.length ? c : null;
}
