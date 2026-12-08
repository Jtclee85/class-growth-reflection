import { q } from "./db";
import { aiJson, maskNames, type AiConfig } from "./ai";
import type { PeriodRow } from "./authz";
import { buildEvidence, buildStudentResult, ruleCoaching, ruleDraft, sanitizeCoaching, sanitizeDraft } from "./results";

async function classNames(classId: string) {
  return (await q<{ name: string }>(`SELECT name FROM students WHERE class_id = $1`, [classId])).map((r) => r.name);
}

const COACH_SYSTEM = `너는 초등학교 담임교사를 돕는 성장 코치다. 학생이 읽을 짧은 한국어 코칭을 쓴다.
규칙:
- 학생의 성격이나 능력을 고정된 것으로 단정하지 않는다("책임감이 부족하다" 대신 "맡은 일을 기록하고 마감 전에 확인해 보자").
- 내년에 실제로 할 수 있는 작고 구체적인 행동을 제안한다.
- 친구 응답의 작성자를 추측하거나 언급하지 않는다. 실명을 쓰지 않는다.
- 초등학생이 이해할 수 있는 쉬운 존댓말 문장으로 쓴다. 이모지는 쓰지 않는다.
JSON 형식: {"encouragement": "격려 2~3문장", "suggestionSummary": "친구 성장 제안 요약 1~2문장(없으면 빈 문자열)", "commonPoints": "자기평가와 친구 평가의 공통점 1문장(없으면 빈 문자열)", "actionPlan": ["작은 행동 1", "작은 행동 2", "작은 행동 3"]}`;

export async function generateCoaching(p: PeriodRow, studentId: string, ai: AiConfig | null) {
  const result = await buildStudentResult(p, studentId);
  const names = await classNames(p.class_id);
  const input = {
    selfStrengths: result.selfStrengths,
    selfGrowth: result.selfGrowth,
    goal: maskNames(result.goal, names),
    peerShown: result.peer.shown,
    friendsFrequentStrengths: result.peer.shown ? result.peer.frequentStrengths : [],
    approvedExamples: result.peer.shown ? result.peer.examples.map((t) => maskNames(t, names)) : [],
    approvedSuggestions: result.peer.shown ? result.peer.suggestions.map((t) => maskNames(t, names)) : [],
    common: result.common,
  };
  const scope = {
    self_submitted: result.selfStrengths.length > 0,
    approved_peer_texts: input.approvedExamples.length + input.approvedSuggestions.length,
    names_masked: true,
    evaluator_info_sent: false,
    unreviewed_peer_text_sent: false,
  };
  let coaching = null;
  let meta: { provider: string; model: string } | null = null;
  let error: string | null = null;
  if (ai) {
    try {
      const r = await aiJson(ai, COACH_SYSTEM, JSON.stringify(input));
      coaching = sanitizeCoaching(r.data);
      meta = r.meta;
      if (!coaching) error = "AI 응답 형식이 맞지 않아 규칙 기반 코칭으로 대체했습니다.";
    } catch (e) {
      error = `${(e as Error).message} 규칙 기반 코칭으로 대체했습니다.`;
    }
  }
  const source = coaching ? "ai" : "rule";
  coaching ??= ruleCoaching(result);
  await q(
    `INSERT INTO student_results (period_id, student_id, coaching, coaching_source, ai_provider, ai_model, input_scope, generated_at, last_error)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8)
     ON CONFLICT (period_id, student_id) DO UPDATE SET coaching = EXCLUDED.coaching, coaching_source = EXCLUDED.coaching_source,
       ai_provider = EXCLUDED.ai_provider, ai_model = EXCLUDED.ai_model, input_scope = EXCLUDED.input_scope,
       generated_at = now(), last_error = EXCLUDED.last_error`,
    [p.id, studentId, JSON.stringify(coaching), source, meta?.provider ?? null, meta?.model ?? null, JSON.stringify(scope), error],
  );
  return { source, error };
}

const DRAFT_SYSTEM = `너는 초등학교 교사의 학교생활기록부 '행동특성 및 종합의견' 작성을 돕는 보조자다. 교사가 검토·수정할 참고 초안만 만든다.
규칙:
- 제공된 근거 목록(S=자기평가, P=동료평가 서술, A=동료평가 집계, O=교사 관찰)에 있는 내용만 사용한다. 새로운 사실을 만들지 않는다.
- 모든 문장에 근거 ID를 sources 로 단다. 근거가 없는 문장은 쓰지 않는다.
- 자기평가(S)나 동료평가(P, A)만으로 사실을 확정하지 않는다. 교사 관찰(O)이 없는 내용은 "~라고 스스로 평가함", "친구들이 ~라고 언급함"처럼 출처를 드러내거나 checks 로 보낸다.
- 성격을 단정하지 않고 관찰 가능한 행동과 변화로 쓴다. 학생 실명과 평가자 정보를 쓰지 않는다.
- 문장은 생활기록부 문체(~함, ~임)로 짧게 쓴다.
- 근거가 부족한 영역은 문장을 만들지 말고 checks 에 "추가 관찰 필요: 무엇을 관찰하면 되는지"를 적는다.
JSON 형식: {"sentences": [{"text": "...", "kind": "strength|growth|general", "sources": ["O1", "A2"]}], "checks": ["..."]}`;

export async function generateDraft(p: PeriodRow, studentId: string, ai: AiConfig | null) {
  const ev = await buildEvidence(p, studentId);
  const names = await classNames(p.class_id);
  const scope = {
    self_items: ev.items.filter((i) => i.kind === "self").length,
    peer_items: ev.items.filter((i) => i.kind === "peer").length,
    peer_aggregates: ev.items.filter((i) => i.kind === "peer_agg").length,
    observations: ev.observationCount,
    names_masked: true,
    evaluator_info_sent: false,
  };
  let draft = null;
  let meta: { provider: string; model: string } | null = null;
  let error: string | null = null;
  if (ai && ev.items.length) {
    try {
      const payload = ev.items.map((i) => ({ id: i.id, text: maskNames(i.text, names) }));
      const r = await aiJson(ai, DRAFT_SYSTEM, JSON.stringify({ evidence: payload }));
      draft = sanitizeDraft(r.data, ev);
      meta = r.meta;
    } catch (e) {
      error = `${(e as Error).message} 규칙 기반 초안으로 대체했습니다.`;
    }
  }
  const source = draft ? "ai" : "rule";
  draft ??= ruleDraft(ev);
  await q(
    `INSERT INTO teacher_reports (period_id, student_id, evidence, draft, draft_source, ai_provider, ai_model, input_scope, generated_at, last_error, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now(), $9, now())
     ON CONFLICT (period_id, student_id) DO UPDATE SET evidence = EXCLUDED.evidence, draft = EXCLUDED.draft,
       draft_source = EXCLUDED.draft_source, ai_provider = EXCLUDED.ai_provider, ai_model = EXCLUDED.ai_model,
       input_scope = EXCLUDED.input_scope, generated_at = now(), last_error = EXCLUDED.last_error, updated_at = now()`,
    [p.id, studentId, JSON.stringify(ev.items), JSON.stringify(draft), source, meta?.provider ?? null, meta?.model ?? null, JSON.stringify(scope), error],
  );
  return { source, error };
}
