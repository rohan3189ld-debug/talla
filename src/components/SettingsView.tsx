'use client';
import { useState } from 'react';
import { GOLD_TYPES, GOLD_TYPE_ORDER, GoldTypeId } from '../lib/goldTypes';
import { MakingFeeMethod } from '../lib/calc';
import { Currency, currencyLabel, fromRial, toRial } from '../lib/money';
import { Settings } from '../lib/settings';
import { NumField, Segmented, Switch } from './ui';

export default function SettingsView({
  settings, onChange, onReset,
}: { settings: Settings; onChange: (p: Partial<Settings>) => void; onReset: () => void }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const cur = currencyLabel(settings.currency);
  const method = settings.makingFeeMethod;

  return (
    <main>
      <section className="card">
        <h2 className="section-title">عمومی</h2>
        <div className="field">
          <span className="label">نوع طلای پیش‌فرض</span>
          <Segmented<GoldTypeId> label="نوع طلای پیش‌فرض" value={settings.defaultType} onChange={(v) => onChange({ defaultType: v })}
            options={GOLD_TYPE_ORDER.map((t) => ({ id: t, label: GOLD_TYPES[t].label }))} />
        </div>
        <div className="field">
          <span className="label">واحد نمایش پول</span>
          <Segmented<Currency> label="واحد پول" columns="two" value={settings.currency} onChange={(v) => onChange({ currency: v })}
            options={[{ id: 'toman', label: 'تومان' }, { id: 'rial', label: 'ریال' }]} />
          <p className="hint">هر ۱ تومان برابر ۱۰ ریال است. همه مبلغ‌ها به همین واحد نمایش داده می‌شوند.</p>
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">اجرت ساخت</h2>
        <div className="field">
          <span className="label">روش محاسبه</span>
          <Segmented<MakingFeeMethod> label="روش اجرت" value={method} onChange={(v) => onChange({ makingFeeMethod: v })}
            options={[{ id: 'percent', label: 'درصدی' }, { id: 'per_gram', label: 'هر گرم' }, { id: 'total', label: 'مبلغ ثابت' }]} />
        </div>
        {method === 'percent' && (
          <NumField id="fee-pct" label="درصد اجرت" unit="درصد" value={settings.makingFeePercent} max={100}
            hint="درصد از ارزش طلا." onChange={(n) => onChange({ makingFeePercent: n })} />
        )}
        {method === 'per_gram' && (
          <NumField id="fee-gram" key={`g-${settings.currency}`} grouped label="اجرت هر گرم" unit={cur}
            value={fromRial(settings.makingFeePerGramRial, settings.currency)}
            onChange={(n) => onChange({ makingFeePerGramRial: toRial(n, settings.currency) })} />
        )}
        {method === 'total' && (
          <NumField id="fee-total" key={`t-${settings.currency}`} grouped label="اجرت (مبلغ کل)" unit={cur}
            value={fromRial(settings.makingFeeTotalRial, settings.currency)}
            onChange={(n) => onChange({ makingFeeTotalRial: toRial(n, settings.currency) })} />
        )}
      </section>

      <section className="card">
        <h2 className="section-title">سود فروشنده</h2>
        <NumField id="profit" label="درصد سود فروشنده" unit="درصد" value={settings.sellerProfitPercent} max={100}
          hint="روی مجموع (ارزش طلا + اجرت) حساب می‌شود." onChange={(n) => onChange({ sellerProfitPercent: n })} />
      </section>

      <section className="card">
        <h2 className="section-title">مالیات</h2>
        <Switch label="محاسبه مالیات" checked={settings.taxEnabled} onChange={(v) => onChange({ taxEnabled: v })} />
        <NumField id="tax" label="درصد مالیات" unit="درصد" value={settings.taxRatePercent} max={100}
          hint="درصد اعشاری و صفر پذیرفته می‌شود و خودکار در همین دستگاه ذخیره می‌شود."
          onChange={(n) => onChange({ taxRatePercent: n })} />
        <p className="hint">
          این برنامه هیچ نرخ یا مبنای قانونی را تأیید نمی‌کند: برای برآورد شفاف، مالیات = درصد واردشده × (اجرت ساخت + سود فروشنده) است.
          پیش از استفاده در خریدوفروش، نرخ و مبنای مناسب را خودتان بررسی و وارد کنید.
        </p>
      </section>

      <section className="card">
        {confirmReset ? (
          <div>
            <p style={{ marginTop: 0 }}>همه تنظیمات به حالت اولیه برگردد؟ (تاریخچه حذف نمی‌شود)</p>
            <div className="chips two">
              <button type="button" className="btn danger" onClick={() => { onReset(); setConfirmReset(false); }}>بله، برگردان</button>
              <button type="button" className="btn secondary" onClick={() => setConfirmReset(false)}>انصراف</button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn secondary" onClick={() => setConfirmReset(true)}>بازگشت به تنظیمات اولیه</button>
        )}
        <p className="footer-note">تنظیمات خودکار روی همین دستگاه ذخیره می‌شود.</p>
      </section>
    </main>
  );
}
