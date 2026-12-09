// 행동특성 및 종합의견 문체 지침과 점검. 서버(AI 지시문)와 브라우저(교사 편집 화면 점검)에서 함께 쓴다.

export const REPORT_STYLE_GUIDE = `[행동특성 및 종합의견 문체 및 서술 규칙]
초등학교 학교생활기록부 행동특성 및 종합의견에 적합한 문법적·표현적·서술적 특징을 반영하여 문장을 작성한다.

문법적 규칙
- 모든 문장은 '~함.', '~임.', '~있음.', '~보임.', '~돋보임.', '~기대됨.' 등 명사형 종결어미로 마무리한다.
- 학생의 이름, '학생은', '이 학생은' 등의 주어는 특별한 필요가 없는 한 생략한다.
- 현재의 특성은 현재형으로 서술하고, 성장 및 변화 과정은 필요한 경우 과거형으로 서술한다.
- '~하며', '~하여', '~하고', '~으로써', '~하는 등', '~을 바탕으로' 등의 연결 표현을 활용하여 문장을 자연스럽게 구성한다.
- 단순한 단어 나열이 아닌 문법적으로 완결된 서술문으로 작성한다.
- 주술 관계와 목적어·서술어의 호응을 명확하게 유지한다.

표현적 규칙
- 일상적이고 구어적인 표현을 교육적이고 정제된 어휘로 전환한다.
- 성품, 학습 역량, 생활 태도, 공동체 역량을 나타내는 전문적이고 구체적인 어휘를 활용한다.
- 추상적인 칭찬보다는 학생의 실제 행동과 특성이 드러나는 표현을 사용한다.
- '매우', '항상', '누구보다', '모든' 등의 강조 표현을 남용하지 않는다.
- 동일한 어휘, 연결어미, 종결어미가 한 문단에서 반복되지 않도록 한다.
- 지나치게 감상적이거나 상투적이고 과장된 표현을 지양한다.
- 불필요한 피동 표현, 번역투, 중복 수식어 및 장황한 문장을 지양한다.
- 학생의 행동을 직접 서술하는 능동적인 표현을 우선한다.

서술적 규칙
- 학생의 특성과 이를 뒷받침하는 구체적인 행동을 연결하여 서술한다.
- 특성 제시형, 인과 관계형, 근거 제시형, 상황 중심형, 병렬 확장형, 강점 구체화형, 성장 서사형, 대조 서술형 등 다양한 문장 구조를 활용한다.
- 성품, 교우관계, 공동체 생활, 학습 역량, 학습 태도, 흥미와 특기, 성장 과정 등을 학생의 특성에 맞게 유기적으로 구성한다.
- 모든 영역을 기계적으로 나열하지 않고 학생의 고유한 특성이 부각되도록 서술 비중과 순서를 조정한다.
- 유사한 의미의 특성은 하나의 문장으로 통합하여 의미 중복을 방지한다.
- 문장마다 서로 다른 정보를 담도록 구성한다.
- 특성에 대한 평가와 그 근거가 자연스럽게 연결되도록 한다.
- 성장 과정은 이전 모습, 노력 또는 실천, 현재의 변화가 드러나도록 서술한다.
- 보완점은 인격적 결함이 아닌 변화 가능한 행동 및 학습 태도를 중심으로 서술한다.
- 발전 가능성은 학생의 현재 강점이나 구체적인 실천 방향과 연결하여 서술한다.

문체상 금지 사항
- 존댓말 종결어미 사용
- 학생 이름 및 인칭 주어의 불필요한 반복
- 형용사와 칭찬 표현의 단순 나열
- 동일한 종결어미의 연속적인 반복
- 근거 없는 최상급 및 과장 표현
- 다른 학생과의 비교 및 서열화
- 학생의 인격을 규정하는 부정적 표현
- 의미가 중복되는 문장
- 모든 학생에게 동일한 문장 구조 적용
- 근거 없이 관용적으로 삽입하는 발전 기대 문장
- 관찰되지 않은 행동이나 역량의 임의 추가

최종 문장은 객관적이고 정제된 교육적 문체를 유지하면서도 담임교사가 학생을 세심하게 관찰하고 이해하고 있다는 느낌이 드러나도록 작성한다.`;

export type StyleIssue = { code: string; message: string; sentence?: number };

