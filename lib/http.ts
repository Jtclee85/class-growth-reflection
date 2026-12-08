import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/** 상태를 바꾸는 요청은 같은 출처에서만 받는다 (SameSite 쿠키에 더한 CSRF 방어). */
export function assertSameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) throw new HttpError(403, "허용되지 않은 요청입니다.");
  try {
    if (new URL(origin).host !== host) throw new Error();
  } catch {
    throw new HttpError(403, "허용되지 않은 요청입니다.");
  }
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** 공통 오류 처리. 학생 응답 원문이 로그에 남지 않도록 오류 메시지·종류만 기록한다. */
export function route<C>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      assertSameOrigin(req);
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) {
        return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
      }
      if (e instanceof ZodError) {
        return NextResponse.json(
          { error: "입력값을 확인해 주세요.", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
          { status: 400 },
        );
      }
      const pgCode = (e as { code?: string }).code;
      if (pgCode === "23505") return NextResponse.json({ error: "이미 존재하는 값입니다." }, { status: 409 });
      console.error("[api-error]", new URL(req.url).pathname, (e as Error).name, pgCode ?? "", (e as Error).message?.slice(0, 200));
      return NextResponse.json({ error: "처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." }, { status: 500 });
    }
  };
}

export const ok = (data: unknown = { ok: true }, status = 200) => NextResponse.json(data, { status });

export async function body(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > 200_000) throw new HttpError(413, "요청이 너무 큽니다.");
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, "잘못된 요청 형식입니다.");
  }
}
