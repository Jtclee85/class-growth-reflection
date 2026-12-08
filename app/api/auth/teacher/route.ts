import { z } from "zod";
import { q1, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { startTeacherSession } from "@/lib/session";
import { allowAttempt, clientIp, recordAttempt } from "@/lib/throttle";
import { DEFAULT_MODELS } from "@/lib/ai";
import { checkKey, detectProvider, keyLookup, newRecoveryCode, recoveryLookup, saveTeacherKey } from "@/lib/teachers";
import { createClass } from "@/lib/classes";
import { randomCode } from "@/lib/security";
import { skipAiKeyCheck } from "@/lib/env";
import { audit } from "@/lib/audit";

export const maxDuration = 60;

const schema = z.object({
  apiKey: z.string().trim().min(20, "API 키가 너무 짧습니다.").max(300).regex(/^\S+$/, "API 키에 공백이 들어갈 수 없습니다."),
  provider: z.enum(["openai", "gemini"]).optional(),
  model: z.string().trim().regex(/^[A-Za-z0-9._:-]{1,60}$/, "모델 이름 형식이 올바르지 않습니다.").optional().or(z.literal("")),
  className: z.string().trim().max(40).optional(),
  schoolYear: z.number().int().min(2020).max(2100).optional(),
});

/**
 * 교사 입장: AI API 키를 넣으면 들어온다.
 * - 처음 보는 키: 업체에 동작을 확인한 뒤 교사·첫 학급·복구 코드를 만든다.
 * - 이미 등록된 키: 같은 교사로 다시 들어온다.
 * 키 원문은 암호화해 저장하고, 찾기에는 HMAC 값만 쓴다.
 */
export const POST = route(async (req) => {
  const ipBucket = `teacher-key:${clientIp(req)}`;
  const b = schema.parse(await body(req));

  const existing = await q1<{ id: string; label: string }>(`SELECT id, label FROM teachers WHERE key_lookup = $1`, [keyLookup(b.apiKey)]);
  if (existing) {
    await q1(`UPDATE teachers SET last_login_at = now() WHERE id = $1`, [existing.id]);
    await startTeacherSession(existing.id);
    await audit({ kind: "teacher", id: existing.id, label: existing.label }, "teacher.login.key", null);
    return ok({ created: false });
  }

  // 새 키 확인(외부 호출)과 계정 생성만 횟수를 센다. 학교 공용 IP 를 고려해 넉넉히 둔다.
  if (!(await allowAttempt(ipBucket, 30, 15))) throw new HttpError(429, "새 키 등록 시도가 너무 많습니다. 15분 뒤에 다시 해 주세요.");
  await recordAttempt(ipBucket);
  const provider = b.provider ?? detectProvider(b.apiKey);
  const model = b.model || DEFAULT_MODELS[provider];
  const skip = skipAiKeyCheck();
  if (!skip) {
    const err = await checkKey(provider, model, b.apiKey);
    if (err) throw new HttpError(400, `키를 확인하지 못했습니다. ${err} 키와 업체를 다시 확인해 주세요.`);
  }
  const year = b.schoolYear ?? Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date()));
  const recovery = newRecoveryCode();
  const created = await tx(async (c) => {
    const t = (await q1<{ id: string; label: string }>(
      `INSERT INTO teachers (label, recovery_lookup, last_login_at) VALUES ($1, $2, now()) RETURNING id, label`,
      [`교사 ${randomCode(4)}`, recoveryLookup(recovery)],
      c,
    ))!;
    await saveTeacherKey(t.id, provider, model, b.apiKey, !skip, c);
    const actor = { kind: "teacher" as const, id: t.id, label: t.label };
    await audit(actor, "teacher.create", null, { provider, model }, c);
    const cls = await createClass(actor, { schoolYear: year, name: b.className || "우리 반" }, c);
    return { teacher: t, cls };
  });
  await startTeacherSession(created.teacher.id);
  return ok({ created: true, classId: created.cls.id, classCode: created.cls.class_code, recoveryCode: recovery }, 201);
});
