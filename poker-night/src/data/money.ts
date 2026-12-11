import type { Agorot } from './types';

export const ILS = (shekels: number): Agorot => Math.round(shekels * 100);

/** ₪1,250 or ₪12.50 – always LTR-safe, minus sign is a real minus. */
export function money(a: Agorot, sign = false): string {
  const abs = Math.abs(Math.round(a));
  const frac = abs % 100 !== 0;
  const n = (abs / 100).toLocaleString('en-US', {
    minimumFractionDigits: frac ? 2 : 0,
    maximumFractionDigits: 2,
  });
  const pre = a < 0 ? '−' : sign && a > 0 ? '+' : '';
  return `${pre}₪${n}`;
}

/** Parse user input like "50", "50.5", "1,200", "₪ 80" → agorot, or null if invalid. */
export function parseMoney(input: string): Agorot | null {
  const clean = input.replace(/[₪,\s]/g, '').replace(/[٫]/g, '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const v = Math.round(parseFloat(clean) * 100);
  return Number.isFinite(v) ? v : null;
}

export const pct = (part: number, whole: number) => (whole <= 0 ? 0 : Math.max(0, Math.min(1, part / whole)));
