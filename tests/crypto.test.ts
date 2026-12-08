import { test } from "node:test";
import assert from "node:assert/strict";
import { decryptSecret, encryptSecret } from "../lib/crypto.ts";
import { detectProvider, keyLookup, newRecoveryCode, recoveryLookup } from "../lib/teachers.ts";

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

test("교사 입장 키: 업체 자동 인식, 찾기 값은 결정적이고 원문을 담지 않음, 복구 코드 형식", () => {
  assert.equal(detectProvider("AIzaSyFakeFakeFakeFake"), "gemini");
  assert.equal(detectProvider("sk-proj-fakefakefake"), "openai");
  const k = "sk-fake-0123456789abcdefghij";
  assert.equal(keyLookup(k), keyLookup(` ${k} `));
  assert.notEqual(keyLookup(k), keyLookup(k + "x"));
  assert.ok(!keyLookup(k).includes("0123456789"));
  const r = newRecoveryCode();
  assert.match(r, /^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/);
  assert.equal(recoveryLookup(r), recoveryLookup(r.toLowerCase().replaceAll("-", " ")));
});
