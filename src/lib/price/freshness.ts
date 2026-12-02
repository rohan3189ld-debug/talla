export const STALE_AFTER_MS = 30 * 60 * 1000;

export type Freshness = 'fresh' | 'stale';

export function freshness(fetchedAtIso: string, now: Date): Freshness {
  const t = Date.parse(fetchedAtIso);
  if (!Number.isFinite(t)) return 'stale';
  return now.getTime() - t > STALE_AFTER_MS ? 'stale' : 'fresh';
}
