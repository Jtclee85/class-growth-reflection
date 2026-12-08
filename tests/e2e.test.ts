// HTTP 통합 테스트: 실행 중인 서버(E2E_BASE_URL)와 같은 DB(DATABASE_URL)에 가상 데이터로 실행한다.
// 예) E2E_BASE_URL=http://localhost:3100 DATABASE_URL=postgres://.../growth_test node --import tsx --test tests/e2e.test.ts
// 서버는 TEST_SKIP_AI_KEY_CHECK=true 로 띄운다(가짜 키로 교사 입장. 운영에서는 이 값이 무시됨).
// 비밀번호 입장 테스트용: DEVELOPER_ACCESS_PASSWORD=e2e-test-password, SHARED_OPENAI_API_KEY=sk-fake-shared-e2e-key-9999 (가짜 값)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import pg from "pg";

const BASE = process.env.E2E_BASE_URL;
const skip = !BASE ? "E2E_BASE_URL 미설정" : false;


class Client {
  cookies = new Map<string, string>();
  constructor(public origin = BASE!) {}
  async req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(BASE + path, {
      method,
      redirect: "manual",
      headers: {
        origin: this.origin,
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const [k, ...v] = kv.split("=");
      if (/max-age=0|expires=thu, 01 jan 1970/i.test(c)) this.cookies.delete(k);
      else this.cookies.set(k, v.join("="));
    }
    return res;
  }
  async json(method: string, path: string, body?: unknown) {
    const r = await this.req(method, path, body);
    return { status: r.status, data: (await r.json().catch(() => ({}))) as Record<string, any> };
  }
  async html(path: string) {
    const r = await this.req("GET", path);
    return { status: r.status, text: await r.text() };
  }
}

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const tag = `T${Date.now().toString(36).toUpperCase()}`;
const NAMES = ["가상일", "가상이", "가상삼", "가상사", "가상오", "가상육"].map((n) => `${n}${tag.slice(-3)}`);
const ctx: { classId: string; classCode: string; periodId: string; ids: Map<string, string> } = {
  classId: "", classCode: "", periodId: "", ids: new Map(),
};
const A = new Client();
const B = new Client();
// 가짜 키(실제로 동작하지 않음). 교사 입장 수단이자 AI 실패 상황 재현용.
const KEY_A = `sk-fake-e2e-a-${tag}-aaaa`;
const KEY_B = `sk-fake-e2e-b-${tag}-bbbb`;
const MARK = { unreviewed: `UNREVIEWED_${tag}`, excluded: `EXCLUDED_${tag}`, approved: `APPROVED_${tag}`, edited: `EDITED_${tag}` };

const fullSelf = () => ({
  strengths: [{ trait: "teamwork", score: 5, scene: "모둠 활동에서 역할을 나누자고 먼저 제안했다." }, { trait: "responsibility", score: 4, scene: "청소 당번을 한 번도 빠지지 않고 했다." }, { trait: "curiosity", score: 4, scene: "과학 시간에 궁금한 점을 질문했다." }],
  growth: [{ trait: "habits", score: 2, scene: "아침에 늦게 일어나 지각한 적이 있다." }],
  texts: { proud: "학예회에서 사회를 맡아 끝까지 해냈다. 연습을 많이 했다.", changed: "예전보다 숙제를 먼저 하고 노는 습관이 생겼다.", goal: "알림장에 할 일을 매일 적는다.", free: "=HYPERLINK(\"http://evil.example\",\"x\")" },
});

function student(name: string) {
  return new Client();
}

async function login(c: Client, name: string, number?: number, classCode = ctx.classCode) {
  return c.json("POST", "/api/student/login", { classCode, name, number });
}

before(async () => {
  if (skip) return;
  assert.equal((await A.json("POST", "/api/auth/teacher", { apiKey: KEY_A, className: `시작${tag}` })).status, 201);
  assert.equal((await B.json("POST", "/api/auth/teacher", { apiKey: KEY_B })).status, 201);
});
after(async () => {
  await db.end();
});

test("교사 A: 학급·명단·기간·배정 준비", { skip }, async () => {
  const c = await A.json("POST", "/api/classes", { schoolYear: 2026, name: `가상 6학년 ${tag}` });
  assert.equal(c.status, 201);
  ctx.classId = c.data.id;
  ctx.classCode = (await db.query(`SELECT class_code FROM classes WHERE id = $1`, [ctx.classId])).rows[0].class_code;
  const r = await A.json("POST", `/api/classes/${ctx.classId}/students`, { roster: NAMES.map((n, i) => `${i + 1},${n}`).join("\n") });
  assert.equal(r.status, 201);
  assert.equal(r.data.added, 6);
  for (const row of (await db.query(`SELECT id, name FROM students WHERE class_id = $1`, [ctx.classId])).rows) ctx.ids.set(row.name, row.id);
  const p = await A.json("POST", `/api/classes/${ctx.classId}/periods`, { title: "가상 기간", startsOn: "2026-01-01", endsOn: "2026-12-31" });
  assert.equal(p.status, 201);
  ctx.periodId = p.data.id;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const upd = await A.json("PATCH", `/api/periods/${ctx.periodId}`, { status: "open", startsOn: today, endsOn: today });
  assert.equal(upd.status, 200, JSON.stringify(upd.data));
  const asg = await A.json("POST", `/api/periods/${ctx.periodId}/assignments`, { action: "sync" });
  assert.equal(asg.status, 200);
  assert.equal(asg.data.added, 30, "고정: 한 명당 친구 5명");
  const rows = (await db.query(`SELECT evaluator_id, target_id FROM peer_assignments WHERE period_id = $1 AND active`, [ctx.periodId])).rows;
  assert.ok(rows.every((x) => x.evaluator_id !== x.target_id), "자기 자신 배정 없음");
  const inc = new Map<string, number>();
  rows.forEach((x) => inc.set(x.target_id, (inc.get(x.target_id) ?? 0) + 1));
  assert.deepEqual([...new Set(inc.values())], [5], "모두 5건씩 받음");
  // 설문 설정은 고정: 바꾸려는 값은 무시된다
  const tried = await A.json("PATCH", `/api/periods/${ctx.periodId}`, { peersPerStudent: 1, minPeerResponses: 2, config: { traits: [] } });
  assert.equal(tried.status, 200);
  assert.equal((await db.query(`SELECT peers_per_student FROM evaluation_periods WHERE id = $1`, [ctx.periodId])).rows[0].peers_per_student, 5);
});

test("다른 학급 자료 조회 차단 (교사 B)", { skip }, async () => {
  assert.equal((await B.json("GET", `/api/classes/${ctx.classId}/students`)).status, 404);
  assert.equal((await B.json("PATCH", `/api/periods/${ctx.periodId}`, { resultsReleased: true })).status, 404);
  assert.equal((await B.req("GET", `/api/periods/${ctx.periodId}/export`)).status, 404);
  assert.equal((await B.json("DELETE", `/api/classes/${ctx.classId}/students/${ctx.ids.get(NAMES[0])}`)).status, 404);
  assert.equal((await B.json("PATCH", `/api/classes/${ctx.classId}`, { registrationOpen: false })).status, 404);
  assert.equal((await B.html(`/teacher/classes/${ctx.classId}`)).status, 404);
  assert.equal((await B.html(`/teacher/classes/${ctx.classId}/periods/${ctx.periodId}/export`)).status, 404);
});

test("API 키만으로 교사 시작: 학급 코드 발급, 같은 키로 재입장, 복구 코드, 교차 출처 차단", { skip }, async () => {
  const key = `AIza-fake-e2e-new-${tag}-nnnn`;
  const n = new Client();
  const c = await n.json("POST", "/api/auth/teacher", { apiKey: key, className: `새교사${tag}` });
  assert.equal(c.status, 201);
  assert.match(c.data.classCode, /^[A-Z0-9]{6,10}$/, "학급 코드 즉시 발급");
  assert.match(c.data.recoveryCode, /^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/);
  assert.ok(!JSON.stringify(c.data).includes(key), "응답에 키 원문 없음");
  const st = (await n.json("GET", "/api/teacher/ai-settings")).data;
  assert.equal(st.provider, "gemini", "AIza 로 시작하면 Gemini 로 자동 인식");
  // 같은 키로 다시 들어오면 같은 교사
  const again = new Client();
  const r2 = await again.json("POST", "/api/auth/teacher", { apiKey: key });
  assert.equal(r2.status, 200);
  assert.equal(r2.data.created, false);
  assert.ok((await again.html("/teacher")).text.includes(c.data.classCode));
  // 복구 코드
  assert.equal((await new Client().json("POST", "/api/auth/recovery", { code: "AAAA-BBBB-CCCC-DDDD" })).status, 401);
  const rec = new Client();
  assert.equal((await rec.json("POST", "/api/auth/recovery", { code: c.data.recoveryCode.toLowerCase() })).status, 200);
  assert.ok((await rec.html("/teacher")).text.includes(c.data.classCode));
  // 남의 학급은 못 봄, 남의 키로 바꾸기 불가
  assert.equal((await n.json("GET", `/api/classes/${ctx.classId}/students`)).status, 404);
  assert.equal((await n.json("PUT", "/api/teacher/ai-settings", { apiKey: KEY_A })).status, 409);
  // DB 에 키 원문 없음
  const raw = (await db.query(`SELECT t.key_lookup, s.key_encrypted FROM teachers t JOIN teacher_ai_settings s ON s.teacher_id = t.id JOIN classes c ON c.created_by = t.id WHERE c.id = $1`, [c.data.classId])).rows[0];
  assert.ok(!raw.key_lookup.includes(key) && !raw.key_encrypted.includes(key) && raw.key_encrypted.startsWith("v1:"));
  // 잘못된 입력, 로그인 없이 접근, 교차 출처
  assert.equal((await new Client().json("POST", "/api/auth/teacher", { apiKey: "short" })).status, 400);
  assert.equal((await new Client().json("GET", `/api/classes/${ctx.classId}/students`)).status, 401);
  const evil = new Client("https://evil.example");
  evil.cookies = new Map(A.cookies);
  assert.equal((await evil.json("POST", "/api/classes", { schoolYear: 2026, name: "x" })).status, 403);
  assert.equal((await evil.json("POST", "/api/auth/teacher", { apiKey: key })).status, 403);
  await db.query(`DELETE FROM classes WHERE id = $1`, [c.data.classId]);
});

test("개발자 비밀번호로 시작: 교사마다 별도 계정, 교사 코드로 재입장, 개발자 키 비노출", { skip }, async () => {
  const PW = process.env.E2E_DEV_PASSWORD ?? "e2e-test-password";
  const SHARED = process.env.E2E_SHARED_KEY ?? "sk-fake-shared-e2e-key-9999";
  assert.equal((await new Client().json("POST", "/api/auth/password", { password: "wrong" })).status, 401);
  const p1 = new Client(), p2 = new Client();
  const r1 = await p1.json("POST", "/api/auth/password", { password: PW, className: `비번반1${tag}` });
  const r2 = await p2.json("POST", "/api/auth/password", { password: PW, className: `비번반2${tag}` });
  assert.equal(r1.status, 201);
  assert.equal(r2.status, 201);
  assert.match(r1.data.classCode, /^[A-Z0-9]{6,10}$/);
  assert.notEqual(r1.data.recoveryCode, r2.data.recoveryCode);
  assert.equal((await p2.json("GET", `/api/classes/${r1.data.classId}/students`)).status, 404, "같은 비밀번호여도 남의 학급은 못 봄");
  const st = await p1.json("GET", "/api/teacher/ai-settings");
  assert.equal(st.data.configured, true);
  assert.equal(st.data.shared, true);
  assert.ok(!JSON.stringify(st.data).includes(SHARED) && !JSON.stringify(st.data).includes(SHARED.slice(-4)), "개발자 키 비노출");
  assert.ok(!(await p1.html("/teacher/settings")).text.includes(SHARED.slice(-8)));
  const back = new Client();
  assert.equal((await back.json("POST", "/api/auth/recovery", { code: r1.data.recoveryCode })).status, 200);
  assert.ok((await back.html("/teacher")).text.includes(r1.data.classCode));
  await db.query(`DELETE FROM classes WHERE id = ANY($1)`, [[r1.data.classId, r2.data.classId]]);
});

test("학생 이름으로 입장: 자동 등록, 같은 이름 재입장, 동명이인 번호, 장난 이름 거부, 등록 마감, 제외 학생 차단", { skip }, async () => {
  const c = await A.json("POST", "/api/classes", { schoolYear: 2026, name: `등록시험${tag}` });
  const code = c.data.classCode as string;
  const cid = c.data.id as string;
  assert.equal((await login(new Client(), "가상하나", undefined, "ZZZZZZ")).status, 401, "없는 학급 코드");
  const s1 = new Client();
  assert.equal((await login(s1, "가상 하나", undefined, code.toLowerCase())).status, 200, "처음 들어오면 자동 등록");
  assert.equal((await s1.html("/student/home")).status, 200);
  assert.equal((await login(new Client(), "가상하나", undefined, code)).status, 200, "같은 이름(띄어쓰기 무관)은 같은 학생");
  let list = (await A.json("GET", `/api/classes/${cid}/students`)).data.students;
  assert.equal(list.length, 1);
  assert.equal(list[0].name, "가상 하나");
  for (const bad of ["abc123", "=cmd", "가", "<b>가상</b>"]) assert.equal((await login(new Client(), bad, undefined, code)).status, 400, bad);
  // 동명이인: 교사가 미리 넣어 둔 경우 번호로 구분
  await A.json("POST", `/api/classes/${cid}/students`, { roster: "10,가상동명\n11,가상동명" });
  const amb = await login(new Client(), "가상동명", undefined, code);
  assert.equal(amb.status, 409);
  assert.equal(amb.data.code, "need_number");
  assert.equal((await login(new Client(), "가상동명", 11, code)).status, 200);
  // 등록 마감 후에는 새 이름 불가, 기존 이름은 가능
  assert.equal((await A.json("PATCH", `/api/classes/${cid}`, { registrationOpen: false })).status, 200);
  assert.equal((await login(new Client(), "가상새친구", undefined, code)).status, 403);
  assert.equal((await login(new Client(), "가상하나", undefined, code)).status, 200);
  // 참여 제외된 학생은 입장 불가, 같은 이름으로 새로 등록되지도 않음
  await A.json("PATCH", `/api/classes/${cid}`, { registrationOpen: true });
  list = (await A.json("GET", `/api/classes/${cid}/students`)).data.students;
  const one = list.find((x: { name: string }) => x.name === "가상 하나");
  await A.json("PATCH", `/api/classes/${cid}/students/${one.id}`, { status: "excluded" });
  assert.equal((await login(new Client(), "가상하나", undefined, code)).status, 403);
  assert.equal((await s1.html("/student/home")).status, 307, "제외되면 기존 세션도 끊김");
  // 잘못 등록된 학생 지우기
  assert.equal((await A.json("DELETE", `/api/classes/${cid}/students/${one.id}`)).status, 200);
  assert.equal((await A.json("GET", `/api/classes/${cid}/students`)).data.students.length, 2);
  await db.query(`DELETE FROM classes WHERE id = $1`, [cid]);
});

test("학생 접속 주소에 학급 코드 포함: 코드 입력 없이 이름만", { skip }, async () => {
  const link = `/student?c=${ctx.classCode}`;
  const overview = await A.html(`/teacher/classes/${ctx.classId}`);
  assert.ok(overview.text.includes(link), "교사 화면 주소에 학급 코드");
  assert.ok((await A.html(`/teacher/classes/${ctx.classId}/roster`)).text.includes(link));
  const page = await new Client().html(link);
  assert.ok(page.text.includes("내 이름을 입력하세요") && page.text.includes(ctx.classCode));
  assert.ok(!page.text.includes('id="classCode"'), "코드 입력 칸 없음");
  // 코드 없는 주소·잘못된 코드는 기존처럼 코드 입력 칸
  assert.ok((await new Client().html("/student")).text.includes('id="classCode"'));
  assert.ok((await new Client().html("/student?c=<x>")).text.includes('id="classCode"'));
});

test("학생: 교사 기능 호출 불가, 자기평가 저장·중복 제출 방지", { skip }, async () => {
  const s = new Client();
  assert.equal((await login(s, NAMES[0])).status, 200);
  assert.equal((await s.json("GET", `/api/classes/${ctx.classId}/students`)).status, 401);
  assert.equal((await s.req("GET", `/api/periods/${ctx.periodId}/export`)).status, 401);
  assert.equal((await s.json("PATCH", `/api/periods/${ctx.periodId}`, { resultsReleased: true })).status, 401);
  assert.equal((await s.html(`/teacher/classes/${ctx.classId}`)).status, 307);

  const d1 = await s.json("PUT", "/api/student/self", { action: "save", revision: 0, answers: { strengths: [{ trait: "teamwork", score: 4, scene: "" }], growth: [], texts: {} } });
  assert.equal(d1.status, 200);
  const stale = await s.json("PUT", "/api/student/self", { action: "save", revision: 0, answers: fullSelf() });
  assert.equal(stale.status, 409, "오래된 revision 은 덮어쓰지 못함");
  const incomplete = await s.json("PUT", "/api/student/self", { action: "submit", revision: d1.data.revision, answers: { strengths: [], growth: [], texts: {} } });
  assert.equal(incomplete.status, 422);
  // 동시에 두 번 제출 → 하나만 성공
  const [x, y] = await Promise.all([
    s.json("PUT", "/api/student/self", { action: "submit", revision: d1.data.revision, answers: fullSelf() }),
    s.json("PUT", "/api/student/self", { action: "submit", revision: d1.data.revision, answers: fullSelf() }),
  ]);
  assert.deepEqual([x.status, y.status].sort(), [200, 409]);
  const again = await s.json("PUT", "/api/student/self", { action: "submit", revision: 99, answers: fullSelf() });
  assert.equal(again.status, 409);
  const n = (await db.query(`SELECT count(*)::int AS n, max(status) AS s FROM self_evaluations WHERE period_id = $1 AND student_id = $2`, [ctx.periodId, ctx.ids.get(NAMES[0])])).rows[0];
  assert.deepEqual(n, { n: 1, s: "submitted" });
});

test("학생: 다른 학생의 배정 접근 불가, 동료평가 제출", { skip }, async () => {
  const all = (await db.query(`SELECT a.id, e.name AS ev, t.name AS tg FROM peer_assignments a JOIN students e ON e.id = a.evaluator_id JOIN students t ON t.id = a.target_id WHERE a.period_id = $1 AND a.active`, [ctx.periodId])).rows;
  const s0 = new Client();
  await login(s0, NAMES[0]);
  const others = all.find((a) => a.ev !== NAMES[0])!;
  assert.equal((await s0.json("GET", `/api/student/peers/${others.id}`)).status, 404);
  assert.equal((await s0.json("PUT", `/api/student/peers/${others.id}`, { action: "save", revision: 0, answers: { strengths: [], texts: {} } })).status, 404);
  assert.equal((await s0.html(`/student/peers/${others.id}`)).status, 404);
  // 홈 화면에는 본인 배정만
  const home = await s0.html("/student/home");
  const mine = all.filter((a) => a.ev === NAMES[0]);
  for (const a of mine) assert.ok(home.text.includes(a.id));
  assert.ok(!home.text.includes(others.id) || mine.some((m) => m.id === others.id));

  const sessions = new Map<string, Client>();
  for (const n of NAMES) { const c = new Client(); await login(c, n); sessions.set(n, c); }
  for (const a of all) {
    const target = a.tg as string;
    const behavior = target === NAMES[1]
      ? `${a.ev}가 봤는데 ${MARK.unreviewed} 친구를 도와주었다`
      : `${a.ev}가 봤는데 체육 시간에 친구를 도와주었다 ${MARK.approved}`;
    const r = await sessions.get(a.ev)!.json("PUT", `/api/student/peers/${a.id}`, {
      action: "submit", revision: 0,
      answers: { strengths: ["teamwork", "empathy"], texts: { behavior, thanks: "준비물을 같이 써 주었다", suggestion: "@SUM(1) 발표 때 목소리를 조금 크게 해 보자", cheer: "+화이팅" } },
    });
    assert.equal(r.status, 200, JSON.stringify(r.data));
  }
});

test("결과 공개 전 비공개, 미검토·제외 서술과 평가자 정보 비노출", { skip }, async () => {
  const s2 = new Client();
  await login(s2, NAMES[2]);
  let page = await s2.html("/student/result");
  assert.ok(page.text.includes("아직 결과가 공개되지 않았어요"));

  // 교사 A 검토: NAMES[2] 가 받은 응답 5건 중 2건 원문 공개, 1건 수정 공개, 2건 제외(공개 3건 = 최소 3). NAMES[1] 은 미검토로 둔다.
  const rs = (await db.query(
    `SELECT r.id, r.revision, t.name AS tg FROM peer_responses r JOIN peer_assignments a ON a.id = r.assignment_id JOIN students t ON t.id = a.target_id
     WHERE a.period_id = $1 ORDER BY t.number, r.id`, [ctx.periodId])).rows;
  const for2 = rs.filter((r) => r.tg === NAMES[2]);
  assert.equal(for2.length, 5);
  assert.equal((await A.json("PUT", `/api/periods/${ctx.periodId}/reviews/${for2[0].id}`, { decision: "approved", revision: for2[0].revision })).status, 200);
  assert.equal((await A.json("PUT", `/api/periods/${ctx.periodId}/reviews/${for2[1].id}`, { decision: "edited", revision: for2[1].revision, publicTexts: { behavior: `체육 시간에 친구를 도와주었다 ${MARK.edited}`, thanks: "", suggestion: "발표 때 목소리를 조금 크게 해 보자", cheer: "" } })).status, 200);
  assert.equal((await A.json("PUT", `/api/periods/${ctx.periodId}/reviews/${for2[2].id}`, { decision: "excluded", revision: for2[2].revision })).status, 200);
  assert.equal((await A.json("PUT", `/api/periods/${ctx.periodId}/reviews/${for2[3].id}`, { decision: "approved", revision: for2[3].revision })).status, 200);
  assert.equal((await A.json("PUT", `/api/periods/${ctx.periodId}/reviews/${for2[4].id}`, { decision: "excluded", revision: for2[4].revision })).status, 200);
  // 학생은 검토 API 호출 불가
  assert.equal((await s2.json("PUT", `/api/periods/${ctx.periodId}/reviews/${for2[0].id}`, { decision: "approved", revision: 1 })).status, 401);
  // NAMES[3]..[5] 는 모두 승인
  for (const r of rs.filter((x) => [NAMES[0], NAMES[3], NAMES[4], NAMES[5]].includes(x.tg))) {
    await A.json("PUT", `/api/periods/${ctx.periodId}/reviews/${r.id}`, { decision: "approved", revision: r.revision });
  }
  assert.equal((await A.json("PATCH", `/api/periods/${ctx.periodId}`, { resultsReleased: true })).status, 200);

  page = await s2.html("/student/result");
  assert.ok(page.text.includes(MARK.edited), "수정 공개 문구 표시");
  assert.ok(page.text.includes(MARK.approved) === true, "원문 공개 문구 표시");
  // 평가자 이름이 포함된 원문은 승인된 건(교사가 원문 그대로 승인)만 노출 — 수정본에는 없음
  const evaluatorsOf2 = (await db.query(`SELECT e.name FROM peer_assignments a JOIN students e ON e.id = a.evaluator_id WHERE a.period_id = $1 AND a.target_id = $2`, [ctx.periodId, ctx.ids.get(NAMES[2])])).rows.map((r) => r.name);
  const excludedEvaluator = (await db.query(`SELECT e.name FROM peer_responses r JOIN peer_assignments a ON a.id = r.assignment_id JOIN students e ON e.id = a.evaluator_id WHERE r.id = $1`, [for2[2].id])).rows[0].name;
  assert.ok(!page.text.includes(`${excludedEvaluator}가 봤는데`), "제외된 서술 비노출");
  assert.ok(evaluatorsOf2.length === 5);
  assert.ok(!/evaluator|평가자:/i.test(page.text), "평가자 필드 비노출");
  // 다른 학생 결과 조회 시도: 쿼리스트링으로 다른 ID 를 넣어도 본인 결과만
  const other = await s2.html(`/student/result?studentId=${ctx.ids.get(NAMES[3])}`);
  assert.ok(other.text.includes(NAMES[2]) && !other.text.includes(`${NAMES[3]}의 한 해`));

  // NAMES[1]: 미검토 → 최소 응답 수 미달로 동료 결과 숨김, 미검토 원문 비노출
  const s1 = new Client();
  await login(s1, NAMES[1]);
  const p1 = await s1.html("/student/result");
  assert.ok(!p1.text.includes(MARK.unreviewed), "미검토 서술 비노출");
  assert.ok(p1.text.includes("충분하지 않아"));
});

test("교사별 AI 키: 원문 비반환, 교사마다 따로, 감사 기록에 키 없음", { skip }, async () => {
  const got = await A.json("GET", "/api/teacher/ai-settings");
  assert.equal(got.data.configured, true);
  assert.equal(got.data.provider, "openai");
  assert.equal(got.data.keyHint, "…aaaa");
  assert.ok(!JSON.stringify(got.data).includes(KEY_A), "키 원문 비반환");
  assert.equal((await B.json("GET", "/api/teacher/ai-settings")).data.keyHint, "…bbbb", "교사마다 따로");
  const audits = (await db.query(`SELECT detail::text AS d FROM audit_logs WHERE action IN ('teacher.create', 'ai_key.save', 'teacher.login.key')`)).rows;
  assert.ok(audits.length && audits.every((a: { d: string }) => !a.d.includes(KEY_A) && !a.d.includes(KEY_B)), "감사 기록에 키 없음");
});

test("AI 장애 시에도 설문 저장·코칭·초안은 대체 동작", { skip }, async () => {
  const sid = ctx.ids.get(NAMES[2])!;
  // 교사 A 의 키는 동작하지 않는 가짜 키라 AI 호출이 실패한다
  const c = await A.json("POST", `/api/periods/${ctx.periodId}/students/${sid}/coaching`, { useAi: true });
  assert.equal(c.status, 200);
  assert.equal(c.data.source, "rule");
  assert.ok(c.data.error, "AI 실패 사유 기록");
  // 학생 저장은 계속 가능
  const s4 = new Client();
  await login(s4, NAMES[4]);
  assert.equal((await s4.json("PUT", "/api/student/self", { action: "save", revision: 0, answers: fullSelf() })).status, 200);
  const obs = await A.json("POST", `/api/classes/${ctx.classId}/students/${sid}/observations`, { observedOn: "2026-05-02", context: "과학 모둠 실험", behavior: "기록을 맡아 결과표를 끝까지 정리함", changeNote: "1학기보다 발표 횟수가 늘어남" });
  assert.equal(obs.status, 201);
  // 다른 교사는 관찰 기록 추가 불가
  assert.equal((await B.json("POST", `/api/classes/${ctx.classId}/students/${sid}/observations`, { observedOn: "2026-05-02", context: "x", behavior: "y" })).status, 404);
  const d = await A.json("POST", `/api/periods/${ctx.periodId}/students/${sid}/draft`, { useAi: true });
  assert.equal(d.status, 200);
  const rep = (await db.query(`SELECT draft, draft_source, input_scope, generated_at FROM teacher_reports WHERE period_id = $1 AND student_id = $2`, [ctx.periodId, sid])).rows[0];
  assert.equal(rep.draft_source, "rule");
  assert.ok(rep.draft.sentences.every((x: { sources: string[] }) => x.sources.length > 0));
  assert.equal(rep.input_scope.evaluator_info_sent, false);
  assert.ok(rep.generated_at);
  assert.equal((await A.json("PUT", `/api/periods/${ctx.periodId}/students/${sid}/report`, { finalText: "과학 모둠 실험에서 기록을 맡아 결과표를 끝까지 정리함.", confirmed: true })).status, 200);
  const page = await (async () => { const s = new Client(); await login(s, NAMES[2]); return s.html("/student/result"); })();
  assert.ok(page.text.includes("작은 실천 계획"));
});

test("결과를 열면 코칭 자동 생성: 본인 것만, 실패해도 기존 코칭 유지, 입력 해시 저장, 학생별 호출 제한", { skip }, async () => {
  const sid3 = ctx.ids.get(NAMES[3])!;
  const s3 = new Client();
  await login(s3, NAMES[3]);
  // 교사는 학생 코칭 API 호출 불가
  assert.equal((await A.json("POST", "/api/student/coaching")).status, 401);
  // 코칭이 없던 학생: 가짜 키라 AI 실패 → 규칙 기반으로 바로 생성
  const r1 = await s3.json("POST", "/api/student/coaching");
  assert.equal(r1.status, 200);
  assert.equal(r1.data.status, "generated");
  assert.ok(!JSON.stringify(r1.data).includes("coaching\""), "응답에 코칭 내용·다른 자료 없음");
  let row = (await db.query(`SELECT coaching_source, input_hash, last_error, input_scope FROM student_results WHERE period_id = $1 AND student_id = $2`, [ctx.periodId, sid3])).rows[0];
  assert.equal(row.coaching_source, "rule");
  assert.match(row.input_hash, /^[0-9a-f]{64}$/);
  assert.equal(row.input_scope.unreviewed_peer_text_sent, false);
  assert.ok((await s3.html("/student/result")).text.includes("작은 실천 계획"), "학생 화면에 코칭 표시");
  // 다시 열면 AI 재시도(규칙 기반이므로) → 실패해도 기존 코칭 유지
  assert.equal((await s3.json("POST", "/api/student/coaching")).data.status, "generated");
  row = (await db.query(`SELECT coaching IS NOT NULL AS has, last_error FROM student_results WHERE period_id = $1 AND student_id = $2`, [ctx.periodId, sid3])).rows[0];
  assert.ok(row.has && /기존 코칭을 유지/.test(row.last_error));
  assert.equal((await s3.json("POST", "/api/student/coaching")).data.status, "generated");
  // 1시간에 AI 3번까지 → 4번째는 호출하지 않음
  assert.equal((await s3.json("POST", "/api/student/coaching")).data.status, "throttled");
});

test("엑셀 내보내기: 시트·한글·행 수·평가자 기본 제외·수식 방지·감사 기록", { skip }, async () => {
  const res = await A.req("GET", `/api/periods/${ctx.periodId}/export`);
  assert.equal(res.status, 200);
  const cd = res.headers.get("content-disposition") ?? "";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  assert.ok(decodeURIComponent(cd).includes(`2026_가상6학년${tag}_평가결과_${today}.xlsx`), cd);
  const buf = Buffer.from(await res.arrayBuffer());
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ["안내", "1 학생별 요약", "2 자기평가 원자료", "3 동료평가 원자료", "4 교사 관찰 기록", "5 학생용 결과 및 AI 코칭", "6 행특 참고 초안과 근거"]);
  const rowsOf = (name: string) => wb.getWorksheet(name)!.rowCount - 2;
  assert.equal(rowsOf("1 학생별 요약"), 6);
  assert.equal(rowsOf("2 자기평가 원자료"), 2);
  assert.equal(rowsOf("3 동료평가 원자료"), 30);
  assert.equal(rowsOf("4 교사 관찰 기록"), 1);
  assert.equal(rowsOf("5 학생용 결과 및 AI 코칭"), 6);
  const peer = wb.getWorksheet("3 동료평가 원자료")!;
  const headers = (peer.getRow(2).values as unknown[]).filter(Boolean).map(String);
  assert.ok(!headers.some((h) => h.includes("평가자")), "평가자 열 기본 제외");
  assert.ok(headers.some((h) => h.includes("[원문·교사 전용]")) && headers.some((h) => h.includes("[학생 공개]")));
  assert.equal(wb.getWorksheet("1 학생별 요약")!.getCell(3, 2).value, NAMES[0], "한글 이름");
  let formulas = 0;
  let quoted = 0;
  wb.eachSheet((ws) => ws.eachRow((row) => row.eachCell((cell) => {
    if (cell.formula || (typeof cell.value === "object" && cell.value && "formula" in cell.value)) formulas++;
    if (typeof cell.value === "string" && /^'[=+\-@]/.test(cell.value)) quoted++;
  })));
  assert.equal(formulas, 0, "수식 셀 없음");
  assert.ok(quoted >= 3, `수식처럼 보이는 서술은 작은따옴표 처리 (${quoted})`);
  // 학생이 쓴 =HYPERLINK 서술
  const selfSheet = wb.getWorksheet("2 자기평가 원자료")!;
  let found = false;
  selfSheet.eachRow((r) => r.eachCell((c) => { if (String(c.value).startsWith("'=HYPERLINK")) found = true; }));
  assert.ok(found);

  const withEv = await A.req("GET", `/api/periods/${ctx.periodId}/export?includeEvaluator=true&status=submitted`);
  const wb2 = new ExcelJS.Workbook();
  await wb2.xlsx.load(Buffer.from(await withEv.arrayBuffer()) as unknown as ArrayBuffer);
  const h2 = (wb2.getWorksheet("3 동료평가 원자료")!.getRow(2).values as unknown[]).filter(Boolean).map(String);
  assert.ok(h2.some((h) => h.includes("평가자")), "명시 선택 시 평가자 포함");
  assert.equal(wb2.getWorksheet("1 학생별 요약")!.rowCount - 2, 1, "제출 상태 필터");

  const logs = (await db.query(`SELECT actor_email, detail FROM audit_logs WHERE class_id = $1 AND action = 'export.xlsx' ORDER BY id`, [ctx.classId])).rows;
  assert.equal(logs.length, 2);
  const labelA = (await db.query(`SELECT t.label FROM classes c JOIN teachers t ON t.id = c.created_by WHERE c.id = $1`, [ctx.classId])).rows[0].label;
  assert.equal(logs[0].actor_email, labelA);
  assert.equal(logs[0].detail.include_evaluator, false);
  assert.equal(logs[1].detail.include_evaluator, true);
  assert.equal(logs[1].detail.status_filter, "submitted");
  const allAudit = JSON.stringify((await db.query(`SELECT detail FROM audit_logs WHERE class_id = $1`, [ctx.classId])).rows);
  for (const m of Object.values(MARK)) assert.ok(!allAudit.includes(m), "감사 기록에 원문 없음");
});

test("학생 상태 변경 시 배정 자동 조정 (결석)", { skip }, async () => {
  const sid = ctx.ids.get(NAMES[5])!;
  const r = await A.json("PATCH", `/api/classes/${ctx.classId}/students/${sid}`, { status: "absent" });
  assert.equal(r.status, 200);
  const act = (await db.query(`SELECT count(*)::int AS n FROM peer_assignments a WHERE a.period_id = $1 AND a.active AND (a.evaluator_id = $2 OR a.target_id = $2)
     AND NOT EXISTS (SELECT 1 FROM peer_responses r WHERE r.assignment_id = a.id AND r.status = 'submitted')`, [ctx.periodId, sid])).rows[0].n;
  assert.equal(act, 0, "미제출 배정 비활성화");
  // 응답이 있는 학생은 지울 수 없음
  assert.equal((await A.json("DELETE", `/api/classes/${ctx.classId}/students/${ctx.ids.get(NAMES[0])}`)).status, 409);
});

test("평가 기간 중 새로 들어온 학생은 동료평가 배정에 자동 포함", { skip }, async () => {
  const s = new Client();
  assert.equal((await login(s, `가상전입${tag.slice(-3).replace(/[0-9]/g, "가")}`)).status, 200);
  const home = await s.json("GET", "/api/student/self");
  assert.equal(home.status, 200);
  const sid = (await db.query(`SELECT id FROM students WHERE class_id = $1 AND self_registered`, [ctx.classId])).rows[0].id;
  const n = (await db.query(`SELECT count(*)::int AS n FROM peer_assignments WHERE period_id = $1 AND active AND evaluator_id = $2`, [ctx.periodId, sid])).rows[0].n;
  assert.ok(n >= 1, `새 학생도 평가할 친구를 배정받음 (${n})`);
});

test("친구 더 평가하기: 배정을 다 제출한 뒤 무작위 1명씩, 동시 요청 1건만, 남은 친구 없으면 종료, 재배정에 영향 없음", { skip }, async () => {
  const names = ["가상가", "가상나", "가상다", "가상라", "가상마", "가상바", "가상사", "가상아"].map((n) => `${n}${tag.slice(-2).replace(/[0-9]/g, "하")}`);
  const c = await A.json("POST", "/api/classes", { schoolYear: 2026, name: `추가평가${tag}` });
  const cid = c.data.id as string, code = c.data.classCode as string;
  await A.json("POST", `/api/classes/${cid}/students`, { roster: names.map((n, i) => `${i + 1},${n}`).join("\n") });
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const pid = (await A.json("POST", `/api/classes/${cid}/periods`, { title: "가상", startsOn: today, endsOn: today })).data.id;
  await A.json("PATCH", `/api/periods/${pid}`, { status: "open" });
  assert.equal((await A.json("POST", `/api/periods/${pid}/assignments`, { action: "sync" })).data.added, 40);
  const s = new Client();
  assert.equal((await login(s, names[0], undefined, code)).status, 200);
  const me = (await db.query(`SELECT id FROM students WHERE class_id = $1 AND number = 1`, [cid])).rows[0].id;
  const mine = async () => (await db.query(`SELECT id, target_id, source FROM peer_assignments WHERE period_id = $1 AND evaluator_id = $2 AND active ORDER BY created_at`, [pid, me])).rows;
  const submit = async (id: string) => assert.equal((await s.json("PUT", `/api/student/peers/${id}`, { action: "submit", revision: 0,
    answers: { strengths: ["teamwork", "empathy"], texts: { behavior: "체육 시간에 공을 못 받은 친구에게 먼저 다가가 도와주었다", thanks: "준비물을 같이 써 주었다", suggestion: "발표 때 목소리를 조금 크게 해 보자", cheer: "화이팅" } } })).status, 200);

  const first = await s.json("POST", "/api/student/peers/extra");
  assert.equal(first.status, 409, "배정된 평가를 다 내기 전에는 불가");
  assert.equal(first.data.code, "pending");
  for (const a of await mine()) await submit(a.id);
  assert.ok((await s.html("/student/home")).text.includes("친구 한 명 더 평가하기"));

  const e1 = await s.json("POST", "/api/student/peers/extra");
  assert.equal(e1.status, 201);
  assert.equal((await s.json("POST", "/api/student/peers/extra")).status, 409, "한 번에 1명씩");
  let rows = await mine();
  assert.equal(rows.length, 6);
  assert.equal(new Set(rows.map((r) => r.target_id)).size, 6, "같은 친구 중복 없음");
  assert.ok(!rows.some((r) => r.target_id === me), "자기 자신 없음");
  assert.equal(rows.find((r) => r.id === e1.data.id).source, "extra");
  await submit(e1.data.id);

  // 동시에 두 번 눌러도 1명만
  const [x, y] = await Promise.all([s.json("POST", "/api/student/peers/extra"), s.json("POST", "/api/student/peers/extra")]);
  assert.deepEqual([x.status, y.status].sort(), [201, 409]);
  await submit((x.status === 201 ? x : y).data.id);
  const end = await s.json("POST", "/api/student/peers/extra");
  assert.equal(end.status, 409, "반 친구 7명을 모두 평가하면 끝");
  assert.equal(end.data.code, "none_left");

  // 교사가 배정을 다시 맞춰도 추가 평가는 그대로, 다른 학생의 기본 배정 수도 그대로
  await A.json("POST", `/api/periods/${pid}/assignments`, { action: "sync" });
  rows = await mine();
  assert.equal(rows.length, 7);
  assert.equal(rows.filter((r) => r.source === "extra").length, 2);
  const out = (await db.query(`SELECT count(*)::int AS n FROM peer_assignments a JOIN students e ON e.id = a.evaluator_id WHERE a.period_id = $1 AND a.active AND a.source <> 'extra' GROUP BY e.id`, [pid])).rows.map((r) => r.n);
  assert.deepEqual([...new Set(out)], [5], "기본 배정은 모두 5명");
  // 다른 학생 배정에 대한 추가 요청은 본인 것만
  assert.equal((await new Client().json("POST", "/api/student/peers/extra")).status, 401);
  await db.query(`DELETE FROM classes WHERE id = $1`, [cid]);
});
