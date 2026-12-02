/* ZARIN service worker. __BUILD_ID__ is stamped by scripts/stamp-sw.mjs at build time. */
const BUILD = '__BUILD_ID__';
const CACHE_PREFIX = 'zarin-';
const CACHE = CACHE_PREFIX + BUILD;
const SCOPE = self.registration.scope; // always ends with "/", works under any sub-path
const SCOPE_PATH = new URL(SCOPE).pathname;
const API_PATH = SCOPE_PATH + 'api/';
const SHELL = SCOPE; // the app shell is the scope root document
const PRECACHE = ['manifest.webmanifest', 'offline.html', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/Vazir-Bold.ttf']
  .map((p) => new URL(p, SCOPE).href);
const NAV_TIMEOUT_MS = 4000;

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Shell HTML is required; if it cannot be fetched the install fails and the old worker stays.
    const shellRes = await fetch(new Request(SHELL, { cache: 'reload' }));
    if (!shellRes.ok) throw new Error('shell fetch failed: ' + shellRes.status);
    const html = await shellRes.clone().text();
    await cache.put(SHELL, shellRes);
    // Also precache the hashed Next.js assets the shell references so the first offline launch works.
    const found = new Set(html.match(/(?:\/[^"'\\\s)]*)?\/_next\/static\/[^"'\\\s)]+/g) || []);
    const assets = Array.from(found).map((p) => new URL(p, self.location.origin).href);
    await Promise.allSettled([...PRECACHE, ...assets].map((u) => cache.add(u)));
    // No skipWaiting() here: updates wait until the person taps "update" (or all tabs close).
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith(CACHE_PREFIX) && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Live price data (and any other API call) is never cached: let the network handle it.
  if (url.pathname.startsWith(API_PATH)) return;

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(req));
    return;
  }
  if (url.pathname.startsWith(SCOPE_PATH)) {
    event.respondWith(handleAsset(req));
  }
});

async function handleNavigation(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await withTimeout(fetch(req), NAV_TIMEOUT_MS);
    const u = new URL(req.url);
    if (res.ok && u.pathname === SCOPE_PATH) await cache.put(SHELL, res.clone());
    return res;
  } catch (_) {
    const shell = await cache.match(SHELL);
    if (shell) return shell;
    const offline = await cache.match(new URL('offline.html', SCOPE).href);
    return offline || new Response('offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

async function handleAsset(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') await cache.put(req, res.clone());
    return res;
  } catch (_) {
    return new Response('', { status: 504 });
  }
}
