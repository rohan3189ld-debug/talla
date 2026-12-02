import { PriceKey } from '../goldTypes';

/** Prices in TOMAN (integers), keyed by category. Unit per key: gold = gram, melted = mesghal, coin = one coin. */
export type PriceMap = Partial<Record<PriceKey, number>>;

export type ProviderId = 'brsapi' | 'navasan';

export type PriceResponse =
  | { ok: true; source: ProviderId; usedFallback: boolean; fetchedAt: string; prices: PriceMap }
  | { ok: false; error: 'NOT_CONFIGURED' | 'UPSTREAM_FAILED'; failures: { provider: ProviderId; reason: string }[] };

export interface StoredPrices {
  source: ProviderId;
  fetchedAt: string; // ISO
  prices: PriceMap;
}
