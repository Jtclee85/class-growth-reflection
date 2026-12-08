import { z } from "zod";

// 기존 설문(나의 강점과 약점 살펴보기)의 15개 항목을 바탕으로, 학생이 이해하기 쉬운 묶음으로 나눴다.
export const DEFAULT_TRAITS: Trait[] = [
  { key: "focus", group: "배움", label: "수업 집중", description: "수업 시간에 집중하고 과제를 끝까지 해요." },
  { key: "selfdirected", group: "배움", label: "스스로 공부하기", description: "목표를 세우고 필요한 것을 찾아 공부해요." },
  { key: "curiosity", group: "배움", label: "궁금해하고 탐구하기", description: "새로운 것을 알고 싶어 질문하고 찾아봐요." },
  { key: "creativity", group: "배움", label: "새로운 생각", description: "새로운 아이디어로 문제를 풀어 봐요." },
  { key: "challenge", group: "배움", label: "도전하기", description: "어려운 일도 먼저 해 보려고 해요." },
  { key: "habits", group: "생활", label: "생활 습관", description: "시간을 지키고 규칙적으로 생활해요." },
  { key: "diligence", group: "생활", label: "꾸준함", description: "맡은 일을 꾸준히 노력해서 해내요." },
  { key: "responsibility", group: "생활", label: "책임감", description: "내 역할을 끝까지 챙겨요." },
  { key: "fairness", group: "생활", label: "바른 판단", description: "옳은 것을 생각하고 바르게 행동해요." },
  { key: "empathy", group: "관계", label: "공감과 배려", description: "친구의 마음을 이해하고 배려해요." },
  { key: "friendship", group: "관계", label: "친구 관계", description: "친구들과 사이좋게 지내요." },
  { key: "teamwork", group: "관계", label: "협동", description: "함께하는 일에서 서로 돕고 맞춰 가요." },
  { key: "sports", group: "표현", label: "운동과 신체 활동", description: "몸을 움직이는 활동에 즐겁게 참여해요." },
  { key: "music", group: "표현", label: "음악 활동", description: "노래나 악기로 생각과 느낌을 표현해요." },
  { key: "art", group: "표현", label: "미술과 만들기", description: "색과 재료로 작품을 만들고 표현해요." },
];

export type Trait = { key: string; group: string; label: string; description: string };
export type TextItem = {
  key: string;
  label: string;
  hint: string;
  example: string;
  required: boolean;
  minLength: number;
  maxLength: number;
};

export type SurveyConfig = {
  traits: Trait[];
  self: {
    strengthMin: number;
    strengthMax: number;
    growthMin: number;
    growthMax: number;
    scoreMax: number;
    sceneRequired: boolean;
    sceneMinLength: number;
    sceneMaxLength: number;
    texts: TextItem[];
  };
  peer: {
    strengthMin: number;
    strengthMax: number;
    texts: TextItem[];
  };
};

export const DEFAULT_CONFIG: SurveyConfig = {
  traits: DEFAULT_TRAITS,
  self: {
    strengthMin: 3,
    strengthMax: 5,
    growthMin: 1,
    growthMax: 3,
    scoreMax: 5,
    sceneRequired: true,
    sceneMinLength: 10,
    sceneMaxLength: 300,
    texts: [
      { key: "proud", label: "올해 뿌듯했던 경험", hint: "언제, 무엇을 했는지 적어 보세요.", example: "예) 2학기 모둠 발표에서 자료 조사를 맡아 끝까지 정리했다.", required: true, minLength: 15, maxLength: 500 },
      { key: "changed", label: "작년과 비교해 달라진 점", hint: "행동이 어떻게 바뀌었는지 적어 보세요.", example: "예) 예전에는 숙제를 미뤘는데, 요즘은 집에 오면 먼저 확인한다.", required: true, minLength: 15, maxLength: 500 },
      { key: "goal", label: "내년에 해 보고 싶은 행동", hint: "작게, 자주 할 수 있는 행동으로 적어 보세요.", example: "예) 수업이 끝나면 알림장에 할 일을 한 줄씩 적는다.", required: true, minLength: 10, maxLength: 300 },
      { key: "free", label: "더 하고 싶은 말", hint: "선생님께 전하고 싶은 말이 있으면 적어 주세요.", example: "", required: false, minLength: 0, maxLength: 800 },
    ],
  },
  peer: {
    strengthMin: 1,
    strengthMax: 3,
    texts: [
      { key: "behavior", label: "그 강점이 보였던 장면", hint: "친구가 실제로 한 행동을 적어 주세요. 성격을 판단하는 말은 빼 주세요.", example: "예) 체육 시간에 공을 못 받은 친구에게 다시 해 보자고 말해 주었다.", required: true, minLength: 15, maxLength: 400 },
      { key: "thanks", label: "함께 지내며 고마웠던 점", hint: "", example: "예) 준비물을 잊었을 때 같이 쓰자고 해 주었다.", required: false, minLength: 0, maxLength: 300 },
      { key: "suggestion", label: "내년에 더 성장하도록 돕는 제안", hint: "‘이렇게 해 보면 좋겠어’처럼 행동으로 적어 주세요.", example: "예) 모둠 활동 때 자기 생각도 한 번 더 말해 주면 좋겠다.", required: true, minLength: 10, maxLength: 300 },
      { key: "cheer", label: "짧은 응원 한마디", hint: "", example: "예) 내년에도 지금처럼 즐겁게 지내자!", required: false, minLength: 0, maxLength: 100 },
    ],
  },
};

