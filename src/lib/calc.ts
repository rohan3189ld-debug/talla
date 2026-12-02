import { GOLD_TYPES, GoldTypeId, MESGHAL_GRAMS } from './goldTypes';
import { roundToToman } from './money';

export type MakingFeeMethod = 'percent' | 'per_gram' | 'total';

export interface CalcInput {
  type: GoldTypeId;
  /** Market price in RIAL per gram. */
  priceRial: number;
  /** Gold weight in grams. */
  quantity: number;
  /** Purity per mille; only used by categories where the user enters it. */
  purity?: number;
  makingFee: {
    method: MakingFeeMethod;
    /** percent (0-100) for 'percent'; RIAL per gram for 'per_gram'; RIAL total for 'total'. */
    value: number;
  };
  /** Seller profit percent, applied to (gold value + making fee). */
  sellerProfitPercent: number;
  tax: { enabled: boolean; ratePercent: number };
}

export interface CalcResult {
  goldValue: number;      // Rial, multiple of 10
  makingFee: number;
  sellerProfit: number;
  profitBase: number;     // gold value + making fee
  taxableAmount: number;  // making fee + seller profit (never the gold itself)
  taxRatePercent: number;
  tax: number;
  total: number;
  extrasApplied: boolean;
  grams: number | null;
}

export class CalcError extends Error {
  constructor(public code: string, message: string) { super(message); this.name = 'CalcError'; }
}

const isPos = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const isPct = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100;

/** Returns a Persian error message, or null when the input is valid. */
export function validateInput(i: CalcInput): string | null {
  const def = GOLD_TYPES[i.type];
  if (!def) return 'نوع طلا نامعتبر است.';
  if (!isPos(i.priceRial)) return 'قیمت را وارد کنید.';
  if (!isPos(i.quantity)) return 'وزن را وارد کنید.';
  if (def.fixedPurity === null) {
    const p = i.purity ?? def.defaultPurity;
    if (!(Number.isFinite(p) && p > 0 && p <= 1000)) return 'عیار باید بین ۱ تا ۱۰۰۰ (هزارم) باشد.';
  }
  if (def.appliesExtras) {
    if (!(Number.isFinite(i.makingFee.value) && i.makingFee.value >= 0)) return 'مقدار اجرت نامعتبر است.';
    if (i.makingFee.method === 'percent' && !isPct(i.makingFee.value)) return 'درصد اجرت باید بین ۰ تا ۱۰۰ باشد.';
    if (!isPct(i.sellerProfitPercent)) return 'درصد سود فروشنده باید بین ۰ تا ۱۰۰ باشد.';
    if (!isPct(i.tax.ratePercent)) return 'نرخ مالیات باید بین ۰ تا ۱۰۰ باشد.';
  }
  return null;
}

export function calculate(i: CalcInput): CalcResult {
  const err = validateInput(i);
  if (err) throw new CalcError('INVALID_INPUT', err);
  const def = GOLD_TYPES[i.type];

  let rawGold: number;
  let grams: number | null = null;
  grams = i.quantity;
  const purity = def.fixedPurity ?? i.purity ?? def.defaultPurity;
  const factor = purity / def.referencePurity;
  rawGold = i.priceRial * grams * factor;
  const goldValue = roundToToman(rawGold);

  if (!def.appliesExtras) {
    return {
      goldValue, makingFee: 0, sellerProfit: 0, profitBase: goldValue, taxableAmount: 0,
      taxRatePercent: 0, tax: 0, total: goldValue, extrasApplied: false, grams,
    };
  }

  let rawFee: number;
  switch (i.makingFee.method) {
    case 'percent': rawFee = goldValue * i.makingFee.value / 100; break;
    case 'per_gram': rawFee = i.makingFee.value * (grams as number); break;
    case 'total': rawFee = i.makingFee.value; break;
  }
  const makingFee = roundToToman(rawFee);
  const profitBase = goldValue + makingFee;
  const sellerProfit = roundToToman(profitBase * i.sellerProfitPercent / 100);
  const taxableAmount = makingFee + sellerProfit;
  const taxRatePercent = i.tax.enabled ? i.tax.ratePercent : 0;
  const tax = i.tax.enabled ? roundToToman(taxableAmount * i.tax.ratePercent / 100) : 0;
  const total = goldValue + makingFee + sellerProfit + tax;

  return { goldValue, makingFee, sellerProfit, profitBase, taxableAmount, taxRatePercent, tax, total, extrasApplied: true, grams };
}
