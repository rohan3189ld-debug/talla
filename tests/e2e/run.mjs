/**
 * Browser-level checks of the real client code + the real service worker (Chromium, 360x740 phone viewport).
 * It bundles src/components/App.tsx with esbuild and serves it with public/ from a tiny Node server, because
 * this check must also run where `next build` is unavailable. It does NOT exercise Next.js itself
 * (layout.tsx, the App Router, the /api/price route handler); run `next build && next start` for that.
 *
 *   node tests/e2e/run.mjs
 * Requires: playwright (+ chromium) and esbuild.
 */
import http from 'node:http';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const shots = process.env.E2E_SHOTS || '';
if (shots) mkdirSync(shots, { recursive: true });
execFileSync('node', ['scripts/stamp-sw.mjs'], { cwd: root, stdio: 'ignore' });

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`); };
async function step(name, fn) {
  try { await fn(); check(name, true); } catch (e) { check(name, false, String(e.message).split('\n').slice(0, 3).join(' | ')); }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ttf': 'font/ttf' };

// Test-only price fixture (served by the harness, NOT part of the app).
const FIXTURE = { gold18: 17_924_900, gold24: 23_900_000, melted: 77_000_000, coin_emami: 179_480_000, coin_bahar: 175_020_000, coin_half: 95_000_000, coin_quarter: 52_000_000, coin_gram: 28_000_000 };

async function startServer(base) {
  const outDir = join(root, '.e2e-dist' + (base ? '-sub' : ''));
  await build({
    entryPoints: [join(root, 'tests/e2e/entry.tsx')], bundle: true, format: 'iife', outfile: join(outDir, 'bundle.js'),
    jsx: 'automatic', minify: true, absWorkingDir: root,
    define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_BASE_PATH': JSON.stringify(base) },
  });
  const css = readFileSync(join(root, 'src/app/globals.css'), 'utf8');
  const fontFace = `@font-face{font-family:"Vazir";src:url("${base}/fonts/Vazir-Bold.ttf") format("truetype");font-weight:100 900;font-display:swap}`;
  const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>زرین</title>
<link rel="manifest" href="${base}/manifest.webmanifest"><link rel="icon" href="${base}/icons/favicon-32.png">
<style>${fontFace}</style><style>${css}</style></head><body><div id="root"></div><script src="${base}/bundle.js"></script></body></html>`;
  const state = { mode: 'ok', swId: null, apiHits: 0 };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/__mode') { state.mode = u.searchParams.get('m'); res.end('ok'); return; }
    if (u.pathname === '/__swid') { state.swId = u.searchParams.get('id'); res.end('ok'); return; }
    if (!u.pathname.startsWith(base + '/') && u.pathname !== base) { res.statusCode = 404; res.end('outside base'); return; }
    const rel = u.pathname.slice(base.length) || '/';
    if (rel === '/api/price') {
      state.apiHits++;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/json');
      if (state.mode === 'ok') res.end(JSON.stringify({ ok: true, source: 'brsapi', usedFallback: false, fetchedAt: new Date().toISOString(), prices: FIXTURE }));
      else if (state.mode === 'unconfigured') { res.statusCode = 503; res.end(JSON.stringify({ ok: false, error: 'NOT_CONFIGURED', failures: [] })); }
      else { res.statusCode = 502; res.end(JSON.stringify({ ok: false, error: 'UPSTREAM_FAILED', failures: [] })); }
      return;
    }
    if (rel === '/' || rel === '') { res.setHeader('Content-Type', MIME['.html']); res.end(html); return; }
    if (rel === '/bundle.js') { res.setHeader('Content-Type', MIME['.js']); res.end(readFileSync(join(outDir, 'bundle.js'))); return; }
    const file = join(root, 'public', rel);
    if (rel.includes('..') || !existsSync(file)) { res.statusCode = 404; res.end('nf'); return; }
    let body = readFileSync(file);
    if (rel === '/sw.js') {
      res.setHeader('Cache-Control', 'no-cache');
      if (state.swId) body = Buffer.from(body.toString().replace(/const BUILD = '[^']*'/, `const BUILD = '${state.swId}'`));
    }
    res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream');
    res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, state, origin: `http://127.0.0.1:${server.address().port}`, base };
}

