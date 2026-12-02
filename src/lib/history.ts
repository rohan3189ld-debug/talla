import { GoldTypeId } from './goldTypes';

export interface HistoryRecord {
  id: string;
  ts: number;               // epoch ms
  type: GoldTypeId;
  label: string;            // e.g. "۱۸ عیار" or "سکه امامی"
  quantity: number;
  quantityUnit: 'gram' | 'coin';
  priceRial: number;        // price per unit as used
  totalRial: number;
}

export const HISTORY_LIMIT = 200;

export function addRecord(list: HistoryRecord[], rec: HistoryRecord): HistoryRecord[] {
  const last = list[0];
  // Ignore an accidental double tap (same numbers within 30 s).
  if (last && last.type === rec.type && last.label === rec.label && last.quantity === rec.quantity &&
      last.priceRial === rec.priceRial && last.totalRial === rec.totalRial && rec.ts - last.ts < 30_000) {
    return list;
  }
  return [rec, ...list].slice(0, HISTORY_LIMIT);
}

export function deleteRecord(list: HistoryRecord[], id: string): HistoryRecord[] {
  return list.filter((r) => r.id !== id);
}

export function sanitizeHistory(raw: unknown): HistoryRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is HistoryRecord =>
    !!r && typeof r.id === 'string' && typeof r.ts === 'number' && typeof r.label === 'string' &&
    typeof r.quantity === 'number' && typeof r.priceRial === 'number' && typeof r.totalRial === 'number' &&
    (r.quantityUnit === 'gram' || r.quantityUnit === 'coin'));
}

export function newId(now = Date.now()): string {
  return `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
