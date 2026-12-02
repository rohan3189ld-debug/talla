/**
 * All money inside the engine is an integer number of RIAL.
 * 1 Toman = 10 Rial. Conversion happens only here, at the edges (input / display).
 */
export type Currency = 'toman' | 'rial';
export const RIAL_PER_TOMAN = 10;

export function currencyLabel(c: Currency): string {
  return c === 'toman' ? 'تومان' : 'ریال';
}

/** Amount typed by the user in `c` -> integer Rial. */
export function toRial(amount: number, c: Currency): number {
  return Math.round(c === 'toman' ? amount * RIAL_PER_TOMAN : amount);
}

/** Integer Rial -> number in the display currency. */
export function fromRial(rial: number, c: Currency): number {
  return c === 'toman' ? rial / RIAL_PER_TOMAN : rial;
}

/** Toman price (provider data) -> integer Rial. */
export function tomanToRial(toman: number): number {
  return Math.round(toman * RIAL_PER_TOMAN);
}

/** Rounds Rial to a whole Toman (multiple of 10) so every displayed line is exact in both units. */
export function roundToToman(rial: number): number {
  return Math.round(rial / RIAL_PER_TOMAN) * RIAL_PER_TOMAN;
}
