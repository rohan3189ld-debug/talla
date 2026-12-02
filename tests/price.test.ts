import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ParseError, parseBrsApi, parseNavasan } from '../src/lib/price/parse';
import { getPrices, providerOrder } from '../src/lib/price/fetchPrices';

// Fixtures follow the vendors' documented shapes (assumed; not captured from live accounts).
const brs = (over: Record<string, unknown>[] = []) => ({
  gold: [
    { symbol: 'IR_GOLD_18K', name: 'طلا ۱۸ عیار', price: 17_924_900, unit: 'تومان' },
    { symbol: 'IR_GOLD_24K', name: 'طلا ۲۴ عیار', price: 23_900_000, unit: 'تومان' },
    { symbol: 'IR_GOLD_MELTED', name: 'آبشده', price: '77,000,000', unit: 'تومان' },
    { symbol: 'IR_COIN_EMAMI', name: 'سکه امامی', price: 179_480_000, unit: 'تومان' },
    { symbol: 'IR_COIN_BAHAR', name: 'بهار', price: 175_020_000, unit: 'تومان' },
    { symbol: 'IR_COIN_HALF', name: 'نیم', price: 95_000_000, unit: 'تومان' },
    { symbol: 'IR_COIN_QUARTER', name: 'ربع', price: 52_000_000, unit: 'تومان' },
    { symbol: 'IR_COIN_1G', name: 'گرمی', price: 28_000_000, unit: 'تومان' },
    { symbol: 'SOMETHING_ELSE', price: 1, unit: 'تومان' },
    ...over,
  ],
  currency: [{ symbol: 'USD', price: 100_000, unit: 'تومان' }],
});

const navasan = () => ({
  '18ayar': { value: '17924900', change: 0, timestamp: 1, date: '1405/09/11' },
  abshodeh: { value: '77000000' },
  sekkeh: { value: '179480000' },
  bahar: { value: '175020000' },
  nim: { value: '95000000' },
  rob: { value: '52000000' },
  gerami: { value: '28000000' },
  usd: { value: '100000' },
});

test('BRSApi parsing: maps every category, ignores unknown symbols, handles string prices', () => {
  const p = parseBrsApi(brs());
  assert.deepEqual(p, {
    gold18: 17_924_900, gold24: 23_900_000, melted: 77_000_000,
    coin_emami: 179_480_000, coin_bahar: 175_020_000, coin_half: 95_000_000, coin_quarter: 52_000_000, coin_gram: 28_000_000,
  });
});

test('BRSApi parsing: Rial-denominated prices are converted to Toman', () => {
  const p = parseBrsApi({ gold: [{ symbol: 'IR_GOLD_18K', price: 179_249_000, unit: 'ریال' }] });
  assert.equal(p.gold18, 17_924_900);
});

test('BRSApi parsing: implausible/garbage values are rejected, never guessed', () => {
  assert.throws(() => parseBrsApi({ gold: [{ symbol: 'IR_GOLD_18K', price: 17_924, unit: 'تومان' }] }), ParseError); // looks like thousands
  assert.throws(() => parseBrsApi({ gold: [{ symbol: 'IR_GOLD_18K', price: 'abc' }] }), ParseError);
  assert.throws(() => parseBrsApi({ gold: [{ symbol: 'IR_GOLD_18K', price: -5 }] }), ParseError);
  assert.throws(() => parseBrsApi(null), ParseError);
  assert.throws(() => parseBrsApi({ error: 'invalid key' }), ParseError);
  // other prices are optional: a bad coin price is dropped, 18k still returned
  const p = parseBrsApi(brs([{ symbol: 'IR_COIN_EMAMI', price: 5, unit: 'تومان' }]));
  assert.equal(p.gold18, 17_924_900);
});

test('Navasan parsing', () => {
  const p = parseNavasan(navasan());
  assert.equal(p.gold18, 17_924_900);
  assert.equal(p.melted, 77_000_000);
  assert.equal(p.coin_emami, 179_480_000);
  assert.equal(p.coin_gram, 28_000_000);
  assert.equal(p.gold24, undefined); // never invented
  assert.throws(() => parseNavasan([]), ParseError);
  assert.throws(() => parseNavasan({ '18ayar': { value: '0' } }), ParseError);
});