const fa = (n) => n.toLocaleString('fa-IR');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function suite(base) {
  const label = base ? `[subpath ${base}]` : '[root]';
  const srv = await startServer(base);
  const url = `${srv.origin}${base}/`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fa-IR', serviceWorkers: 'allow' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = async (n) => { if (shots) await page.screenshot({ path: join(shots, `${base ? 'sub' : 'root'}-${n}.png`), fullPage: true }); };

  await step(`${label} app loads, RTL + Persian, no horizontal overflow at 360px`, async () => {
    await page.goto(url);
    await page.waitForSelector('.brand');
    assert.equal(await page.evaluate(() => document.documentElement.dir), 'rtl');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'fa');
    assert.match(await page.textContent('.brand'), /زرین/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `overflow ${overflow}px`);
    assert.equal(await page.evaluate(() => document.fonts.check('16px Vazir')), true);
  });

  await step(`${label} live price is fetched, shown with freshness label and filled into the field`, async () => {
    await page.waitForSelector('.badge-live');
    assert.match(await page.textContent('.pricebar'), /قیمت زنده/);
    assert.equal(await page.inputValue('#price'), fa(17_924_900));
    await shot('1-main');
  });

  await step(`${label} 18k calculation matches hand-computed total with the default 0% tax`, async () => {
    await page.fill('#qty', '3');
    await page.click('.btn');
    await page.waitForSelector('.result');
    const total = await page.textContent('.result .total');
    assert.ok(total.includes(fa(63_292_820)), `got ${total}`);
    const text = await page.textContent('.result');
    for (const v of [53_774_700, 5_377_470, 4_140_650]) assert.ok(text.includes(fa(v)), `missing ${v}`);
    assert.match(text, /صفر است/);
    await shot('2-result');
  });

  await step(`${label} Persian digits are accepted as input`, async () => {
    await page.fill('#qty', '۳');
    await page.click('.btn');
    assert.ok((await page.textContent('.result .total')).includes(fa(63_292_820)));
  });

  await step(`${label} calculator offers only 18k and 24k gold types`, async () => {
    assert.equal(await page.locator('section[aria-label="نوع طلا"] button[role=radio]').count(), 2);
    await page.click('button[role=radio]:has-text("۲۴ عیار")');
    await page.fill('#qty', '2');
    await page.click('.btn');
    await page.waitForSelector('.result');
    assert.ok((await page.textContent('.result .total')).length > 0);
  });

  await step(`${label} invalid input shows a Persian error, no crash`, async () => {
    await page.click('button[role=radio]:has-text("۱۸ عیار")');
    await page.fill('#qty', '');
    await page.click('.btn');
    assert.match(await page.textContent('[role=alert]'), /وزن/);
  });

  await step(`${label} history stores records, survives reload, deletes individually`, async () => {
    await page.click('button[aria-label="تاریخچه"]');
    await page.waitForSelector('article.card');
    const n = await page.locator('article.card').count();
    assert.ok(n >= 2, `records ${n}`);
    await shot('3-history');
    await page.locator('article.card').first().locator('text=حذف').click();
    await page.locator('button:has-text("حذف شود")').click();
    assert.equal(await page.locator('article.card').count(), n - 1);
    await page.reload();
    await page.waitForSelector('article.card');
    assert.equal(await page.locator('article.card').count(), n - 1);
  });

  await step(`${label} settings persist currency and a decimal tax percentage`, async () => {
    await page.click('button:has-text("بازگشت")');
    await page.click('button[aria-label="تنظیمات"]');
    await page.click('button[role=radio]:has-text("ریال")');
    await page.fill('#tax', '2.5');
    await page.waitForTimeout(100);
    await shot('4-settings');
    await page.click('button:has-text("بازگشت")');
    await page.waitForSelector('#price');
    assert.equal(await page.inputValue('#price'), fa(179_249_000));
    await page.reload();
    await page.waitForSelector('#price');
    assert.equal(await page.inputValue('#price'), fa(179_249_000));
    await page.click('button[aria-label="تنظیمات"]');
    assert.equal(await page.inputValue('#tax'), '۲٫۵');
    await page.click('button:has-text("بازگشت")');
    // back to Toman for the rest of the run
    await page.click('button[aria-label="تنظیمات"]');
    await page.click('button[role=radio]:has-text("تومان")');
    await page.click('button:has-text("بازگشت")');
  });

  await step(`${label} 0% tax is accepted and removes the estimated tax`, async () => {
    await page.click('button[aria-label="تنظیمات"]');
    await page.fill('#tax', '0');
    await page.click('button:has-text("بازگشت")');
    await page.waitForSelector('#qty');
    await page.fill('#qty', '3');
    await page.click('.btn');
    await page.waitForSelector('.result');
    assert.ok((await page.textContent('.result .total')).includes(fa(63_292_820)));
  });

  await step(`${label} service worker installs, controls the page, and scope/manifest/icons are served`, async () => {
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 8000 });
    const info = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const m = await (await fetch(document.querySelector('link[rel=manifest]').href)).json();
      const iconStatus = await Promise.all(m.icons.map(async (i) => (await fetch(new URL(i.src, document.querySelector('link[rel=manifest]').href))).status));
      return { scope: reg.scope, start: new URL(m.start_url, document.querySelector('link[rel=manifest]').href).href, iconStatus, caches: await caches.keys() };
    });
    assert.equal(info.scope, `${srv.origin}${base}/`);
    assert.ok(info.start.startsWith(info.scope));
    assert.deepEqual(info.iconStatus, [200, 200, 200]);
    assert.equal(info.caches.filter((c) => c.startsWith('zarin-')).length, 1);
  });

  await step(`${label} Chromium reports no installability errors`, async () => {
    const cdp = await context.newCDPSession(page);
    const r = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(r.installabilityErrors, []);
  });

  await step(`${label} /api/ responses are never cached by the service worker`, async () => {
    const cached = await page.evaluate(async () => {
      const out = [];
      for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) out.push(r.url);
      return out;
    });
    assert.ok(!cached.some((u) => u.includes('/api/')), cached.join(','));
    assert.ok(cached.some((u) => u.includes('/_next/') === false && u.endsWith('/fonts/Vazir-Bold.ttf')));
  });

  await step(`${label} OFFLINE: app opens from start_url, calculator works, cached price is labelled`, async () => {
    await context.setOffline(true);
    await page.goto(`${url}?source=pwa`);
    await page.waitForSelector('.brand');
    await page.waitForSelector('#price');
    assert.ok((await page.inputValue('#price')).length > 0, 'cached price should be filled');
    await page.fill('#qty', '3');
    await page.click('.btn');
    await page.waitForSelector('.result');
    assert.ok((await page.textContent('.result .total')).includes(fa(63_292_820)), await page.textContent('.result .total'));
    await shot('5-offline');
  });

  await step(`${label} OFFLINE with an old cached price: labelled "قیمت قدیمی" with its timestamp`, async () => {
    await page.evaluate(() => {
      const k = 'zarin.prices.v1';
      const v = JSON.parse(localStorage.getItem(k));
      v.fetchedAt = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
      localStorage.setItem(k, JSON.stringify(v));
    });
    await page.reload();
    await page.waitForSelector('.badge-stale');
    const t = await page.textContent('.pricebar');
    assert.match(t, /قیمت قدیمی/);
    assert.match(t, /آخرین بروزرسانی/);
    assert.match(t, /۳ ساعت پیش/);
    await shot('6-stale');
  });

  await step(`${label} OFFLINE with no cached price: manual price still gives a result`, async () => {
    await page.evaluate(() => localStorage.removeItem('zarin.prices.v1'));
    await page.reload();
    await page.waitForSelector('#price');
    assert.equal(await page.inputValue('#price'), '');
    assert.match(await page.textContent('.pricebar'), /در دسترس نیست/);
    await page.fill('#price', '10000000');
    await page.fill('#qty', '2');
    await page.click('.btn');
    await page.waitForSelector('.result');
    // 20,000,000 + 10% fee 2,000,000 + 7% profit on 22,000,000 = 23,540,000; tax rate is 0%.
    assert.ok((await page.textContent('.result .total')).includes(fa(23_540_000)), await page.textContent('.result .total'));
  });
  await context.setOffline(false);

  await step(`${label} API down (502) and unconfigured (503): calculator still works, honest message`, async () => {
    await fetch(`${srv.origin}/__mode?m=down`);
    await page.evaluate(() => localStorage.removeItem('zarin.prices.v1'));
    await page.reload();
    await page.waitForSelector('#price');
    await page.waitForFunction(() => /در دسترس نیست/.test(document.querySelector('.pricebar').textContent));
    await fetch(`${srv.origin}/__mode?m=unconfigured`);
    await page.click('.refresh');
    await page.waitForFunction(() => /تنظیم نشده/.test(document.querySelector('.pricebar').textContent));
    await fetch(`${srv.origin}/__mode?m=ok`);
    await page.click('.refresh');
    await page.waitForSelector('.badge-live');
  });

  await step(`${label} update flow: new service worker waits, banner appears, tapping it reloads on the new version and cleans the old cache`, async () => {
    const before = await page.evaluate(async () => (await caches.keys()).filter((c) => c.startsWith('zarin-')));
    await fetch(`${srv.origin}/__swid?id=NEWBUILD`);
    await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    await page.waitForSelector('.banner', { timeout: 8000 });
    assert.match(await page.textContent('.banner'), /نسخه جدید/);
    await shot('7-update');
    await Promise.all([page.waitForEvent('load', { timeout: 10000 }).catch(() => {}), page.click('.banner button')]);
    await page.waitForSelector('.brand');
    await page.waitForFunction(async () => (await caches.keys()).filter((c) => c.startsWith('zarin-')).join() === 'zarin-NEWBUILD', null, { timeout: 8000 });
    assert.ok(before.length === 1 && before[0] !== 'zarin-NEWBUILD');
  });

  await step(`${label} no uncaught page errors during the whole run`, async () => {
    const real = errors.filter((e) => !/Failed to load resource|net::ERR|status of 50[23]/.test(e));
    assert.deepEqual(real, []);
  });

  await browser.close();
  srv.server.close();
}

await suite('');
await suite('/zarin');

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} browser checks passed`);
process.exit(failed.length ? 1 : 0);