/** 고정 운영값: 동료평가는 배정 방식, 한 명당 친구 5명(인원이 적으면 자동 축소), 결과 공개는 승인 응답 3개 이상, 제출 후 수정 불가 */
export const FIXED_PERIOD = {
  peer_mode: "assigned" as const,
  peers_per_student: 5,
  min_peer_responses: 3,
  allow_edit_after_submit: false,
};

// ---------- 설정 검증 (고정 설문 자체 점검용) ----------

const textItemSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/),
  label: z.string().trim().min(1).max(60),
  hint: z.string().trim().max(120),
  example: z.string().trim().max(200),
  required: z.boolean(),
  minLength: z.number().int().min(0).max(500),
  maxLength: z.number().int().min(20).max(2000),
});

export const configSchema = z
  .object({
    traits: z
      .array(
        z.object({
          key: z.string().regex(/^[a-z0-9_]{1,30}$/),
          group: z.string().trim().min(1).max(20),
          label: z.string().trim().min(1).max(30),
          description: z.string().trim().max(120),
        }),
      )
      .min(4)
      .max(30),
    self: z.object({
      strengthMin: z.number().int().min(1).max(10),
      strengthMax: z.number().int().min(1).max(10),
      growthMin: z.number().int().min(1).max(10),
      growthMax: z.number().int().min(1).max(10),
      scoreMax: z.union([z.literal(5), z.literal(10)]),
      sceneRequired: z.boolean(),
      sceneMinLength: z.number().int().min(0).max(200),
      sceneMaxLength: z.number().int().min(50).max(1000),
      texts: z.array(textItemSchema).min(1).max(8),
    }),
    peer: z.object({
      strengthMin: z.number().int().min(0).max(5),
      strengthMax: z.number().int().min(1).max(5),
      texts: z.array(textItemSchema).min(1).max(8),
    }),
  })
  .superRefine((c, ctx) => {
    if (c.self.strengthMin > c.self.strengthMax) ctx.addIssue({ code: "custom", path: ["self", "strengthMin"], message: "최소 개수가 최대보다 큽니다." });
    if (c.self.growthMin > c.self.growthMax) ctx.addIssue({ code: "custom", path: ["self", "growthMin"], message: "최소 개수가 최대보다 큽니다." });
    if (c.peer.strengthMin > c.peer.strengthMax) ctx.addIssue({ code: "custom", path: ["peer", "strengthMin"], message: "최소 개수가 최대보다 큽니다." });
    if (c.self.strengthMax > c.traits.length) ctx.addIssue({ code: "custom", path: ["self", "strengthMax"], message: "항목 수보다 많이 고를 수 없습니다." });
    const keys = new Set(c.traits.map((t) => t.key));
    if (keys.size !== c.traits.length) ctx.addIssue({ code: "custom", path: ["traits"], message: "항목 키가 중복됩니다." });
    for (const part of ["self", "peer"] as const) {
      const tk = c[part].texts.map((t) => t.key);
      if (new Set(tk).size !== tk.length) ctx.addIssue({ code: "custom", path: [part, "texts"], message: "문항 키가 중복됩니다." });
      c[part].texts.forEach((t, i) => {
        if (t.minLength > t.maxLength) ctx.addIssue({ code: "custom", path: [part, "texts", i], message: "최소 글자 수가 최대보다 큽니다." });
      });
    }
  });

// ---------- 학생 응답 ----------

export type SelfAnswers = {
  strengths: { trait: string; score: number | null; scene: string }[];
  growth: { trait: string; score: number | null; scene: string }[];
  texts: Record<string, string>;
};

export type PeerAnswers = {
  strengths: string[];
  texts: Record<string, string>;
};

const clean = (s: string) => s.normalize("NFC").replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

const choice = z.object({
  trait: z.string().max(40),
  score: z.number().int().min(1).max(10).nullable(),
  scene: z.string().max(2000),
});

