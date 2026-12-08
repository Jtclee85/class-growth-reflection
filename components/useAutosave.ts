"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

export type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

/** 작성 중 내용을 몇 초마다, 그리고 단계 이동 때 저장한다. revision 으로 중복·동시 저장을 막는다. */
export function useAutosave<T>(url: string, answers: T, initialRevision: number, enabled: boolean) {
  const [state, setState] = useState<SaveState>("idle");
  const [message, setMessage] = useState("");
  const revision = useRef(initialRevision);
  const latest = useRef(answers);
  const dirty = useRef(false);
  const inflight = useRef<Promise<boolean> | null>(null);
  const first = useRef(true);

  useEffect(() => {
    latest.current = answers;
    if (first.current) { first.current = false; return; }
    dirty.current = true;
    setState("dirty");
  }, [answers]);

  const send = useCallback(async (action: "save" | "submit"): Promise<{ ok: boolean; data: Record<string, unknown> }> => {
    if (inflight.current) await inflight.current;
    setState("saving");
    const p = api("PUT", url, { action, revision: revision.current, answers: latest.current });
    let resolve!: (v: boolean) => void;
    inflight.current = new Promise((r) => (resolve = r));
    const r = await p;
    inflight.current = null;
    resolve(r.ok);
    if (r.ok) {
      revision.current = Number(r.data.revision ?? revision.current);
      dirty.current = false;
      setState("saved");
      setMessage(`${new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })} 저장됨`);
    } else {
      setState("error");
      setMessage(r.data.error ?? "저장하지 못했어요.");
    }
    return { ok: r.ok, data: r.data as Record<string, unknown> };
  }, [url]);

  const saveNow = useCallback(async () => {
    if (!enabled || !dirty.current) return true;
    return (await send("save")).ok;
  }, [enabled, send]);

  useEffect(() => {
    if (!enabled) return;
    const t = setInterval(() => { if (dirty.current && !inflight.current) void send("save"); }, 8000);
    const beforeUnload = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", beforeUnload);
    return () => { clearInterval(t); window.removeEventListener("beforeunload", beforeUnload); };
  }, [enabled, send]);

  const label = state === "saving" ? "저장 중…" : state === "dirty" ? "저장 전" : state === "idle" ? "" : message;
  return { state, label, saveNow, submit: () => send("submit") };
}
