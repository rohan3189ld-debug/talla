'use client';
import { useState } from 'react';
import { Currency, currencyLabel } from '../lib/money';
import { formatInteger, groupInputDigits, parseNumber } from '../lib/digits';

export default function CompareView({ currency }: { currency: Currency }) {
  const [quotes, setQuotes] = useState<string[]>(['', '', '']);
  const values = quotes.map((q) => parseNumber(q));
  const valid = values.filter((v): v is number => v !== null && v > 0);
  const min = valid.length >= 2 ? Math.min(...valid) : null;
  const cur = currencyLabel(currency);

  return (
    <main>
      <p className="hint" style={{ marginTop: 0 }}>
        مبلغ نهایی پیشنهاد هر فروشنده را برای همان وزن و همان مدل وارد کنید ({cur}).
      </p>
      {quotes.map((q, i) => {
        const v = values[i];
        const best = min !== null && v !== null && v === min;
        return (
          <div key={i} className={`card ${best ? 'cheapest' : ''}`}>
            <label className="label" htmlFor={`q${i}`}>فروشنده {formatInteger(i + 1)}</label>
            <div className="input-wrap">
              <input id={`q${i}`} className="input" inputMode="numeric" autoComplete="off" placeholder="۰" value={q}
                onChange={(e) => setQuotes((prev) => prev.map((p, j) => (j === i ? groupInputDigits(e.target.value) : p)))} />
              <span className="unit">{cur}</span>
            </div>
            {min !== null && v !== null && v > 0 && (
              <p className="hint">
                {best ? 'ارزان‌ترین پیشنهاد' : `${formatInteger(v - min)} ${cur} گران‌تر از ارزان‌ترین`}
              </p>
            )}
          </div>
        );
      })}
    </main>
  );
}
