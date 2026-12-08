// 가상 데이터 시드: 실제 학생 정보가 아닌 예시 이름만 사용한다.
// 사용: DATABASE_URL=... APP_SECRET=... npm run seed:demo
// 가상 교사는 실제로 동작하지 않는 가짜 키(SEED_TEACHER_KEY)로 들어온다. 로컬에서는 TEST_SKIP_AI_KEY_CHECK=true 가 필요 없다(이미 등록된 키).
import pg from "pg";
import { hashAccessCode, hmac, newAccessCode } from "../lib/security.ts";
import { encryptSecret } from "../lib/crypto.ts";
import { DEFAULT_CONFIG } from "../lib/survey.ts";
import { planAssignments } from "../lib/assign.ts";

if (process.env.VERCEL_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
  console.error("운영 DB 에는 ALLOW_DEMO_SEED=true 일 때만 가상 데이터를 넣을 수 있습니다.");
  process.exit(1);
}
if (!process.env.APP_SECRET || process.env.APP_SECRET.length < 32) {
  console.error("서버와 같은 APP_SECRET(32자 이상)을 지정해야 접속 코드가 맞습니다.");
  process.exit(1);
}
const fakeKey = process.env.SEED_TEACHER_KEY ?? "sk-demo-fake-key-for-local-only-0000";
const NAMES = ["가람", "나래", "다온", "라온", "마루", "바다", "사랑", "아라", "자람", "차오름", "하늘", "한결"].map((n) => `${n}(가상)`);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const year = Number(today.slice(0, 4));
await db.query("BEGIN");
const lookup = hmac(`teacher-ai-key:${fakeKey}`);
const t = (await db.query(`INSERT INTO teachers (label, key_lookup) VALUES ('가상 교사', $1) ON CONFLICT (key_lookup) DO UPDATE SET label = EXCLUDED.label RETURNING id`, [lookup])).rows[0];
await db.query(
  `INSERT INTO teacher_ai_settings (teacher_id, provider, model, key_encrypted, key_hint) VALUES ($1, 'openai', 'gpt-4o-mini', $2, $3)
   ON CONFLICT (teacher_id) DO UPDATE SET key_encrypted = EXCLUDED.key_encrypted, key_hint = EXCLUDED.key_hint`,
  [t.id, encryptSecret(fakeKey), `…${fakeKey.slice(-4)}`],
);
const code = process.env.SEED_CLASS_CODE ?? "DEMO26";
await db.query(`DELETE FROM classes WHERE class_code = $1`, [code]);
const c = (await db.query(`INSERT INTO classes (school_year, name, class_code, retention_until, created_by) VALUES ($1, '가상 6학년 1반', $2, $3, $4) RETURNING id`, [year, code, `${year + 1}-02-28`, t.id])).rows[0];
await db.query(`INSERT INTO class_teachers (class_id, teacher_id, role) VALUES ($1, $2, 'owner')`, [c.id, t.id]);
const out: string[] = [];
const studentIds: string[] = [];
for (let i = 0; i < NAMES.length; i++) {
  const s = (await db.query(`INSERT INTO students (class_id, number, name) VALUES ($1, $2, $3) RETURNING id`, [c.id, i + 1, NAMES[i]])).rows[0];
  const access = newAccessCode();
  await db.query(`INSERT INTO student_credentials (student_id, code_hash) VALUES ($1, $2)`, [s.id, await hashAccessCode(access)]);
  out.push(`${i + 1}\t${NAMES[i]}\t${access}`);
  studentIds.push(s.id);
}
const p = (await db.query(`INSERT INTO evaluation_periods (class_id, title, starts_on, ends_on, status, config) VALUES ($1, '가상 한 해 돌아보기', $2, $3, 'open', $4) RETURNING id`, [c.id, today, `${year}-12-31`, JSON.stringify(DEFAULT_CONFIG)])).rows[0];
for (const a of planAssignments(studentIds, 5).add) {
  await db.query(`INSERT INTO peer_assignments (period_id, class_id, evaluator_id, target_id) VALUES ($1, $2, $3, $4)`, [p.id, c.id, a.evaluator, a.target]);
}
await db.query("COMMIT");
await db.end();
console.log(`가상 학급 생성: 학급 코드 ${code}, 가상 교사 입장 키(가짜) ${fakeKey}`);
console.log("번호\t이름\t접속 코드 (가상)");
console.log(out.join("\n"));
