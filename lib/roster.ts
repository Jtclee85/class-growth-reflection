/** "번호,이름" 또는 "번호 이름" 또는 "이름" 줄 목록을 해석한다. CSV 첫 줄 머리글은 건너뛴다. */
export function parseRoster(text: string, startNumber = 1): { number: number; name: string }[] {
  const rows: { number: number; name: string }[] = [];
  let next = startNumber;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/^﻿/, "").trim();
    if (!line) continue;
    const parts = line.split(/[,\t;]|\s+/).map((p) => p.trim().replace(/^"|"$/g, "")).filter(Boolean);
    if (!parts.length) continue;
    if (/^(번호|no|number)$/i.test(parts[0]) || /^(이름|name)$/i.test(parts[0])) continue;
    let number: number;
    let name: string;
    if (/^\d{1,2}$/.test(parts[0]) && parts.length >= 2) {
      number = Number(parts[0]);
      name = parts.slice(1).join("");
    } else {
      number = next;
      name = parts.join("");
    }
    next = number + 1;
    rows.push({ number, name: name.slice(0, 30) });
  }
  return rows;
}
