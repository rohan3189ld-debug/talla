# زرین (ZARIN) — ماشین حساب طلا

Persian (RTL), mobile-first gold price calculator, installable as a PWA. Next.js (App Router) + React + TypeScript.
No login, no cloud storage: settings, last valid price and history live in the browser (localStorage).

## Run locally
```bash
npm install
cp .env.example .env.local      # add at least one price-provider key (optional, see below)
npm run dev                     # http://localhost:3000   (service worker is registered in production builds only)
npm test                        # unit tests (Node built-in runner via tsx)
npm run build && npm start      # production build
npm run test:e2e                # browser checks (needs Chromium: npx playwright install chromium)
```

## Environment variables (server-side only)
| Name | Required | Meaning |
|---|---|---|
| `BRSAPI_KEY` | one of the two | key for brsapi.ir |
| `NAVASAN_KEY` | one of the two | key for navasan.tech |
| `PRICE_PRIMARY` | no | `brsapi` (default) or `navasan`; the other is the fallback |
| `NEXT_PUBLIC_BASE_PATH` | no | only for sub-path hosting, e.g. `/zarin` |

Without keys the app works with manually typed prices and says "قیمت زنده تنظیم نشده است". It never shows made-up prices.
Keys are read only inside `src/app/api/price/route.ts` and are never sent to the browser.

## Deploy (GitHub + Vercel)
1. Push to GitHub, import the repo in Vercel (framework: Next.js, defaults).
2. Project → Settings → Environment Variables: add `BRSAPI_KEY` and/or `NAVASAN_KEY` (Production), redeploy.
3. Open `https://<your-domain>/api/price` — you should see `{"ok":true,...}`.
`npm run build` runs `scripts/stamp-sw.mjs` first, which writes `public/sw.js` with a per-deploy build id so every deploy updates the service worker.

## Install on Android
1. Open the site in **Chrome** → ⋮ menu → **Install app** (or "Add to Home screen").
2. Launch it from the new "زرین" icon: it opens full-screen directly on the calculator, also without internet.
3. After a new deploy, a banner "نسخه جدید برنامه آماده است" appears; tap **به‌روزرسانی**.

## How prices are calculated
All money is integer Rial internally (1 Toman = 10 Rial); each line is rounded to a whole Toman so lines always sum to the total.
- Supported gold types are 18k and 24k. Gold value = weight × price; 18k reference purity = 750 and 24k reference purity = 1000.
- Making fee: percent of gold value, fixed per gram, or fixed total.
- Seller profit: percent of (gold value + making fee).
- Tax estimate: entered rate × (making fee + seller profit). The app starts at 0% and makes no claim about the legally applicable rate or tax basis; verify both and enter the rate you intend to use. Decimal rates and 0% are supported and saved locally.
- Making fee, seller profit, and the tax estimate apply consistently to both supported gold types.

## Project layout
```
src/app            layout, page, /api/price route handler
src/components     App shell and the 4 views (calculator, settings, history, compare)
src/lib            calc engine, money/digits/jalali helpers, settings, history, price providers (src/lib/price)
sw/sw.template.js  service worker source (stamped into public/sw.js)
public             manifest, icons, offline page, Vazir font
tests              unit tests + tests/e2e (browser)
```

## Known limitations
- Provider endpoints/response shapes (`src/lib/price/parse.ts`) follow public documentation and are tested with fixtures only; verify with a real key.
- 24k price is derived from 18k (×4/3, labelled "تخمینی") when a provider doesn't supply it.
- Tax requirements vary; confirm the appropriate rate and calculation basis before relying on an estimate.
