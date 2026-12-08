import { test } from "node:test";
import assert from "node:assert/strict";
import { decryptSecret, encryptSecret } from "../lib/crypto.ts";
import { teacherEmailAllowed } from "../lib/teachers.ts";

test("AI 키 암호화: 왕복, 매번 다른 암호문, 변조 감지", () => {
  const k = "sk-fake-0123456789abcdefghij";
  const a = encryptSecret(k), b = encryptSecret(k);
  assert.notEqual(a, b);
  assert.ok(!a.includes(k));
  assert.equal(decryptSecret(a), k);
  const parts = a.split(":");
  parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
  assert.throws(() => decryptSecret(parts.join(":")));
});

test("교사 도메인 제한: 미설정이면 누구나, 설정하면 해당 도메인만", () => {
  delete process.env.TEACHER_ALLOWED_DOMAINS;
  assert.equal(teacherEmailAllowed("a@gmail.com"), true);
  process.env.TEACHER_ALLOWED_DOMAINS = "ice.go.kr, @school.kr";
  assert.equal(teacherEmailAllowed("t@ice.go.kr"), true);
  assert.equal(teacherEmailAllowed("t@gclass.ice.go.kr"), true);
  assert.equal(teacherEmailAllowed("t@notice.go.kr"), false);
  assert.equal(teacherEmailAllowed("t@school.kr"), true);
  assert.equal(teacherEmailAllowed("t@gmail.com"), false);
  delete process.env.TEACHER_ALLOWED_DOMAINS;
});
