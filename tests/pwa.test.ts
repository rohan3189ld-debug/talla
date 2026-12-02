import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

// ---------------------------------------------------------------- manifest
const manifest = JSON.parse(read('public/manifest.webmanifest'));

test('manifest: required fields, standalone, RTL Persian', () => {
  assert.ok(manifest.name && manifest.short_name);
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.lang, 'fa');
  assert.equal(manifest.dir, 'rtl');
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
  assert.ok(manifest.short_name.length <= 12);
});

for (const base of ['https://app.test/', 'https://app.test/zarin/']) {
  test(`manifest: start_url is inside scope and relative URLs resolve under ${base}`, () => {
    const manifestUrl = new URL('manifest.webmanifest', base);
    const scope = new URL(manifest.scope, manifestUrl);
    const start = new URL(manifest.start_url, manifestUrl);
    assert.equal(scope.href, base);
    assert.ok(start.href.startsWith(scope.href), `${start.href} not in ${scope.href}`);
    assert.equal(start.pathname, new URL(base).pathname);
    for (const icon of manifest.icons) assert.ok(new URL(icon.src, manifestUrl).href.startsWith(scope.href));
  });
}

test('manifest: icons exist, real sizes match, any + maskable present', async () => {
  const purposes = new Set<string>();
  for (const icon of manifest.icons) {
    const file = join(root, 'public', icon.src);
    assert.ok(existsSync(file), `${icon.src} missing`);
    const meta = await sharp(file).metadata();
    const [w, h] = icon.sizes.split('x').map(Number);
    assert.equal(meta.width, w);
    assert.equal(meta.height, h);
    assert.equal(meta.format, 'png');
    assert.equal(icon.type, 'image/png');
    purposes.add(icon.purpose);
  }
  assert.ok(purposes.has('any') && purposes.has('maskable'));
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'));
  assert.ok(existsSync(join(root, 'public/icons/apple-touch-icon.png')));
});

test('layout: Persian, RTL, links the manifest and icons, mobile viewport, font preloaded', () => {
  const layout = read('src/app/layout.tsx');
  assert.match(layout, /lang="fa"/);
  assert.match(layout, /dir="rtl"/);
  assert.match(layout, /rel="manifest"/);
  assert.match(layout, /apple-touch-icon/);
  assert.match(layout, /viewportFit: 'cover'/);
  assert.match(layout, /Vazir-Bold\.ttf/);
  assert.ok(existsSync(join(root, 'public/fonts/Vazir-Bold.ttf')));
});

test('stamp script produces public/sw.js with a build id and no placeholder', () => {
  execFileSync('node', ['scripts/stamp-sw.mjs'], { cwd: root, env: { ...process.env, VERCEL_GIT_COMMIT_SHA: 'abcdef1234567' } });
  const sw = read('public/sw.js');
  assert.ok(!sw.includes('__BUILD_ID__'));
  assert.ok(sw.includes("const BUILD = 'abcdef1234'"));
});

// ---------------------------------------------------------------- service worker (simulated environment)
type Handler = (e: unknown) => void;

