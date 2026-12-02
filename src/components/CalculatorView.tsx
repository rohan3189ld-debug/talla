'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { CalcError, CalcInput, CalcResult, calculate } from '../lib/calc';
import { GOLD_TYPES, GOLD_TYPE_ORDER, GoldTypeId, priceKeyFor } from '../lib/goldTypes';
import { Currency, currencyLabel, fromRial, toRial } from '../lib/money';
import { Settings } from '../lib/settings';
import { formatDecimal, formatInteger, groupInputDigits, normalizeDigits, parseNumber, toPersianDigits } from '../lib/digits';
import { formatAge, formatDateTime, formatJalaliDate } from '../lib/jalali';
import { freshness } from '../lib/price/freshness';
import { HistoryRecord, newId } from '../lib/history';
import { Segmented } from './ui';
import type { usePrices } from './hooks';

type Prices = ReturnType<typeof usePrices>;

interface Snapshot {
  result: CalcResult;
  currency: Currency;
  type: GoldTypeId;
  label: string;
  quantity: number;
  purity: number | null;
  priceRial: number;
  calcDate: Date;
}

const SOURCE_NAMES: Record<string, string> = { brsapi: 'BRSApi', navasan: 'نوسان' };

export default function CalculatorView({
  settings, prices, onSaveHistory, onOpenCompare,
}: {
  settings: Settings; prices: Prices; onSaveHistory: (r: HistoryRecord) => void; onOpenCompare: () => void;
}) {
  const [typeOverride, setTypeOverride] = useState<GoldTypeId | null>(null);
  const type = typeOverride ?? settings.defaultType;
  const def = GOLD_TYPES[type];
  const currency = settings.currency;

  const [manualPrice, setManualPrice] = useState<string | null>(null);
  const [quantityText, setQuantityText] = useState('');
  const [purityText, setPurityText] = useState('۷۵۰');
  const [error, setError] = useState('');
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const resultRef = useRef<HTMLElement | null>(null);

  // Market price (Toman) for the selected category; 24k may be derived from 18k and is labelled as such.
  const key = priceKeyFor(type);
  const live = prices.stored?.prices ?? {};
  let marketToman: number | undefined = live[key];
  let derived = false;
  if (marketToman === undefined && key === 'gold24' && live.gold18) {
    marketToman = Math.round((live.gold18 * 4) / 3);
    derived = true;
  }
  const marketDisplay = marketToman === undefined ? '' : formatInteger(fromRial(marketToman * 10, currency));
  const priceText = manualPrice ?? marketDisplay;

  useEffect(() => { setSnap(null); setError(''); }, [type, currency]);

  const stale = prices.stored ? freshness(prices.stored.fetchedAt, prices.now) === 'stale' : false;

  const onType = (t: GoldTypeId) => {
    setTypeOverride(t); setManualPrice(null); setQuantityText(''); setSnap(null); setError('');
    if (GOLD_TYPES[t].fixedPurity === null) setPurityText('۷۵۰');
  };

  const run = () => {
    setError('');
    const priceAmount = parseNumber(priceText);
    const qty = parseNumber(quantityText);
    const purityNum = def.fixedPurity === null ? parseNumber(purityText) : null;
    const feeValue =
      settings.makingFeeMethod === 'percent' ? settings.makingFeePercent
      : settings.makingFeeMethod === 'per_gram' ? settings.makingFeePerGramRial
      : settings.makingFeeTotalRial;
    const input: CalcInput = {
      type,
      priceRial: priceAmount === null ? NaN : toRial(priceAmount, currency),
      quantity: qty === null ? NaN : qty,
      purity: purityNum ?? undefined,
      makingFee: { method: settings.makingFeeMethod, value: feeValue },
      sellerProfitPercent: settings.sellerProfitPercent,
      tax: { enabled: settings.taxEnabled, ratePercent: settings.taxRatePercent },
    };
    try {
      const result = calculate(input);
      const label = def.label;
      const calcDate = new Date();
      setSnap({ result, currency, type, label, quantity: input.quantity, purity: purityNum, priceRial: input.priceRial, calcDate });
      onSaveHistory({
        id: newId(calcDate.getTime()), ts: calcDate.getTime(), type, label, quantity: input.quantity,
        quantityUnit: 'gram', priceRial: input.priceRial, totalRial: result.total,
      });
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (e) {
      setSnap(null);
      setError(e instanceof CalcError ? e.message : 'خطا در محاسبه. ورودی‌ها را بررسی کنید.');
    }
  };

  const priceInfo = useMemo(() => {
    const st = prices.stored;
    if (manualPrice !== null) return <span><span className="badge-live">دستی</span>قیمت را خودتان وارد کرده‌اید.</span>;
    if (derived) return <span><span className="badge-stale">تخمینی</span>از قیمت ۱۸ عیار محاسبه شده؛ برای دقت، قیمت واقعی را وارد کنید.</span>;
    if (!st || marketToman === undefined) {
      if (prices.status === 'loading') return <span>در حال دریافت قیمت…</span>;
      if (prices.status === 'unconfigured') return <span>قیمت زنده تنظیم نشده است. قیمت را خودتان وارد کنید.</span>;
      return <span>قیمت زنده در دسترس نیست. قیمت را خودتان وارد کنید.</span>;
    }
    const at = new Date(st.fetchedAt);
    if (stale) {
      return (
        <span>
          <span className="badge-stale">قیمت قدیمی</span>
          آخرین بروزرسانی: {formatDateTime(at)} ({formatAge(at, prices.now)})
        </span>
      );
    }
    return (
      <span>
        <span className="badge-live">قیمت زنده</span>
        بروزرسانی: {formatAge(at, prices.now)} · {SOURCE_NAMES[st.source] ?? st.source}
      </span>
    );
  }, [prices.stored, prices.status, prices.now, manualPrice, derived, marketToman, stale]);

  return (
    <main>
      <section className="card" aria-label="نوع طلا">
        <span className="label">نوع طلا</span>
        <div className="chips" role="radiogroup" aria-label="نوع طلا">
          {GOLD_TYPE_ORDER.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={type === t} className="chip" onClick={() => onType(t)}>
              {GOLD_TYPES[t].label}
            </button>
          ))}
        </div>
        {def.hint ? <p className="hint">{def.hint}</p> : null}
      </section>

      <section className="card">
        <div className="field">
          <label className="label" htmlFor="price">{def.priceLabel}</label>
          <div className="input-wrap">
            <input id="price" className="input" inputMode="numeric" autoComplete="off" placeholder="۰" value={priceText}
              onChange={(e) => { setManualPrice(groupInputDigits(e.target.value)); setSnap(null); }} />
            <span className="unit">{currencyLabel(currency)}</span>
          </div>
          <div className="pricebar">
            <div>{priceInfo}</div>
            <button type="button" className="refresh" onClick={() => void prices.refresh()} disabled={prices.status === 'loading'}>
              {prices.status === 'loading' ? '…' : 'بروزرسانی'}
            </button>
          </div>
          {manualPrice !== null && marketToman !== undefined && !derived && (
            <button type="button" className="linkbtn" onClick={() => setManualPrice(null)}>بازگرداندن قیمت بازار</button>
          )}
        </div>

        <div className="field">
          <label className="label" htmlFor="qty">{def.quantityLabel}</label>
          <div className="input-wrap">
            <input id="qty" className="input" inputMode="decimal" autoComplete="off" placeholder="۰"
              value={quantityText}
              onChange={(e) => {
                const raw = normalizeDigits(e.target.value).replace(/[^\d.]/g, '');
                setQuantityText(toPersianDigits(raw)); setSnap(null);
              }} />
            <span className="unit">گرم</span>
          </div>
        </div>

        {def.fixedPurity === null && (
          <div className="field">
            <label className="label" htmlFor="purity">عیار (هزارم)</label>
            <div className="input-wrap">
              <input id="purity" className="input plain" inputMode="numeric" autoComplete="off" value={purityText}
                onChange={(e) => { setPurityText(toPersianDigits(normalizeDigits(e.target.value).replace(/\D/g, '').slice(0, 4))); setSnap(null); }} />
            </div>
            <p className="hint">مثلاً ۷۵۰ برای ۱۸ عیار، ۹۰۰ برای ۲۱٫۶ عیار، ۸۷۵ برای ۲۱ عیار.</p>
          </div>
        )}

        <button type="button" className="btn" onClick={run}>محاسبه</button>
        {error ? <p className="error" role="alert">{error}</p> : null}
      </section>

      {snap && <ResultCard snap={snap} refEl={resultRef} />}

      <button type="button" className="linkbtn" onClick={onOpenCompare}>مقایسه پیشنهاد چند فروشنده</button>
    </main>
  );
}

