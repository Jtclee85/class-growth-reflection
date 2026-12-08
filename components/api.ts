"use client";

export type ApiResult<T = Record<string, unknown>> = { ok: boolean; status: number; data: T & { error?: string; code?: string; problems?: { field: string; message: string }[] } };

export async function api<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { "content-type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "인터넷 연결을 확인해 주세요." } as never };
  }
}
