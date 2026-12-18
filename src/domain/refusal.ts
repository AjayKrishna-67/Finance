import { runningBalance, totals } from './ledger';
import { formatRupees } from './money';
import type { Entry } from './types';

export interface Refusal {
  /** The input to correct. */
  field: 'amount' | 'date';
  message: string;
}

/**
 * Says why a payment that `checkChange` refused with `balance_negative` does
 * not fit. `existing` is all entries of the person. A payment with the `id` of
 * one of them is an edit of it, so its old amount is added back first.
 */
export function paymentRefusal(
  existing: Entry[],
  payment: { id?: string; amount: number; date: string },
): Refusal {
  const old = existing.find((entry) => entry.id === payment.id);
  const others = existing.filter((entry) => entry !== old);
  const fitsToday = totals(others).balance;

  // A payment of nothing marks the place in the ledger. The real payment lowers
  // the balance there and in every later row, so the lowest of them is the limit.
  const marker: Entry = {
    id: 'new',
    personId: '',
    mode: 'cash',
    note: '',
    // A new entry comes after the others of its date.
    createdAt: '9999-12-31T00:00:00.000Z',
    updatedAt: '',
    ...old,
    type: 'paid',
    amount: 0,
    date: payment.date,
  };
  const rows = runningBalance([...others, marker]);
  const place = rows.findIndex((row) => row.entry === marker);
  const fitsDate = Math.min(...rows.slice(place).map((row) => row.balance));

  if (fitsToday <= 0) {
    return { field: 'amount', message: 'The balance is ₹0. There is nothing to collect.' };
  }
  if (payment.amount <= fitsToday || fitsDate <= 0) {
    return {
      field: 'date',
      message: 'On this date the balance was less than this payment. Check the date.',
    };
  }
  const most = `The most you can enter is ${formatRupees(fitsDate)}.`;
  if (fitsDate < fitsToday) {
    return { field: 'amount', message: `Payment is more than the balance on this date. ${most}` };
  }
  return {
    field: 'amount',
    message: old
      ? `Payment is more than the balance. ${most}`
      : `Payment is more than the balance. Balance is ${formatRupees(fitsDate)}.`,
  };
}
