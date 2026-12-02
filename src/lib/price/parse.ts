import { PriceKey } from '../goldTypes';
import { PriceMap } from './types';

export class ParseError extends Error {
  constructor(message: string) { super(message); this.name = 'ParseError'; }
}

/** Plausible Toman ranges. They exist to reject unit mistakes (e.g. Rial reported as Toman) and garbage. */
export const SANITY: Record<PriceKey, [number, number]> = {
  gold18: [100_000, 2_000_000_000],
  gold24: [100_000, 3_000_000_000],
  melted: [500_000, 10_000_000_000],
  coin_emami: [1_000_000, 100_000_000_000],
  coin_bahar: [1_000_000, 100_000_000_000],
  coin_half: [500_000, 100_000_000_000],
  coin_quarter: [200_000, 100_000_000_000],
  coin_gram: [100_000, 50_000_000_000],
};

function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[,\s٬]/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function inRange(key: PriceKey, toman: number): boolean {
  const [lo, hi] = SANITY[key];
  return toman >= lo && toman <= hi;
}

function collectArrays(json: unknown): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 3 || v === null || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item && typeof item === 'object' && !Array.isArray(item)) out.push(item as Record<string, unknown>);
        else walk(item, depth + 1);
      }
    } else {
      for (const value of Object.values(v as object)) walk(value, depth + 1);
    }
  };
  walk(json, 0);
  return out;
}

const BRS_SYMBOLS: Record<string, PriceKey> = {
  IR_GOLD_18K: 'gold18',
  IR_GOLD_24K: 'gold24',
  IR_GOLD_MELTED: 'melted',
  IR_COIN_EMAMI: 'coin_emami',
  IR_COIN_BAHAR: 'coin_bahar',
  IR_COIN_HALF: 'coin_half',
  IR_COIN_QUARTER: 'coin_quarter',
  IR_COIN_1G: 'coin_gram',
};

/** BRSApi: arrays of { symbol, price, unit }. Unit is Toman unless it says Rial. */
export function parseBrsApi(json: unknown): PriceMap {
  const prices: PriceMap = {};
  for (const item of collectArrays(json)) {
    const key = BRS_SYMBOLS[String(item.symbol ?? '')];
    if (!key) continue;
    let value = toNumber(item.price);
    if (value === null || value <= 0) continue;
    const unit = String(item.unit ?? '');
    if (/ریال|IRR|rial/i.test(unit)) value = value / 10;
    value = Math.round(value);
    if (inRange(key, value)) prices[key] = value;
  }
  if (prices.gold18 === undefined) throw new ParseError('BRSAPI: 18k price missing or implausible');
  return prices;
}

const NAVASAN_KEYS: Record<string, PriceKey> = {
  '18ayar': 'gold18',
  abshodeh: 'melted',
  sekkeh: 'coin_emami',
  bahar: 'coin_bahar',
  nim: 'coin_half',
  rob: 'coin_quarter',
  gerami: 'coin_gram',
};

/** Navasan: { "<key>": { value: "123", ... } } with values in Toman. */
export function parseNavasan(json: unknown): PriceMap {
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new ParseError('NAVASAN: unexpected response');
  const prices: PriceMap = {};
  for (const [name, key] of Object.entries(NAVASAN_KEYS)) {
    const entry = (json as Record<string, unknown>)[name];
    const raw = entry && typeof entry === 'object' ? (entry as Record<string, unknown>).value : entry;
    const value = toNumber(raw);
    if (value === null || value <= 0) continue;
    const rounded = Math.round(value);
    if (inRange(key, rounded)) prices[key] = rounded;
  }
  if (prices.gold18 === undefined) throw new ParseError('NAVASAN: 18k price missing or implausible');
  return prices;
}
