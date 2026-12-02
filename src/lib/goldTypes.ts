export type GoldTypeId = 'gold18' | 'gold24';
export type CoinId = 'emami' | 'bahar' | 'half' | 'quarter' | 'gram';
export type PriceKey =
  | 'gold18' | 'gold24' | 'melted'
  | 'coin_emami' | 'coin_bahar' | 'coin_half' | 'coin_quarter' | 'coin_gram';
/** What the quoted market price is "per". Mixing these up is the classic bug, so it is explicit. */
export type PriceUnit = 'gram';

export const MESGHAL_GRAMS = 4.6083;

export interface GoldTypeDef {
  id: GoldTypeId;
  label: string;
  priceUnit: PriceUnit;
  /** Purity (per mille) the quoted market price refers to. */
  referencePurity: number;
  /** Fixed purity for this category, or null when the user enters it. */
  fixedPurity: number | null;
  defaultPurity: number;
  /** Making fee, seller profit and the configured tax estimate apply. */
  appliesExtras: boolean;
  priceLabel: string;
  quantityLabel: string;
  hint: string;
}

export const GOLD_TYPES: Record<GoldTypeId, GoldTypeDef> = {
  gold18: {
    id: 'gold18', label: '۱۸ عیار', priceUnit: 'gram', referencePurity: 750, fixedPurity: 750, defaultPurity: 750,
    appliesExtras: true, priceLabel: 'قیمت هر گرم طلای ۱۸ عیار', quantityLabel: 'وزن (گرم)', hint: '',
  },
  gold24: {
    id: 'gold24', label: '۲۴ عیار', priceUnit: 'gram', referencePurity: 1000, fixedPurity: 1000, defaultPurity: 1000,
    appliesExtras: true, priceLabel: 'قیمت هر گرم طلای ۲۴ عیار', quantityLabel: 'وزن (گرم)', hint: '',
  },
};

export const GOLD_TYPE_ORDER: GoldTypeId[] = ['gold18', 'gold24'];

export const COINS: Record<CoinId, { label: string; key: PriceKey }> = {
  emami: { label: 'امامی', key: 'coin_emami' },
  bahar: { label: 'بهار آزادی', key: 'coin_bahar' },
  half: { label: 'نیم', key: 'coin_half' },
  quarter: { label: 'ربع', key: 'coin_quarter' },
  gram: { label: 'گرمی', key: 'coin_gram' },
};
export const COIN_ORDER: CoinId[] = ['emami', 'bahar', 'half', 'quarter', 'gram'];

/** Which provider price feeds a given category/coin. */
export function priceKeyFor(type: GoldTypeId): PriceKey {
  switch (type) {
    case 'gold18': return 'gold18';
    case 'gold24': return 'gold24';
  }
}