const selfShape = z.object({
  strengths: z.array(choice).max(10),
  growth: z.array(choice).max(10),
  texts: z.record(z.string(), z.string().max(4000)),
});

const peerShape = z.object({
  strengths: z.array(z.string().max(40)).max(10),
  texts: z.record(z.string(), z.string().max(4000)),
});

export type Problem = { field: string; message: string };

/** 임시 저장: 형식과 최대 길이만 확인. 제출: 개수·필수·최소 길이까지 확인. */
export function checkSelf(cfg: SurveyConfig, raw: unknown, mode: "draft" | "submit"): { answers: SelfAnswers; problems: Problem[] } {
  const parsed = selfShape.parse(raw);
  const traitKeys = new Set(cfg.traits.map((t) => t.key));
  const problems: Problem[] = [];
  const normChoices = (list: z.infer<typeof choice>[], max: number) => {
    const seen = new Set<string>();
    return list
      .filter((c) => traitKeys.has(c.trait) && !seen.has(c.trait) && seen.add(c.trait))
      .slice(0, max)
      .map((c) => ({
        trait: c.trait,
        score: c.score === null ? null : Math.min(c.score, cfg.self.scoreMax),
        scene: clean(c.scene).slice(0, cfg.self.sceneMaxLength),
      }));
  };
  const answers: SelfAnswers = {
    strengths: normChoices(parsed.strengths, cfg.self.strengthMax),
    growth: normChoices(parsed.growth, cfg.self.growthMax),
    texts: {},
  };
  const overlap = answers.strengths.filter((s) => answers.growth.some((g) => g.trait === s.trait));
  if (overlap.length) problems.push({ field: "growth", message: "같은 항목을 강점과 성장할 점에 함께 고를 수 없어요." });
  for (const t of cfg.self.texts) answers.texts[t.key] = clean(parsed.texts[t.key] ?? "").slice(0, t.maxLength);

  if (mode === "submit") {
    const { self } = cfg;
    if (answers.strengths.length < self.strengthMin) problems.push({ field: "strengths", message: `강점을 ${self.strengthMin}개 이상 골라 주세요.` });
    if (answers.growth.length < self.growthMin) problems.push({ field: "growth", message: `성장할 점을 ${self.growthMin}개 이상 골라 주세요.` });
    for (const [part, list] of [["strengths", answers.strengths], ["growth", answers.growth]] as const) {
      list.forEach((c) => {
        const label = cfg.traits.find((t) => t.key === c.trait)?.label ?? c.trait;
        if (c.score === null) problems.push({ field: `${part}.${c.trait}.score`, message: `‘${label}’ 점수를 골라 주세요.` });
        if (self.sceneRequired && c.scene.length < Math.max(1, self.sceneMinLength))
          problems.push({ field: `${part}.${c.trait}.scene`, message: `‘${label}’ 장면을 ${self.sceneMinLength}자 이상 적어 주세요.` });
      });
    }
    textProblems(cfg.self.texts, answers.texts, problems);
  }
  return { answers, problems };
}

export function checkPeer(cfg: SurveyConfig, raw: unknown, mode: "draft" | "submit"): { answers: PeerAnswers; problems: Problem[] } {
  const parsed = peerShape.parse(raw);
  const traitKeys = new Set(cfg.traits.map((t) => t.key));
  const answers: PeerAnswers = {
    strengths: [...new Set(parsed.strengths.filter((k) => traitKeys.has(k)))].slice(0, cfg.peer.strengthMax),
    texts: {},
  };
  for (const t of cfg.peer.texts) answers.texts[t.key] = clean(parsed.texts[t.key] ?? "").slice(0, t.maxLength);
  const problems: Problem[] = [];
  if (mode === "submit") {
    if (answers.strengths.length < cfg.peer.strengthMin) problems.push({ field: "strengths", message: `강점을 ${cfg.peer.strengthMin}개 이상 골라 주세요.` });
    textProblems(cfg.peer.texts, answers.texts, problems);
  }
  return { answers, problems };
}

function textProblems(items: TextItem[], texts: Record<string, string>, problems: Problem[]) {
  for (const t of items) {
    const v = texts[t.key] ?? "";
    if (t.required && v.length === 0) problems.push({ field: `texts.${t.key}`, message: `‘${t.label}’을 적어 주세요.` });
    else if (v.length > 0 && v.length < t.minLength) problems.push({ field: `texts.${t.key}`, message: `‘${t.label}’을 ${t.minLength}자 이상 적어 주세요.` });
  }
}

export function traitLabel(cfg: SurveyConfig, key: string) {
  return cfg.traits.find((t) => t.key === key)?.label ?? key;
}

export const emptySelf = (): SelfAnswers => ({ strengths: [], growth: [], texts: {} });
export const emptyPeer = (): PeerAnswers => ({ strengths: [], texts: {} });
