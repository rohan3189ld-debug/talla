'use client';
import { useState } from 'react';
import { groupInputDigits, normalizeDigits, parseNumber, toPersianDigits, formatDecimal, formatInteger } from '../lib/digits';

export function Segmented<T extends string>({
  value, options, onChange, columns, label,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  columns?: 'two' | 'three';
  label: string;
}) {
  return (
    <div className={`chips ${columns === 'two' ? 'two' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id}
          className="chip" onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <div className="toggle">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label}
        className="switch" onClick={() => onChange(!checked)} />
    </div>
  );
}

/**
 * Number input for settings: accepts Persian/Arabic/Latin digits, commits every valid value
 * immediately (settings are saved automatically) and re-formats on blur.
 */
export function NumField({
  label, unit, value, onChange, grouped = false, max = Number.MAX_SAFE_INTEGER, hint, id,
}: {
  label: string; unit: string; value: number; onChange: (n: number) => void;
  grouped?: boolean; max?: number; hint?: string; id: string;
}) {
  const fmt = (n: number) => (grouped ? (n === 0 ? '' : formatInteger(n)) : n === 0 ? '' : formatDecimal(n, 2).replace(/٬/g, ''));
  const [text, setText] = useState(fmt(value));
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <input id={id} className="input" inputMode="decimal" autoComplete="off" value={text} placeholder="۰"
          onChange={(e) => {
            const raw = e.target.value;
            const clean = grouped ? groupInputDigits(raw) : toPersianDigits(normalizeDigits(raw).replace(/[^\d.]/g, ''));
            setText(clean);
            const n = clean === '' ? 0 : parseNumber(clean);
            if (n !== null && n <= max) onChange(n);
          }}
          onBlur={() => setText(fmt(value))} />
        <span className="unit">{unit}</span>
      </div>
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export const Icons = {
  history: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3 2" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  ),
};
