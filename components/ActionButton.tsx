"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

/** API 호출 후 화면 새로고침. confirm 문구가 있으면 먼저 확인한다. */
export function ActionButton({
  method = "POST", url, body, label, busyLabel, confirm, className = "btn btn-sm", onDone,
}: {
  method?: string; url: string; body?: unknown; label: string; busyLabel?: string; confirm?: string; className?: string;
  onDone?: (data: Record<string, unknown>) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <span>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          setErr("");
          const r = await api(method, url, body ?? {});
          setBusy(false);
          if (!r.ok) return setErr(r.data.error ?? "실패했습니다.");
          onDone?.(r.data);
          router.refresh();
        }}
      >
        {busy ? busyLabel ?? "처리 중…" : label}
      </button>
      {err ? <span role="alert" className="tag tag-danger" style={{ marginLeft: 6 }}>{err}</span> : null}
    </span>
  );
}
