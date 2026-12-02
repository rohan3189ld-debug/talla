import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromRial, roundToToman, tomanToRial, toRial, currencyLabel } from '../src/lib/money';
import { formatInteger, groupInputDigits, normalizeDigits, parseNumber, toPersianDigits } from '../src/lib/digits';
import { formatAge, formatJalaliDate } from '../src/lib/jalali';

test('Toman <-> Rial conversion is exact (1 Toman = 10 Rial)', () => {
  assert.equal(toRial(1234, 'toman'), 12340);
  assert.equal(toRial(12340, 'rial'), 12340);
  assert.equal(fromRial(12340, 'toman'), 1234);
  assert.equal(fromRial(12340, 'rial'), 12340);
  assert.equal(tomanToRial(17_924_900), 179_249_000);
  assert.equal(toRial(12.5, 'toman'), 125);
  for (const n of [1, 999, 17_000_000, 179_480_000]) assert.equal(fromRial(toRial(n, 'toman'), 'toman'), n);
});

test('roundToToman', () => {
  assert.equal(roundToToman(14), 10);
  assert.equal(roundToToman(15), 20);
  assert.equal(roundToToman(100), 100);
});

test('currency labels', () => {
  assert.equal(currencyLabel('toman'), 'تومان');
  assert.equal(currencyLabel('rial'), 'ریال');
});

test('digit normalisation and parsing (Persian, Arabic, Latin, separators)', () => {
  assert.equal(normalizeDigits('۱٬۲۵۰٫۵'), '1250.5');
  assert.equal(normalizeDigits('٣٫٥'), '3.5');
  assert.equal(parseNumber('۱۷٬۰۰۰٬۰۰۰'), 17_000_000);
  assert.equal(parseNumber('3.456'), 3.456);
  assert.equal(parseNumber(' ۲٫۵ '), 2.5);
  assert.equal(parseNumber(''), null);
  assert.equal(parseNumber('abc'), null);
  assert.equal(parseNumber('-5'), null);
  assert.equal(parseNumber('1.2.3'), null);
  assert.equal(parseNumber('.'), null);
});

test('Persian number formatting', () => {
  assert.equal(formatInteger(1250000), '۱٬۲۵۰٬۰۰۰');
  assert.equal(toPersianDigits('12.5'), '۱۲.۵');
  assert.equal(groupInputDigits('17000000'), '۱۷٬۰۰۰٬۰۰۰');
  assert.equal(groupInputDigits('abc'), '');
});

test('Jalali date uses Asia/Tehran and the Persian calendar', () => {
  assert.equal(formatJalaliDate(new Date('2026-12-02T12:00:00Z')), '۱۴۰۵/۰۹/۱۱');
});

test('age text', () => {
  const now = new Date('2026-12-02T12:00:00Z');
  assert.equal(formatAge(new Date('2026-12-02T11:57:00Z'), now), '۳ دقیقه پیش');
  assert.equal(formatAge(new Date('2026-12-02T09:00:00Z'), now), '۳ ساعت پیش');
  assert.equal(formatAge(new Date('2026-12-02T11:59:50Z'), now), 'همین الان');
});
