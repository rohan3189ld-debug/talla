'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BASE_PATH } from '../lib/base';
import { KEYS, readJson, writeJson } from '../lib/storage';
import { PriceMap, PriceResponse, StoredPrices } from '../lib/price/types';

export type PriceStatus = 'idle' | 'loading' | 'ok' | 'error' | 'unconfigured';

function isStored(v: unknown): v is StoredPrices {
  const s = v as StoredPrices | null;
  return !!s && typeof s.fetchedAt === 'string' && Number.isFinite(Date.parse(s.fetchedAt)) &&
    !!s.prices && typeof s.prices === 'object' && typeof s.prices.gold18 === 'number' && s.prices.gold18 > 0;
}

/** Loads the cached price instantly, then refreshes from /api/price. Failures never break the calculator. */
export function usePrices() {
  const [stored, setStored] = useState<StoredPrices | null>(null);
  const [status, setStatus] = useState<PriceStatus>('idle');
  const [now, setNow] = useState<Date>(() => new Date());
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setStatus('loading');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch(`${BASE_PATH}/api/price`, { cache: 'no-store', signal: ctrl.signal });
      const body = (await res.json()) as PriceResponse;
      if (body && body.ok && isStored({ source: body.source, fetchedAt: body.fetchedAt, prices: body.prices })) {
        const next: StoredPrices = { source: body.source, fetchedAt: body.fetchedAt, prices: body.prices as PriceMap };
        writeJson(KEYS.prices, next);
        setStored(next);
        setStatus('ok');
      } else if (body && !body.ok && body.error === 'NOT_CONFIGURED') {
        setStatus('unconfigured');
      } else {
        setStatus('error');
      }
    } catch {
      setStatus('error');
    } finally {
      clearTimeout(timer);
      busy.current = false;
      setNow(new Date());
    }
  }, []);

  useEffect(() => {
    const cached = readJson<StoredPrices>(KEYS.prices);
    if (isStored(cached)) setStored(cached);
    void refresh();
    const tick = setInterval(() => setNow(new Date()), 30_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') { setNow(new Date()); void refresh(); }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [refresh]);

  return { stored, status, now, refresh };
}

/** Registers the service worker (production only) and exposes a non-intrusive "update ready" state. */
export function useServiceWorker() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    let reloading = false;
    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    let reg: ServiceWorkerRegistration | undefined;
    navigator.serviceWorker
      .register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` })
      .then((r) => {
        reg = r;
        if (r.waiting && navigator.serviceWorker.controller) setWaiting(r.waiting);
        r.addEventListener('updatefound', () => {
          const w = r.installing;
          if (!w) return;
          w.addEventListener('statechange', () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) setWaiting(w);
          });
        });
      })
      .catch(() => { /* the app keeps working without a service worker */ });

    const onVisible = () => { if (document.visibilityState === 'visible') reg?.update().catch(() => {}); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const applyUpdate = useCallback(() => waiting?.postMessage({ type: 'SKIP_WAITING' }), [waiting]);
  return { updateReady: waiting !== null, applyUpdate };
}