type Call = { url: string };
function mockFetch(routes: Record<string, () => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>>) {
  const calls: Call[] = [];
  const fn = (url: string) => {
    calls.push({ url });
    for (const [host, handler] of Object.entries(routes)) if (url.includes(host)) return handler();
    return Promise.reject(new Error('no route'));
  };
  return { fn, calls };
}
const okJson = (body: unknown) => async () => ({ ok: true, status: 200, json: async () => body });
const NOW = new Date('2026-12-02T08:00:00Z');
const KEYS = { BRSAPI_KEY: 'SECRET_BRS_KEY', NAVASAN_KEY: 'SECRET_NAV_KEY' };

test('no API keys: NOT_CONFIGURED and no network request is made', async () => {
  const m = mockFetch({});
  const r = await getPrices({}, m.fn, NOW);
  assert.deepEqual(r, { ok: false, error: 'NOT_CONFIGURED', failures: [] });
  assert.equal(m.calls.length, 0);
});

test('primary provider success', async () => {
  const m = mockFetch({ 'brsapi.ir': okJson(brs()), 'navasan.tech': okJson(navasan()) });
  const r = await getPrices(KEYS, m.fn, NOW);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.source, 'brsapi');
    assert.equal(r.usedFallback, false);
    assert.equal(r.fetchedAt, NOW.toISOString());
    assert.equal(r.prices.gold18, 17_924_900);
  }
  assert.equal(m.calls.length, 1);
});

test('primary HTTP error -> fallback provider is used', async () => {
  const m = mockFetch({
    'brsapi.ir': async () => ({ ok: false, status: 500, json: async () => ({}) }),
    'navasan.tech': okJson(navasan()),
  });
  const r = await getPrices(KEYS, m.fn, NOW);
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.source, 'navasan'); assert.equal(r.usedFallback, true); }
});

test('primary returns unparsable data -> fallback; network exception -> fallback', async () => {
  const bad = mockFetch({ 'brsapi.ir': okJson({ nope: true }), 'navasan.tech': okJson(navasan()) });
  const r1 = await getPrices(KEYS, bad.fn, NOW);
  assert.ok(r1.ok && r1.source === 'navasan');
  const thrown = mockFetch({ 'brsapi.ir': async () => { throw new TypeError('fetch failed'); }, 'navasan.tech': okJson(navasan()) });
  const r2 = await getPrices(KEYS, thrown.fn, NOW);
  assert.ok(r2.ok && r2.source === 'navasan');
});

test('both providers fail -> UPSTREAM_FAILED, no fabricated prices, API keys never leak', async () => {
  const m = mockFetch({
    'brsapi.ir': async () => ({ ok: false, status: 403, json: async () => ({}) }),
    'navasan.tech': async () => { throw new Error('boom'); },
  });
  const r = await getPrices(KEYS, m.fn, NOW);
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.error, 'UPSTREAM_FAILED');
    assert.equal(r.failures.length, 2);
    assert.ok(!('prices' in r));
  }
  assert.ok(!JSON.stringify(r).includes('SECRET'));
});

test('slow upstream is aborted by the timeout and falls back', async () => {
  const hang = (_url: string, init?: { signal?: AbortSignal }) =>
    new Promise<never>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted'))));
  const fn = (url: string, init?: { signal?: AbortSignal }) =>
    url.includes('brsapi.ir') ? hang(url, init) : okJson(navasan())();
  const r = await getPrices(KEYS, fn as never, NOW, 30);
  assert.ok(r.ok && r.source === 'navasan' && r.usedFallback);
});

test('only one provider configured: only that one is called', async () => {
  const m = mockFetch({ 'navasan.tech': okJson(navasan()), 'brsapi.ir': okJson(brs()) });
  const r = await getPrices({ NAVASAN_KEY: 'k' }, m.fn, NOW);
  assert.ok(r.ok && r.source === 'navasan');
  assert.equal(m.calls.length, 1);
  assert.ok(m.calls[0].url.includes('navasan.tech'));
});

test('PRICE_PRIMARY selects provider order', () => {
  assert.deepEqual(providerOrder({}), ['brsapi', 'navasan']);
  assert.deepEqual(providerOrder({ PRICE_PRIMARY: 'navasan' }), ['navasan', 'brsapi']);
});
