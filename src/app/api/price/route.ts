import { getPrices } from '../../../lib/price/fetchPrices';

// Always executed on the server per request; keys never reach the browser.
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const result = await getPrices(
    {
      BRSAPI_KEY: process.env.BRSAPI_KEY,
      NAVASAN_KEY: process.env.NAVASAN_KEY,
      PRICE_PRIMARY: process.env.PRICE_PRIMARY,
    },
    (url, init) => fetch(url, init),
  );
  const status = result.ok ? 200 : result.error === 'NOT_CONFIGURED' ? 503 : 502;
  return Response.json(result, {
    status,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}
