"use client";
import { useState } from "react";

/** 주소 등을 보여 주고 한 번에 복사할 수 있게 한다 */
export function CopyText({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <code style={{ wordBreak: "break-all" }}>{text}</code>
      <button type="button" className="btn btn-sm" onClick={() => void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>
        {done ? "복사됨" : "주소 복사"}
      </button>
    </span>
  );
}