function makeEnv(scope: string, shellHtml: string, buildId = 'T1', existing: Map<string, Map<string, Response>> = new Map()) {
  const origin = new URL(scope).origin;
  const listeners: Record<string, Handler> = {};
  const stores = existing;
  const state = { online: true, skipWaitingCalled: false, fetched: [] as string[] };
  const network = new Map<string, () => Response | Promise<Response>>();

  const urlOf = (r: unknown) => (typeof r === 'string' ? r : (r as { url: string }).url);
  const mkCache = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    return {
      put: async (r: unknown, res: Response) => { m.set(urlOf(r), res); },
      match: async (r: unknown) => m.get(urlOf(r))?.clone(),
      add: async (r: unknown) => { const res = await env.fetch(r); if (!res.ok) throw new Error('add failed'); m.set(urlOf(r), res); },
    };
  };
  const env: Record<string, unknown> & { fetch: (r: unknown) => Promise<Response> } = {
    fetch: async (r: unknown) => {
      const url = urlOf(r);
      state.fetched.push(url);
      if (!state.online) throw new TypeError('Failed to fetch');
      const make = network.get(url) ?? network.get(url.split('?')[0]);
      return make ? await make() : new Response('not found', { status: 404 });
    },
  };
  const caches = {
    keys: async () => [...stores.keys()],
    open: async (n: string) => mkCache(n),
    delete: async (n: string) => stores.delete(n),
  };
  const self = {
    registration: { scope },
    location: { origin },
    addEventListener: (t: string, fn: Handler) => { listeners[t] = fn; },
    clients: { claim: async () => {} },
    skipWaiting: () => { state.skipWaitingCalled = true; },
  };
  const code = read('sw/sw.template.js').replaceAll('__BUILD_ID__', buildId);
  // Shrink timeouts so the "slow network" path is testable.
  const fastTimeout = (fn: () => void, _ms: number) => setTimeout(fn, 5);
  vm.runInNewContext(code, {
    self, caches, fetch: env.fetch, URL, Request, Response, Promise, Set, Array, Error, setTimeout: fastTimeout, clearTimeout, console,
  });

  const path = (p: string) => new URL(p, scope).href;
  network.set(scope, () => new Response(shellHtml, { status: 200, headers: { 'Content-Type': 'text/html' } }));
  for (const p of ['manifest.webmanifest', 'offline.html', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/Vazir-Bold.ttf'])
    network.set(path(p), () => new Response('x:' + p, { status: 200 }));

  async function fire(type: 'install' | 'activate') {
    const waits: Promise<unknown>[] = [];
    listeners[type]({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  }
  async function request(url: string, init: { method?: string; mode?: string } = {}) {
    let responded: Promise<Response> | null = null;
    listeners.fetch({
      request: { url, method: init.method ?? 'GET', mode: init.mode ?? 'cors' },
      respondWith: (p: Promise<Response>) => { responded = p; },
    });
    return responded === null ? null : await (responded as Promise<Response>);
  }
  return { listeners, stores, state, network, fire, request, path, origin, cacheName: `zarin-${buildId}` };
}

for (const scope of ['https://app.test/', 'https://app.test/zarin/']) {
  const prefix = new URL(scope).pathname;
  const shell = `<!doctype html><html><head><link rel="stylesheet" href="${prefix}_next/static/css/app.css"></head>` +
    `<body>ZARIN-SHELL<script src="${prefix}_next/static/chunks/main-abc.js"></script>` +
    `<script>self.__next_f.push([1,"${prefix}_next/static/chunks/page-def.js"])</script></body></html>`;

  test(`sw [${scope}] install: precaches shell, icons, font, manifest and referenced Next assets; no auto skipWaiting`, async () => {
    const e = makeEnv(scope, shell);
    for (const a of ['_next/static/css/app.css', '_next/static/chunks/main-abc.js', '_next/static/chunks/page-def.js'])
      e.network.set(new URL(prefix + a, e.origin).href, () => new Response('asset', { status: 200 }));
    await e.fire('install');
    const cache = e.stores.get(e.cacheName)!;
    const keys = [...cache.keys()];
    for (const p of ['manifest.webmanifest', 'offline.html', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/Vazir-Bold.ttf'])
      assert.ok(keys.includes(e.path(p)), `${p} not precached`);
    assert.ok(keys.includes(scope), 'shell not cached');
    for (const a of ['_next/static/css/app.css', '_next/static/chunks/main-abc.js', '_next/static/chunks/page-def.js'])
      assert.ok(keys.includes(new URL(prefix + a, e.origin).href), `${a} not precached`);
    assert.equal(e.state.skipWaitingCalled, false);
  });

  test(`sw [${scope}] install fails (and keeps old worker) when the shell cannot be fetched`, async () => {
    const e = makeEnv(scope, shell);
    e.network.set(scope, () => new Response('err', { status: 500 }));
    await assert.rejects(() => e.fire('install'));
  });

  test(`sw [${scope}] activate: removes old zarin caches only`, async () => {
    const e = makeEnv(scope, shell, 'NEW');
    e.stores.set('zarin-OLD1', new Map());
    e.stores.set('zarin-OLD2', new Map());
    e.stores.set('someone-elses', new Map());
    await e.fire('install');
    await e.fire('activate');
    const names = [...e.stores.keys()].sort();
    assert.deepEqual(names, ['someone-elses', 'zarin-NEW']);
  });

  test(`sw [${scope}] never touches API calls, non-GET, or cross-origin requests`, async () => {
    const e = makeEnv(scope, shell);
    await e.fire('install');
    assert.equal(await e.request(e.path('api/price')), null);
    assert.equal(await e.request(e.path('api/price?x=1')), null);
    assert.equal(await e.request(e.path('anything'), { method: 'POST' }), null);
    assert.equal(await e.request('https://elsewhere.test/x.js'), null);
    // and nothing from /api/ ever lands in the cache
    const keys = [...(e.stores.get(e.cacheName)?.keys() ?? [])];
    assert.ok(!keys.some((k) => k.includes('/api/')));
  });

  test(`sw [${scope}] navigation online: returns network page and refreshes cached shell (also for ?source=pwa)`, async () => {
    const e = makeEnv(scope, shell);
    await e.fire('install');
    e.network.set(scope, () => new Response('NEW-SHELL', { status: 200 }));
    const res = await e.request(scope + '?source=pwa', { mode: 'navigate' });
    assert.equal(await res!.text(), 'NEW-SHELL');
    const cached = await e.stores.get(e.cacheName)!.get(scope)!.text();
    assert.equal(cached, 'NEW-SHELL');
  });

  test(`sw [${scope}] navigation offline: serves the cached app shell (never a blank/raw page)`, async () => {
    const e = makeEnv(scope, shell);
    await e.fire('install');
    e.state.online = false;
    for (const url of [scope, scope + '?source=pwa']) {
      const res = await e.request(url, { mode: 'navigate' });
      assert.match(await res!.text(), /ZARIN-SHELL/);
    }
  });

  test(`sw [${scope}] navigation with a hanging network falls back to the cached shell after the timeout`, async () => {
    const e = makeEnv(scope, shell);
    await e.fire('install');
    e.network.set(scope, () => new Promise<Response>(() => {})); // never settles
    const res = await e.request(scope, { mode: 'navigate' });
    assert.match(await res!.text(), /ZARIN-SHELL/);
  });

  test(`sw [${scope}] navigation offline with nothing cached -> offline.html, not a crash`, async () => {
    const e = makeEnv(scope, shell);
    await e.fire('install');
    e.stores.get(e.cacheName)!.delete(scope);
    e.state.online = false;
    const res = await e.request(scope, { mode: 'navigate' });
    assert.equal(await res!.text(), 'x:offline.html');
  });

  test(`sw [${scope}] static assets are served from cache offline; unknown assets fail cleanly`, async () => {
    const e = makeEnv(scope, shell);
    e.network.set(new URL(prefix + '_next/static/chunks/main-abc.js', e.origin).href, () => new Response('JS', { status: 200 }));
    await e.fire('install');
    e.state.online = false;
    const hit = await e.request(new URL(prefix + '_next/static/chunks/main-abc.js', e.origin).href);
    assert.equal(await hit!.text(), 'JS');
    const font = await e.request(e.path('fonts/Vazir-Bold.ttf'));
    assert.equal(await font!.text(), 'x:fonts/Vazir-Bold.ttf');
    const miss = await e.request(e.path('_next/static/chunks/unknown.js'));
    assert.equal(miss!.status, 504);
  });

  test(`sw [${scope}] SKIP_WAITING message activates the waiting worker`, async () => {
    const e = makeEnv(scope, shell);
    e.listeners.message({ data: { type: 'SKIP_WAITING' } });
    assert.equal(e.state.skipWaitingCalled, true);
    const e2 = makeEnv(scope, shell);
    e2.listeners.message({ data: { type: 'other' } });
    assert.equal(e2.state.skipWaitingCalled, false);
  });
}
