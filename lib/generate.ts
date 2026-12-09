import { q, q1 } from "./db";
import { sha256 } from "./security";
import { allowAttempt, recordAttempt } from "./throttle";
import { aiJson, maskNames, teacherAiConfig, type AiConfig } from "./ai";
import type { PeriodRow } from "./authz";
import { buildEvidence, buildStudentResult, ruleCoaching, ruleDraft, sanitizeCoaching, sanitizeDraft, type Draft } from "./results";
import { REPORT_STYLE_GUIDE, checkReportStyle } from "./report-style";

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

async function coachingInput(p: PeriodRow, studentId: string) {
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
  return { result, input, scope, hash: sha256(JSON.stringify(input)) };
}

/**
 * 코칭 생성. keepExistingOnFail 이면 AI 가 실패했을 때 이미 있는 코칭을 그대로 두고 실패 사유만 남긴다
 * (자동 생성에서 좋은 코칭이 규칙 기반으로 덮이지 않게).
 */
export async function generateCoaching(p: PeriodRow, studentId: string, ai: AiConfig | null, opts: { keepExistingOnFail?: boolean } = {}) {
  const { result, input, scope, hash } = await coachingInput(p, studentId);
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
      error = `${(e as Error).name === "TimeoutError" ? "AI 응답 시간이 초과되었습니다." : (e as Error).message} 규칙 기반 코칭으로 대체했습니다.`;
    }
  }
  if (!coaching && error && opts.keepExistingOnFail) {
    const kept = await q(
      `UPDATE student_results SET last_error = $3 WHERE period_id = $1 AND student_id = $2 AND coaching IS NOT NULL RETURNING 1`,
      [p.id, studentId, error.replace("규칙 기반 코칭으로 대체했습니다.", "기존 코칭을 유지했습니다.")],
    );
    if (kept.length) return { source: "kept", error };
  }
  const source = coaching ? "ai" : "rule";
  coaching ??= ruleCoaching(result);
  await q(
    `INSERT INTO student_results (period_id, student_id, coaching, coaching_source, ai_provider, ai_model, input_scope, generated_at, last_error, input_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8, $9)
     ON CONFLICT (period_id, student_id) DO UPDATE SET coaching = EXCLUDED.coaching, coaching_source = EXCLUDED.coaching_source,
       ai_provider = EXCLUDED.ai_provider, ai_model = EXCLUDED.ai_model, input_scope = EXCLUDED.input_scope,
       generated_at = now(), last_error = EXCLUDED.last_error, input_hash = EXCLUDED.input_hash`,
    [p.id, studentId, JSON.stringify(coaching), source, meta?.provider ?? null, meta?.model ?? null, JSON.stringify(scope), error, hash],
  );
  return { source, error };
}

/**
 * 학생이 결과를 열 때 호출: 코칭이 없거나 입력이 바뀌었을 때만 학급 담당 교사의 키로 만든다.
 * 같은 학생의 AI 호출은 1시간에 3번까지. 실패해도 기존 코칭은 유지한다.
 */
export async function ensureCoaching(p: PeriodRow, studentId: string): Promise<"fresh" | "generated" | "throttled"> {
  const row = await q1<{ input_hash: string | null; coaching_source: string | null; has: boolean }>(
    `SELECT input_hash, coaching_source, coaching IS NOT NULL AS has FROM student_results WHERE period_id = $1 AND student_id = $2`,
    [p.id, studentId],
  );
  const owner = await q1<{ teacher_id: string }>(`SELECT teacher_id FROM class_teachers WHERE class_id = $1 AND role = 'owner' LIMIT 1`, [p.class_id]);
  const ai = owner ? await teacherAiConfig(owner.teacher_id) : null;
  const { hash } = await coachingInput(p, studentId);
  if (row?.has && row.input_hash === hash && (row.coaching_source === "ai" || !ai)) return "fresh";
  const bucket = `coach:${studentId}`;
  if (ai && !(await allowAttempt(bucket, 3, 60))) {
    if (row?.has) return "throttled";
    await generateCoaching(p, studentId, null);
    return "generated";
  }
  if (ai) await recordAttempt(bucket);
  await generateCoaching(p, studentId, ai, { keepExistingOnFail: true });
  return "generated";
}

