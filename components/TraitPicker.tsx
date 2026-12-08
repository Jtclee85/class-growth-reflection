"use client";
import type { Trait } from "@/lib/survey";

/** 묶음별 카드 색 (배움·생활·관계·표현 순서대로) */
const GROUP_TONES = ["learn", "life", "relate", "express"];

/**
 * 모든 항목을 한 화면에 보여 준다(묶음 탭을 두면 첫 묶음에서만 고르고 넘어가기 쉽다).
 * 묶음은 카드 색과 카드 오른쪽 위의 작은 글씨로만 구분한다.
 */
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
  const full = selected.length >= max;
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="sr-only">{legend}</legend>
      <div className="choices choices-wide" style={{ marginTop: 12 }}>
        {traits.map((t) => {
          const on = selected.includes(t.key);
          const blocked = disabledKeys.includes(t.key);
          const idx = selected.indexOf(t.key);
          const tone = GROUP_TONES[groups.indexOf(t.group) % GROUP_TONES.length];
          return (
            <button key={t.key} type="button" className="choice" data-tone={tone} aria-pressed={on} disabled={blocked || (!on && full)} onClick={() => onToggle(t.key)}>
              <span className="mark" aria-hidden="true">{on ? idx + 1 : ""}</span>
              <span>
                <strong>{t.label}</strong>
                <small>{blocked ? "이미 다른 쪽에서 골랐어요" : t.description}</small>
              </span>
              <span className="choice-group">{t.group}</span>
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
