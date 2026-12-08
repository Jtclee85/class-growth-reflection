import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { appSecret } from "./env";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

// 헷갈리기 쉬운 0/O, 1/I/L 제외
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function randomCode(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return out;
}

/** 학생 접속 코드: 8자리(약 39비트). 화면에는 4-4 로 나눠 보여 준다. */
export const newAccessCode = () => randomCode(8);
export const newClassCode = () => randomCode(6);

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
}

export function normalizeName(input: string): string {
  return input.normalize("NFC").replace(/\s+/g, "").slice(0, 30);
}

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/** 접속 코드는 서버 비밀값(pepper) + 학생별 salt 로 scrypt 해시해 저장한다. */
export async function hashAccessCode(code: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pepper(code), salt, 32, SCRYPT);
  return `s1$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyAccessCode(code: string, stored: string): Promise<boolean> {
  const [v, s, k] = stored.split("$");
  if (v !== "s1" || !s || !k) return false;
  const key = await scryptAsync(pepper(code), Buffer.from(s, "base64url"), 32, SCRYPT);
  const expected = Buffer.from(k, "base64url");
  return expected.length === key.length && timingSafeEqual(expected, key);
}

/** 존재하지 않는 이름에도 같은 시간이 걸리도록 하는 더미 검증 */
export async function dummyVerify(): Promise<void> {
  await scryptAsync("dummy", Buffer.alloc(16), 32, SCRYPT);
}

function pepper(code: string): string {
  return createHmac("sha256", appSecret()).update(`access-code:${normalizeCode(code)}`).digest("base64url");
}

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256(v: string): string {
  return createHash("sha256").update(v).digest("hex");
}

export function hmac(v: string): string {
  return createHmac("sha256", appSecret()).update(v).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