const DRAFT_SYSTEM = `너는 초등학교 담임교사의 학교생활기록부 '행동특성 및 종합의견' 작성을 돕는 보조자다. 교사가 검토·수정할 참고 초안만 만든다.

[근거 사용 규칙]
- 제공된 근거 목록(S=자기평가, P=동료평가 서술, A=동료평가 집계, O=교사 관찰)에 있는 내용만 사용한다. 새로운 사실·행동·역량을 만들지 않는다.
- 모든 문장에 근거 ID를 sources 로 단다. 근거가 없는 문장은 쓰지 않는다.
- 교사 관찰(O)을 문장의 중심 근거로 삼는다. 자기평가(S)나 동료평가(P, A)만 있는 내용은 사실로 단정하지 말고 "~을 자신의 강점으로 꼽음", "친구들로부터 ~한다는 평가를 받음"처럼 출처가 드러나게 쓰거나 checks 로 보낸다.
- 학생 실명과 평가자 정보를 쓰지 않는다. 근거 속 '○○' 같은 가림 표시는 문장에 옮기지 않는다.
- 근거가 부족한 영역은 문장을 만들지 말고 checks 에 "추가 관찰 필요: 무엇을 관찰하면 되는지"를 적는다.

${REPORT_STYLE_GUIDE}

[출력 형식]
- sentences 는 이어 붙이면 그대로 한 문단이 되도록 자연스러운 순서로 쓴다(보통 3~6문장). 문장마다 구조와 종결어미를 다르게 한다.
- 한 문장에 여러 근거를 묶을 수 있다. 의미가 겹치는 근거는 한 문장으로 통합한다.
- JSON 으로만 답한다: {"sentences": [{"text": "...", "kind": "strength|growth|general", "sources": ["O1", "A2"]}], "checks": ["..."]}`;

const DRAFT_REVISE = `아래 초안 문장에서 문체 점검에 걸린 문제를 고쳐라. 근거(sources)와 내용은 그대로 두고 표현만 고친다. 새로운 사실을 더하지 않는다.
${REPORT_STYLE_GUIDE}
같은 JSON 형식으로만 답한다: {"sentences": [{"text": "...", "kind": "...", "sources": ["..."]}], "checks": ["..."]}`;

const draftIssueCount = (d: Draft, names: string[]) => checkReportStyle(d.sentences.map((x) => x.text).join(" "), names).length;

/** 문장별 문체 점검 결과를 붙인다 (교사 화면에 표시) */
function withStyleNotes(d: Draft, names: string[]): Draft {
  return { ...d, sentences: d.sentences.map((x) => ({ ...x, styleNotes: checkReportStyle(x.text, names).map((i) => i.message.replace(/^1번째 문장: /, "")) })) };
}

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
      // 문체 점검에 걸리면 한 번만 고쳐 달라고 하고, 문제가 줄었을 때만 바꾼다
      const before = draftIssueCount(draft, names);
      if (before && draft.sentences.length) {
        const issues = checkReportStyle(draft.sentences.map((x) => x.text).join(" "), names).map((i) => i.message);
        try {
          const r2 = await aiJson(ai, DRAFT_REVISE, JSON.stringify({ evidence: payload, draft, issues }));
          const revised = sanitizeDraft(r2.data, ev);
          if (revised.sentences.length && draftIssueCount(revised, names) < before) draft = revised;
        } catch {
          // 고치기 실패는 무시하고 첫 초안을 쓴다
        }
      }
      draft = withStyleNotes(draft, names);
    } catch (e) {
      error = `${(e as Error).message} 규칙 기반 초안으로 대체했습니다.`;
    }
  }
  const source = draft ? "ai" : "rule";
  draft ??= withStyleNotes(ruleDraft(ev), names);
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
