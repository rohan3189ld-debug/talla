import { parseBrsApi, parseNavasan } from './parse';
import { PriceMap, PriceResponse, ProviderId } from './types';

export interface PriceEnv {
  BRSAPI_KEY?: string;
  NAVASAN_KEY?: string;
  PRICE_PRIMARY?: string;
}

type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string>; cache?: 'no-store' }) => Promise<{
  ok: boolean; status: number; json(): Promise<unknown>;
}>;

interface Provider {
  id: ProviderId;
  enabled(env: PriceEnv): boolean;
  url(env: PriceEnv): string;
  parse(json: unknown): PriceMap;
}

// NOTE: endpoint URLs and response shapes follow each vendor's public documentation but have NOT been
// verified against a live account in this repository. Parsing is defensive and fixture-tested only.
const PROVIDERS: Record<ProviderId, Provider> = {
  brsapi: {
    id: 'brsapi',
    enabled: (e) => !!e.BRSAPI_KEY,
    url: (e) => `https://brsapi.ir/Api/Market/Gold_Currency.php?key=${encodeURIComponent(e.BRSAPI_KEY ?? '')}`,
    parse: parseBrsApi,
  },
  navasan: {
    id: 'navasan',
    enabled: (e) => !!e.NAVASAN_KEY,
    url: (e) => `https://api.navasan.tech/latest/?api_key=${encodeURIComponent(e.NAVASAN_KEY ?? '')}`,
    parse: parseNavasan,
  },
};

export function providerOrder(env: PriceEnv): ProviderId[] {
  return env.PRICE_PRIMARY === 'navasan' ? ['navasan', 'brsapi'] : ['brsapi', 'navasan'];
}

/** Tries the primary provider, then the fallback. Never invents data. */
export async function getPrices(
  env: PriceEnv,
  fetchImpl: FetchLike,
  now: Date = new Date(),
  timeoutMs = 6000,
): Promise<PriceResponse> {
  const order = providerOrder(env).map((id) => PROVIDERS[id]).filter((p) => p.enabled(env));
  if (order.length === 0) return { ok: false, error: 'NOT_CONFIGURED', failures: [] };

  const failures: { provider: ProviderId; reason: string }[] = [];
  for (let idx = 0; idx < order.length; idx++) {
    const p = order[idx];
    // A regular (ref'd) timer + AbortController: the abort must fire even if nothing else keeps the loop alive.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(p.url(env), { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const prices = p.parse(await res.json());
      return { ok: true, source: p.id, usedFallback: idx > 0, fetchedAt: now.toISOString(), prices };
    } catch (e) {
      // Never put the URL (it contains the API key) in the reason.
      failures.push({ provider: p.id, reason: e instanceof Error ? e.message.slice(0, 120) : 'unknown error' });
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, error: 'UPSTREAM_FAILED', failures };
}
