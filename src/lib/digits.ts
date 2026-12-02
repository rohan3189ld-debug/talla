const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC = '٠١٢٣٤٥٦٧٨٩';

/** Converts Persian/Arabic digits and separators to plain ASCII ("۱٬۲۵۰٫۵" -> "1250.5"). */
export function normalizeDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const p = PERSIAN.indexOf(ch);
    if (p >= 0) { out += String(p); continue; }
    const a = ARABIC.indexOf(ch);
    if (a >= 0) { out += String(a); continue; }
    if (ch === '٫' || ch === '/' ) { out += '.'; continue; }
    if (ch === '٬' || ch === ',' || ch === '،' || ch === ' ' || ch === '\u200c' || ch === '\u00a0') continue;
    out += ch;
  }
  return out;
}

/** Parses a user-typed non-negative number. Returns null for empty/invalid input. */
export function parseNumber(input: string): number | null {
  const s = normalizeDigits(input.trim());
  if (s === '' || !/^\d*\.?\d*$/.test(s) || s === '.') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function toPersianDigits(input: string): string {
  return input.replace(/\d/g, (d) => PERSIAN[Number(d)]);
}

/** Formats an integer with Persian digits and thousands separators. */
export function formatInteger(n: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(Math.round(n));
}

/** Formats a decimal (e.g. weight) with Persian digits, up to `max` fraction digits. */
export function formatDecimal(n: number, max = 3): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: max }).format(n);
}

/** Live formatting for money inputs: keeps digits only and groups them. */
export function groupInputDigits(raw: string): string {
  const digits = normalizeDigits(raw).replace(/\D/g, '');
  if (digits === '') return '';
  return formatInteger(Number(digits));
}
