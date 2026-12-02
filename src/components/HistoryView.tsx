'use client';
import { useState } from 'react';
import { HistoryRecord } from '../lib/history';
import { Currency, currencyLabel, fromRial } from '../lib/money';
import { formatDecimal, formatInteger } from '../lib/digits';
import { formatDateTime } from '../lib/jalali';

export default function HistoryView({
  records, currency, onDelete,
}: { records: HistoryRecord[]; currency: Currency; onDelete: (id: string) => void }) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const cur = currencyLabel(currency);
  const money = (rial: number) => formatInteger(fromRial(rial, currency));

  if (records.length === 0) return <main><p className="empty">هنوز محاسبه‌ای ذخیره نشده است.</p></main>;

  return (
    <main>
      {records.map((r) => (
        <article className="card" key={r.id}>
          <div className="hist-item">
            <div>
              <strong>{r.label}</strong>
              <div className="meta">{formatDateTime(new Date(r.ts))}</div>
              <div className="meta">
                {r.quantityUnit === 'coin' ? `${formatInteger(r.quantity)} عدد` : `${formatDecimal(r.quantity)} گرم`}
                {' · '}قیمت: {money(r.priceRial)} {cur}
              </div>
            </div>
            <div className="amount">{money(r.totalRial)}<div className="meta">{cur}</div></div>
          </div>
          <div style={{ marginTop: 8 }}>
            {confirmId === r.id ? (
              <div className="chips two">
                <button type="button" className="btn danger" onClick={() => { onDelete(r.id); setConfirmId(null); }}>حذف شود</button>
                <button type="button" className="btn secondary" onClick={() => setConfirmId(null)}>انصراف</button>
              </div>
            ) : (
              <button type="button" className="linkbtn" onClick={() => setConfirmId(r.id)}>حذف</button>
            )}
          </div>
        </article>
      ))}
    </main>
  );
}