/** 문장 나누기: 마침표·물음표·느낌표 뒤 공백 기준 */
export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 문장의 마지막 어절(마침표 제외) */
function lastWord(s: string): string {
  const w = s.replace(/[.!?\s"'”’)]+$/, "").split(/\s+/).pop() ?? "";
  return w;
}

/** 종결 형태(반복 점검용): 마지막 글자 1~2자 */
function endingKey(s: string): string {
  const w = lastWord(s);
  return w.slice(-1);
}

const POLITE = /(요|니다|세요|어요|아요|해요|예요|이에요)$/;
const PLAIN = /(다|라|자|냐|까)$/;
const HANGUL_SYLLABLE = /[가-힣]$/;

function hasNounEnding(word: string): boolean {
  if (!word) return false;
  // '~ㅁ' 받침으로 끝나는 명사형 종결(예: 함, 임, 보임, 돋보임, 기대됨, 있음, 해냄, 늘어남)
  const ch = word.slice(-1);
  if (!HANGUL_SYLLABLE.test(ch)) return false;
  const code = ch.charCodeAt(0) - 0xac00;
  return code % 28 === 16 || code % 28 === 10; // 받침 ㅁ, ㄻ(예: 이끎, 삶)
}

const EMPHASIS = ["매우", "항상", "누구보다", "모든", "늘", "언제나", "정말", "너무", "아주"];
const COMPARE = /(다른 (친구|학생)들?보다|반에서 (가장|제일)|학급에서 (가장|제일)|누구보다도?|최고의|으뜸|1등)/;
const SUBJECT = /(^|\s)(이 학생은|본 학생은|학생은|해당 학생은|그는|그녀는)/;
const SUPERLATIVE = /(가장|최고|완벽|탁월하게 뛰어|흠잡을 데)/;
const NEGATIVE_PERSON = /(게으름|게으른|이기적|산만한 아이|버릇없|성격이 (나쁨|급함)|문제아|고집이 셈)/;
const META = /(언급함|평가받음|평가를 받음|돌아봄|꼽음|꼽았|스스로 평가|자기평가|동료평가|친구들이 말함)/;
const AWARD = /(대상|금상|은상|동상|최우수상|우수상|장려상|수상|콩쿠르|경시대회|대회에서)/;
const CLICHE = /(앞으로가 (더욱 )?기대되는 학생|무한한 가능성|귀감이 됨|모범이 되는 학생임|장래가 촉망)/;

/** 문체 점검. names 를 주면 학생 실명 사용도 확인한다. */
export function checkReportStyle(text: string, names: string[] = []): StyleIssue[] {
  const issues: StyleIssue[] = [];
  const sents = splitSentences(text);
  sents.forEach((s, i) => {
    const n = i + 1;
    const w = lastWord(s);
    if (POLITE.test(w)) issues.push({ code: "polite", sentence: n, message: `${n}번째 문장: 존댓말 종결(‘…${w.slice(-3)}’)은 쓰지 않음. ‘~함.’, ‘~임.’처럼 끝맺기` });
    else if (PLAIN.test(w)) issues.push({ code: "plain", sentence: n, message: `${n}번째 문장: ‘…${w.slice(-3)}’로 끝남. 명사형 종결(‘~함.’, ‘~보임.’, ‘~있음.’)로 바꾸기` });
    else if (!hasNounEnding(w)) issues.push({ code: "ending", sentence: n, message: `${n}번째 문장: 명사형 종결어미(‘~함.’, ‘~임.’, ‘~있음.’ 등)로 끝나는지 확인` });
    if (SUBJECT.test(s)) issues.push({ code: "subject", sentence: n, message: `${n}번째 문장: ‘학생은’ 같은 주어는 생략` });
    for (const nm of names) if (nm && s.includes(nm)) issues.push({ code: "name", sentence: n, message: `${n}번째 문장: 학생 이름은 쓰지 않음` });
    if (COMPARE.test(s)) issues.push({ code: "compare", sentence: n, message: `${n}번째 문장: 다른 학생과 비교·서열화하는 표현은 빼기` });
    else if (SUPERLATIVE.test(s)) issues.push({ code: "superlative", sentence: n, message: `${n}번째 문장: 최상급·과장 표현은 근거가 있을 때만` });
    if (NEGATIVE_PERSON.test(s)) issues.push({ code: "negative", sentence: n, message: `${n}번째 문장: 인격을 규정하는 부정적 표현 대신 바꿀 수 있는 행동으로 쓰기` });
    if (META.test(s)) issues.push({ code: "meta", sentence: n, message: `${n}번째 문장: ‘친구들이 언급함’, ‘스스로 돌아봄’ 같은 자료 설명 대신 교사가 본 학생의 모습으로 쓰기` });
    if (AWARD.test(s)) issues.push({ code: "award", sentence: n, message: `${n}번째 문장: 수상·대회 실적은 행동특성에 쓰지 않음(교외 수상 기재 불가)` });
    if (CLICHE.test(s)) issues.push({ code: "cliche", sentence: n, message: `${n}번째 문장: 근거 없는 상투적 기대 문장은 빼거나 강점·실천과 연결하기` });
  });
  // 강조 표현 남용: 문단에서 2번 넘게
  const emph = EMPHASIS.reduce((a, e) => a + (text.match(new RegExp(`(^|\\s)${e}(\\s|$)`, "g"))?.length ?? 0), 0);
  if (emph > 2) issues.push({ code: "emphasis", message: `‘매우’, ‘항상’ 같은 강조 표현이 ${emph}번 쓰임. 줄이기` });
  // 같은 종결 형태 3번 연속
  for (let i = 2; i < sents.length; i++) {
    const k = endingKey(sents[i]);
    if (k && k === endingKey(sents[i - 1]) && k === endingKey(sents[i - 2])) {
      issues.push({ code: "repeat_ending", sentence: i + 1, message: `${i - 1}~${i + 1}번째 문장이 모두 ‘…${k}.’로 끝남. 종결어미를 다양하게` });
      break;
    }
  }
  return issues;
}

/** 교사 관찰 등 짧은 메모를 명사형 종결로 다듬는다 (규칙 기반 초안용). */
export function toNounEnding(raw: string): string {
  let s = raw.trim().replace(/[.!?]+$/, "").trim();
  if (!s) return s;
  const rules: [RegExp, string][] = [
    [/했어요$|했습니다$|하였습니다$|했다$|하였다$|해요$|합니다$|한다$|하다$/, "함"],
    [/되었어요$|됐어요$|되었습니다$|되었다$|됐다$|된다$|돼요$|됩니다$/, "됨"],
    [/있었어요$|있었습니다$|있었다$|있어요$|있습니다$|있다$/, "있음"],
    [/없었다$|없어요$|없습니다$|없다$/, "없음"],
    [/보였다$|보인다$|보여요$|보입니다$/, "보임"],
    [/늘었다$|늘었어요$|늘어났다$|늘어났어요$/, "늘어남"],
    [/(이)?었다$|(이)?에요$|입니다$|이다$/, "임"],
  ];
  for (const [re, rep] of rules) if (re.test(s)) { s = s.replace(re, rep); break; }
  return s + ".";
}
