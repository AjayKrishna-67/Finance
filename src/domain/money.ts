/** The largest amount one entry can hold: 99,99,99,999 rupees. */
export const MAX_AMOUNT = 999999999;

/** Whole rupees with Indian grouping: 184500 becomes "1,84,500". */
export function formatAmount(n: number): string {
  const digits = String(Math.abs(n));
  const sign = n < 0 ? '-' : '';
  // The last three digits form one group, every two digits before them another.
  const head = digits.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ',');
  const tail = digits.slice(-3);
  return sign + (head ? `${head},${tail}` : tail);
}

/** formatAmount with the rupee sign: 184500 becomes "₹1,84,500". */
export function formatRupees(n: number): string {
  return n < 0 ? `-₹${formatAmount(-n)}` : `₹${formatAmount(n)}`;
}

/**
 * Reads an amount as typed. Commas and spaces are ignored. Returns null unless
 * the rest is a whole number from 1 to MAX_AMOUNT.
 */
export function parseAmount(text: string): number | null {
  const digits = text.replace(/[,\s]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const amount = Number(digits);
  return amount >= 1 && amount <= MAX_AMOUNT ? amount : null;
}
