import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/lib/settings';
import { HISTORY_LIMIT, HistoryRecord, addRecord, deleteRecord, sanitizeHistory } from '../src/lib/history';
import { freshness } from '../src/lib/price/freshness';
import { priceKeyFor } from '../src/lib/goldTypes';

const rec = (over: Partial<HistoryRecord> = {}): HistoryRecord => ({
  id: 'a', ts: 1_000_000, type: 'gold18', label: '۱۸ عیار', quantity: 3, quantityUnit: 'gram',
  priceRial: 170_000_000, totalRial: 609_297_000, ...over,
});

test('settings: garbage falls back to defaults, valid values survive', () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings('x'), DEFAULT_SETTINGS);
  const s = sanitizeSettings({ currency: 'rial', makingFeePercent: 150, sellerProfitPercent: 5, defaultType: 'nope', taxRatePercent: 9 });
  assert.equal(s.currency, 'rial');
  assert.equal(s.makingFeePercent, DEFAULT_SETTINGS.makingFeePercent); // 150 is invalid
  assert.equal(s.sellerProfitPercent, 5);
  assert.equal(s.defaultType, DEFAULT_SETTINGS.defaultType);
  assert.equal(s.taxRatePercent, 9);
});

test('settings: tax accepts zero and decimal percentages', () => {
  assert.equal(DEFAULT_SETTINGS.taxEnabled, true);
  assert.equal(DEFAULT_SETTINGS.taxRatePercent, 0);
  assert.equal(sanitizeSettings({ taxRatePercent: 2.75 }).taxRatePercent, 2.75);
  assert.equal(sanitizeSettings({ taxRatePercent: 0 }).taxRatePercent, 0);
});

test('history: add, newest first, dedupe double tap, cap, delete', () => {
  let list: HistoryRecord[] = [];
  list = addRecord(list, rec({ id: '1', ts: 1_000_000 }));
  const same = addRecord(list, rec({ id: '2', ts: 1_010_000 }));
  assert.equal(same.length, 1); // identical within 30 s
  list = addRecord(list, rec({ id: '3', ts: 1_100_000 }));
  assert.equal(list.length, 2);
  assert.equal(list[0].id, '3');
  list = deleteRecord(list, '3');
  assert.deepEqual(list.map((r) => r.id), ['1']);
  let big: HistoryRecord[] = [];
  for (let i = 0; i < HISTORY_LIMIT + 10; i++) big = addRecord(big, rec({ id: String(i), ts: i * 100_000, totalRial: i + 1 }));
  assert.equal(big.length, HISTORY_LIMIT);
});

test('history: corrupt stored data is dropped safely', () => {
  assert.deepEqual(sanitizeHistory('nope'), []);
  const out = sanitizeHistory([rec(), { id: 5 }, null, rec({ id: 'b' })]);
  assert.equal(out.length, 2);
});

test('price freshness: >30 min is stale, invalid dates are stale', () => {
  const now = new Date('2026-12-02T12:00:00Z');
  assert.equal(freshness('2026-12-02T11:31:00Z', now), 'fresh');
  assert.equal(freshness('2026-12-02T11:29:00Z', now), 'stale');
  assert.equal(freshness('garbage', now), 'stale');
});

test('price keys: only supported gold categories use their matching live price', () => {
  assert.equal(priceKeyFor('gold18'), 'gold18');
  assert.equal(priceKeyFor('gold24'), 'gold24');
});
