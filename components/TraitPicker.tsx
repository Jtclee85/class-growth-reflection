"use client";
import { useState } from "react";
import type { Trait } from "@/lib/survey";

/** 항목을 묶음(배움·생활·관계·표현)별로 나눠 한 번에 한 묶음만 보여 준다. */
export function TraitPicker({
  traits, selected, max, disabledKeys = [], onToggle, legend,
}: {
  traits: Trait[];
  selected: string[];
  max: number;
  disabledKeys?: string[];
  onToggle: (key: string) => void;
  legend: string;
}) {
  const groups = [...new Set(traits.map((t) => t.group))];
  const [group, setGroup] = useState(groups[0]);
  const full = selected.length >= max;
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="sr-only">{legend}</legend>
      <div className="row" role="tablist" aria-label="항목 묶음" style={{ gap: 6 }}>
        {groups.map((g) => {
          const n = traits.filter((t) => t.group === g && selected.includes(t.key)).length;
          return (
            <button key={g} type="button" role="tab" aria-selected={g === group} className={`btn btn-sm ${g === group ? "btn-primary" : ""}`} onClick={() => setGroup(g)}>
              {g}{n ? ` ${n}` : ""}
            </button>
          );
        })}
      </div>
      <div className="choices" style={{ marginTop: 12 }} role="tabpanel">
        {traits.filter((t) => t.group === group).map((t) => {
          const on = selected.includes(t.key);
          const blocked = disabledKeys.includes(t.key);
          const idx = selected.indexOf(t.key);
          return (
            <button key={t.key} type="button" className="choice" aria-pressed={on} disabled={blocked || (!on && full)} onClick={() => onToggle(t.key)}>
              <span className="mark" aria-hidden="true">{on ? idx + 1 : ""}</span>
              <span>
                <strong>{t.label}</strong>
                <small>{blocked ? "강점으로 이미 골랐어요" : t.description}</small>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function ScoreScale({ value, max, onChange, label }: { value: number | null; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label}>
      <div className="scale">
        {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-pressed={value === n} onClick={() => onChange(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="scale-legend"><span>조금</span><span>아주 잘함</span></div>
    </div>
  );
}

export function TextArea({
  id, label, hint, example, value, onChange, min, max, required, rows = 4,
}: {
  id: string; label: string; hint?: string; example?: string; value: string; onChange: (v: string) => void;
  min: number; max: number; required: boolean; rows?: number;
}) {
  const len = value.trim().length;
  return (
    <div className="field">
      <label htmlFor={id}>{label} {required ? <span className="muted">(필수)</span> : <span className="muted">(선택)</span>}</label>
      {hint ? <span className="hint" id={`${id}-hint`}>{hint}</span> : null}
      {example ? <p className="example">{example}</p> : null}
      <textarea id={id} rows={rows} value={value} maxLength={max} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)} />
      <div className={`counter ${min && len < min ? "under" : ""}`} aria-live="polite">
        {len}/{max}자{min ? ` · ${min}자 이상` : ""}
      </div>
    </div>
  );
}
