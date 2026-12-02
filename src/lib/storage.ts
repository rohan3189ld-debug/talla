/** localStorage wrappers that never throw (private mode / quota / disabled storage). */
export function readJson<T>(key: string): T | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

export const KEYS = {
  settings: 'zarin.settings.v1',
  prices: 'zarin.prices.v1',
  history: 'zarin.history.v1',
} as const;
