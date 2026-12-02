import { CoinId, COIN_ORDER, GOLD_TYPE_ORDER, GoldTypeId } from './goldTypes';
import { Currency } from './money';
import { MakingFeeMethod } from './calc';

export interface Settings {
  defaultType: GoldTypeId;
  defaultCoin: CoinId;
  currency: Currency;
  makingFeeMethod: MakingFeeMethod;
  makingFeePercent: number;        // %
  makingFeePerGramRial: number;    // Rial per gram
  makingFeeTotalRial: number;      // Rial
  sellerProfitPercent: number;     // %
  taxEnabled: boolean;
  taxRatePercent: number;          // %
}

export const DEFAULT_SETTINGS: Settings = {
  defaultType: 'gold18',
  defaultCoin: 'emami',
  currency: 'toman',
  makingFeeMethod: 'percent',
  makingFeePercent: 10,
  makingFeePerGramRial: 0,
  makingFeeTotalRial: 0,
  sellerProfitPercent: 7,
  taxEnabled: true,
  taxRatePercent: 0,
};

const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fallback;

/** Merges stored/unknown data over the defaults, dropping anything invalid. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  return {
    defaultType: GOLD_TYPE_ORDER.includes(r.defaultType as GoldTypeId) ? (r.defaultType as GoldTypeId) : d.defaultType,
    defaultCoin: COIN_ORDER.includes(r.defaultCoin as CoinId) ? (r.defaultCoin as CoinId) : d.defaultCoin,
    currency: r.currency === 'rial' || r.currency === 'toman' ? r.currency : d.currency,
    makingFeeMethod: ['percent', 'per_gram', 'total'].includes(r.makingFeeMethod as string)
      ? (r.makingFeeMethod as MakingFeeMethod) : d.makingFeeMethod,
    makingFeePercent: num(r.makingFeePercent, 0, 100, d.makingFeePercent),
    makingFeePerGramRial: num(r.makingFeePerGramRial, 0, 1e13, d.makingFeePerGramRial),
    makingFeeTotalRial: num(r.makingFeeTotalRial, 0, 1e14, d.makingFeeTotalRial),
    sellerProfitPercent: num(r.sellerProfitPercent, 0, 100, d.sellerProfitPercent),
    taxEnabled: typeof r.taxEnabled === 'boolean' ? r.taxEnabled : d.taxEnabled,
    taxRatePercent: num(r.taxRatePercent, 0, 100, d.taxRatePercent),
  };
}
