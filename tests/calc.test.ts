import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CalcInput, CalcError, calculate, validateInput } from '../src/lib/calc';
import { toRial } from '../src/lib/money';

const T = (toman: number) => toman * 10; // Toman -> Rial helper for readability

function base(over: Partial<CalcInput> = {}): CalcInput {
  return {
    type: 'gold18',
    priceRial: T(17_000_000),
    quantity: 3,
    makingFee: { method: 'percent', value: 10 },
    sellerProfitPercent: 7,
    tax: { enabled: true, ratePercent: 10 },
    ...over,
  };
}

test('18k: percent making fee, profit on (gold+fee), tax only on (fee+profit)', () => {
  const r = calculate(base());
  assert.equal(r.goldValue, T(51_000_000));
  assert.equal(r.makingFee, T(5_100_000));
  assert.equal(r.profitBase, T(56_100_000));
  assert.equal(r.sellerProfit, T(3_927_000));
  assert.equal(r.taxableAmount, T(9_027_000));
  assert.equal(r.tax, T(902_700));
  assert.equal(r.total, T(60_929_700));
});

test('tax is NOT applied to the gold principal', () => {
  const r = calculate(base({ makingFee: { method: 'total', value: 0 }, sellerProfitPercent: 0 }));
  assert.equal(r.taxableAmount, 0);
  assert.equal(r.tax, 0);
  assert.equal(r.total, r.goldValue);
});

test('making fee: per-gram method', () => {
  const r = calculate(base({ makingFee: { method: 'per_gram', value: T(2_000_000) } }));
  assert.equal(r.makingFee, T(6_000_000));
  assert.equal(r.sellerProfit, T(3_990_000));
  assert.equal(r.tax, T(999_000));
  assert.equal(r.total, T(61_989_000));
});

test('making fee: fixed total method (independent of weight)', () => {
  const a = calculate(base({ makingFee: { method: 'total', value: T(4_000_000) } }));
  assert.equal(a.makingFee, T(4_000_000));
  assert.equal(a.sellerProfit, T(3_850_000));
  assert.equal(a.tax, T(785_000));
  assert.equal(a.total, T(59_635_000));
  const b = calculate(base({ quantity: 6, makingFee: { method: 'total', value: T(4_000_000) } }));
  assert.equal(b.makingFee, T(4_000_000));
});

test('tax can be disabled', () => {
  const r = calculate(base({ tax: { enabled: false, ratePercent: 10 } }));
  assert.equal(r.tax, 0);
  assert.equal(r.taxRatePercent, 0);
  assert.equal(r.total, T(60_027_000));
});

test('tax rate is configurable', () => {
  const r = calculate(base({ tax: { enabled: true, ratePercent: 2.5 } }));
  assert.equal(r.tax, 225_680); // 2.5% of 9,027,000, rounded to a whole Toman
  assert.equal(r.total, r.goldValue + r.makingFee + r.sellerProfit + r.tax);
});

test('24k uses its own price, no purity scaling', () => {
  const r = calculate(base({
    type: 'gold24', priceRial: T(22_000_000), quantity: 2.5,
    makingFee: { method: 'total', value: 0 }, sellerProfitPercent: 0,
  }));
  assert.equal(r.goldValue, T(55_000_000));
  assert.equal(r.total, T(55_000_000));
});

test('Rial and Toman inputs give identical results', () => {
  const viaToman = calculate(base({ priceRial: toRial(17_000_000, 'toman') }));
  const viaRial = calculate(base({ priceRial: toRial(170_000_000, 'rial') }));
  assert.deepEqual(viaToman, viaRial);
});

test('every line is a whole Toman and lines add up exactly to the total', () => {
  const r = calculate(base({ priceRial: T(17_333_337), quantity: 3.457, sellerProfitPercent: 7.3 }));
  for (const v of [r.goldValue, r.makingFee, r.sellerProfit, r.tax, r.total]) assert.equal(v % 10, 0);
  assert.equal(r.total, r.goldValue + r.makingFee + r.sellerProfit + r.tax);
});

test('floating point: 0.3 g at a round price is exact', () => {
  const r = calculate(base({ priceRial: T(10_000_000), quantity: 0.3, makingFee: { method: 'total', value: 0 }, sellerProfitPercent: 0 }));
  assert.equal(r.goldValue, T(3_000_000));
});

test('validation: bad input is rejected with a Persian message', () => {
  assert.match(validateInput(base({ quantity: 0 })) ?? '', /وزن/);
  assert.match(validateInput(base({ priceRial: NaN })) ?? '', /قیمت/);
  assert.match(validateInput(base({ makingFee: { method: 'percent', value: 120 } })) ?? '', /درصد اجرت/);
  assert.match(validateInput(base({ sellerProfitPercent: -1 })) ?? '', /سود/);
  assert.throws(() => calculate(base({ quantity: -2 })), CalcError);
  assert.equal(validateInput(base()), null);
});