function ResultCard({ snap, refEl }: { snap: Snapshot; refEl: RefObject<HTMLElement | null> }) {
  const { result: r, currency, type } = snap;
  const def = GOLD_TYPES[type];
  const money = (rial: number) => formatInteger(fromRial(rial, currency));
  const cur = currencyLabel(currency);
  const unitPrice = `${money(snap.priceRial)} ${cur}`;

  const purity = def.fixedPurity ?? snap.purity ?? def.defaultPurity;
  const basis = `${formatDecimal(snap.quantity)} گرم · عیار ${formatInteger(purity)} · قیمت هر گرم ${unitPrice}`;

  return (
    <section className="card result" ref={refEl} aria-live="polite">
      <div className="total-label">مبلغ قابل پرداخت ({snap.label})</div>
      <div className="total">{money(r.total)}<small>{cur}</small></div>
      <dl className="rows">
        <div className="row">
          <dt>ارزش طلا<span className="sub">{basis}</span></dt>
          <dd>{money(r.goldValue)}</dd>
        </div>
        {r.extrasApplied ? (
          <>
            <div className="row"><dt>اجرت ساخت</dt><dd>{money(r.makingFee)}</dd></div>
            <div className="row">
              <dt>سود فروشنده<span className="sub">محاسبه روی (ارزش طلا + اجرت): {money(r.profitBase)}</span></dt>
              <dd>{money(r.sellerProfit)}</dd>
            </div>
            <div className="row"><dt>مالیات</dt><dd>{money(r.tax)}</dd></div>
          </>
        ) : null}
        <div className="row final"><dt>مبلغ نهایی</dt><dd>{money(r.total)} {cur}</dd></div>
      </dl>
      {r.extrasApplied ? (
        <div className="taxbox">
          {r.taxRatePercent > 0 ? (
            <>
              مالیاتِ برآوردی: {formatDecimal(r.taxRatePercent, 2)}٪ × (اجرت ساخت + سود فروشنده)<br />
              مبلغ مشمول مالیات (اجرت + سود فروشنده): {money(r.taxableAmount)} {cur}<br />
              مالیات: {money(r.taxableAmount)} × {formatDecimal(r.taxRatePercent, 2)}٪ = {money(r.tax)} {cur}<br />
              تاریخ محاسبه: {formatJalaliDate(snap.calcDate)}
            </>
          ) : (
            <>مالیات در تنظیمات غیرفعال است یا نرخ آن صفر است. تاریخ محاسبه: {formatJalaliDate(snap.calcDate)}</>
          )}
        </div>
      ) : (
        <div className="taxbox">برای این نوع، اجرت، سود فروشنده و مالیات اضافه نمی‌شود.</div>
      )}
    </section>
  );
}
