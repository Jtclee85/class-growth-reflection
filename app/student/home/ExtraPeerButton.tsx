"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/components/api";

/** 배정된 친구를 다 평가한 뒤, 원하면 무작위로 친구 1명을 더 받아 평가한다. */
export function ExtraPeerButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <div style={{ marginTop: 12 }}>
      <p className="muted" style={{ margin: "0 0 8px" }}>더 평가하고 싶으면 친구 한 명을 무작위로 더 받을 수 있어요. 원하는 만큼 한 명씩 이어서 할 수 있어요.</p>
      <button
        className="btn btn-sm"
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMsg("");
          const r = await api<{ id: string }>("POST", "/api/student/peers/extra");
          setBusy(false);
          if (r.ok) router.push(`/student/peers/${r.data.id}`);
          else { setMsg(r.data.error ?? "받지 못했어요."); router.refresh(); }
        }}
      >
        {busy ? "고르는 중…" : "친구 한 명 더 평가하기"}
      </button>
      {msg ? <p className="muted" role="status" style={{ marginTop: 8 }}>{msg}</p> : null}
    </div>
  );
}
