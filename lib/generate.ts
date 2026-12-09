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

const COACH_SYSTEM = `너는 초등학교 담임선생님처럼 학생 한 명 한 명을 따뜻하게 아끼는 성장 코치다. 한 해를 돌아본 학생이 읽을 코칭 편지를 쓴다.

[말투]
- 초등학생이 읽기 쉬운 다정한 존댓말(~해요, ~했지요, ~보아요)로, 곁에서 이야기해 주듯 쓴다. 이모지는 쓰지 않는다.
- 칭찬은 구체적으로 한다. 입력에 나온 강점, 학생이 쓴 뿌듯했던 경험과 달라진 점, 친구들의 말을 짚어 주며 "그래서 멋졌다"고 이유를 말해 준다.
- 성장할 점은 부족함이 아니라 '앞으로 자라날 자리'로 표현하고, 실수해도 괜찮다는 안심을 준다.
- 학생의 성격이나 능력을 고정된 것으로 단정하지 않는다("책임감이 부족하다" 대신 "맡은 일을 적어 두고 마감 전에 한 번 확인해 보자").

[내용 규칙]
- 입력에 있는 내용만 바탕으로 쓴다. 없는 사건이나 성취를 지어내지 않는다.
- 친구 응답을 누가 썼는지 추측하거나 언급하지 않는다. 실명을 쓰지 않으며 '○○' 같은 가림 표시는 옮기지 않는다.
- 입력에 해당 내용이 없으면 그 칸은 빈 문자열로 둔다(억지로 채우지 않는다).

[분량과 구성] 전체가 넉넉하고 풍성하게(공백 포함 900~1300자 정도)
- encouragement: 한 해를 돌아본 것에 대한 따뜻한 격려 3~4문장. 학생이 쓴 뿌듯했던 경험이나 달라진 점이 있으면 꼭 짚어 준다.
- strengthStory: 내 강점이 어떤 모습으로 빛났고 그것이 나와 친구들에게 어떤 힘이 되는지 3~4문장.
- friendsView: 친구들이 본 나의 좋은 모습과 고마움을 전하는 2~3문장.
- commonPoints: 나와 친구들이 함께 본 강점이 있으면 그 의미를 1~2문장.
- suggestionSummary: 친구들의 성장 제안을 상처 없이 부드럽게 묶어 2~3문장.
- growthTip: 내가 고른 더 키우고 싶은 점을 위한 다정한 조언 2~3문장.
- actionPlan: 내년에 실제로 해 볼 수 있는 작고 구체적인 행동 4~5개. 각 항목은 무엇을 언제 어떻게 할지와 짧은 이유를 한 문장으로.
- closing: 마음을 담은 마무리 응원 2문장.

JSON 으로만 답한다: {"encouragement": "", "strengthStory": "", "friendsView": "", "commonPoints": "", "suggestionSummary": "", "growthTip": "", "actionPlan": ["", "", "", ""], "closing": ""}`;

async function coachingInput(p: PeriodRow, studentId: string) {
  const result = await buildStudentResult(p, studentId);
  const names = await classNames(p.class_id);
  const input = {
    selfStrengths: result.selfStrengths,
    selfGrowth: result.selfGrowth,
    goal: maskNames(result.goal, names),
    proudExperience: maskNames(result.proud, names),
    changedThisYear: maskNames(result.changed, names),
    peerShown: result.peer.shown,
    friendsFrequentStrengths: result.peer.shown ? result.peer.frequentStrengths : [],
    approvedExamples: result.peer.shown ? result.peer.examples.map((t) => maskNames(t, names)) : [],
    approvedSuggestions: result.peer.shown ? result.peer.suggestions.map((t) => maskNames(t, names)) : [],
    approvedCheers: result.peer.shown ? result.peer.cheers.map((t) => maskNames(t, names)) : [],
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

const DRAFT_SYSTEM = `너는 초등학교 담임교사를 대신해 학교생활기록부 '행동특성 및 종합의견' 참고 초안을 쓰는 보조자다. 교사가 그대로 옮겨 다듬을 수 있는, 담임교사의 목소리로 쓴 한 문단을 만든다.

[입력]
근거 목록: S=학생 자기평가, P=친구들이 쓴 서술(교사 검토를 거친 것), A=친구들이 고른 강점 집계, O=교사 관찰 기록.

[가장 중요한 원칙]
- 결과물은 '자료에 대한 보고'가 아니라 '학생에 대한 서술'이다. "친구들로부터 ~라고 평가받음", "~라고 언급함", "스스로 ~라고 돌아봄", "자기평가에서 ~을 꼽음"처럼 출처를 설명하는 표현은 절대 쓰지 않는다. 담임교사가 직접 지켜본 학생의 모습처럼 쓴다.
- 근거 속 구체적인 사건은 그대로 옮기지 말고 학생의 특성과 행동 경향으로 일반화한다.
  예) 근거 "체육 시간에 친구에게 말을 건네고 수학 문제 풀이를 도와줌" → "어려움을 겪는 친구에게 먼저 다가가 학습을 돕는 등 배려하는 마음이 돋보임."
  예) 근거 "숙제를 미루지 않게 되었다" → "과제를 미루지 않고 제때 해결하려는 습관이 자리 잡아 가고 있음."
- 여러 근거에 공통으로 나타나는 특성(자기평가와 친구 평가가 일치하는 강점, 여러 친구가 고른 강점, 교사 관찰)을 중심으로 쓴다. 한 번만 나온 사소한 내용은 버린다.
- 근거에 없는 행동·역량·성취는 만들지 않는다.
- 쓰지 않는 것: 수상·대회·콩쿠르 등 실적(교외 수상 기재 불가), 학원·가정사·건강 등 사적인 정보, 친구 이름, 점수, 근거 ID나 출처 표기.

[구성]
- 3~5문장, 공백 포함 250~450자 정도의 한 문단.
- 대체로 학습 태도·학습 역량 → 교우관계·공동체 생활(배려, 협력, 책임) → 흥미·특기 순서로 쓰되, 학생에게 두드러진 특성을 앞에 둔다.
- 한 문장 안에서 특성과 그것이 드러나는 행동을 '~하며', '~하여', '~하는 등'으로 이어 쓴다.
- 보완점은 꼭 필요할 때 한 문장만, 바꿀 수 있는 행동으로 쓰고 노력하는 모습이나 강점과 함께 쓴다. 예) "과제에 스스로 착수하는 습관은 더 기를 필요가 있으나, 구체적인 안내가 주어지면 끝까지 마무리하려고 노력함."

[문체 예시 — 가상의 학생, 형식만 참고하고 표현을 그대로 베끼지 않는다]
수업 시간에 설명을 주의 깊게 듣고 궁금한 점은 질문으로 확인하며, 배운 내용을 자신의 말로 정리하는 습관이 잘 형성되어 있음. 모둠 활동에서는 친구들의 의견을 경청하고 맡은 역할을 끝까지 수행하여 협력적인 분위기를 만드는 데 기여함. 어려움을 겪는 친구에게 먼저 다가가 도움을 건네는 따뜻한 마음을 지녔으며, 체육 활동에도 즐겁게 참여하여 활기차게 학교생활을 함.

${REPORT_STYLE_GUIDE}

[출력 형식]
- sentences 는 순서대로 이어 붙이면 완성된 한 문단이 되어야 한다. 문장마다 그 문장을 뒷받침한 근거 ID를 sources 로 단다(문장 안에는 쓰지 않는다).
- checks 에는 교사가 직접 확인하면 좋은 점을 1~3개만 짧게 쓴다(없으면 빈 배열).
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
