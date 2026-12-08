import { z } from "zod";
import { q1, tx } from "@/lib/db";
import { HttpError, body, ok, route } from "@/lib/http";
import { startTeacherSession } from "@/lib/session";
import { allowAttempt, clientIp, recordAttempt } from "@/lib/throttle";
import { newRecoveryCode, recoveryLookup } from "@/lib/teachers";
import { createClass } from "@/lib/classes";
import { hmac, randomCode, safeEqual } from "@/lib/security";
import { audit } from "@/lib/audit";

const schema = z.object({
  password: z.string().min(1).max(200),
  className: z.string().trim().max(40).optional(),
});

/**
 * 개발자에게 받은 비밀번호로 시작: 자기 API 키 없이 개발자의 OpenAI 키(서버 환경 변수)를 쓴다.
 * 들어올 때마다 새 교사 계정과 첫 학급을 만들고, 다시 들어올 때 쓸 교사 코드를 한 번 보여 준다.
 * 비밀번호는 코드나 Git 에 두지 않고 환경 변수 DEVELOPER_ACCESS_PASSWORD 에만 둔다.
 */
export const POST = route(async (req) => {
  const expected = process.env.DEVELOPER_ACCESS_PASSWORD;
  if (!expected) throw new HttpError(404, "이 방식은 현재 사용할 수 없습니다.");
  const ip = clientIp(req);
  const failBucket = `dev-password-fail:${ip}`;
  const createBucket = `dev-password-create:${ip}`;
  if (!(await allowAttempt(failBucket, 10, 15))) throw new HttpError(429, "비밀번호를 너무 많이 틀렸습니다. 15분 뒤에 다시 해 주세요.");
  const b = schema.parse(await body(req));
  if (!safeEqual(hmac(`devpw:${b.password}`), hmac(`devpw:${expected}`))) {
    await recordAttempt(failBucket);
    throw new HttpError(401, "비밀번호가 맞지 않습니다.");
  }
  if (!(await allowAttempt(createBucket, 30, 15))) throw new HttpError(429, "새 계정을 너무 많이 만들었습니다. 15분 뒤에 다시 해 주세요.");
  await recordAttempt(createBucket);
  const year = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date()));
  const recovery = newRecoveryCode();
  const created = await tx(async (c) => {
    const t = (await q1<{ id: string; label: string }>(
      `INSERT INTO teachers (label, recovery_lookup, shared_ai, last_login_at) VALUES ($1, $2, true, now()) RETURNING id, label`,
      [`교사 ${randomCode(4)}`, recoveryLookup(recovery)],
      c,
    ))!;
    const actor = { kind: "teacher" as const, id: t.id, label: t.label };
    await audit(actor, "teacher.create.password", null, {}, c);
    const cls = await createClass(actor, { schoolYear: year, name: b.className || "우리 반" }, c);
    return { teacher: t, cls };
  });
  await startTeacherSession(created.teacher.id);
  return ok({ created: true, classId: created.cls.id, classCode: created.cls.class_code, recoveryCode: recovery }, 201);
});
