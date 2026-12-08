import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { appSecret } from "./env";

// 헷갈리기 쉬운 0/O, 1/I/L 제외
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function randomCode(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return out;
}

export const newClassCode = () => randomCode(6);

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
}

export function normalizeName(input: string): string {
  return input.normalize("NFC").replace(/\s+/g, "").slice(0, 30);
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
