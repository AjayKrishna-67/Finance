import { isValidDate } from './dates';
import { MAX_AMOUNT, formatRupees } from './money';
import type { Entry, EntryType } from './types';

export type EntryError = 'amount_invalid' | 'date_invalid' | 'date_future' | 'balance_negative';

export interface Row {
  entry: Entry;
  /** The person's balance after this entry. */
  balance: number;
}

export type Change =
  | { kind: 'add'; entry: Entry }
  | { kind: 'replace'; entry: Entry }
  | { kind: 'remove'; id: string };

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** A new array, oldest first: by date, then creation time, then id. */
export function sortEntries(entries: Entry[]): Entry[] {
  return [...entries].sort(
    (a, b) =>
      compareText(a.date, b.date) ||
      compareText(a.createdAt, b.createdAt) ||
      compareText(a.id, b.id),
  );
}

/** One person's entries, oldest first, each with the balance after it. */
export function runningBalance(entries: Entry[]): Row[] {
  let balance = 0;
  return sortEntries(entries).map((entry) => {
    balance += entry.type === 'given' ? entry.amount : -entry.amount;
    return { entry, balance };
  });
}

export function totals(entries: Entry[]): { given: number; paid: number; balance: number } {
  let given = 0;
  let paid = 0;
  for (const entry of entries) {
    if (entry.type === 'given') given += entry.amount;
    else paid += entry.amount;
  }
  return { given, paid, balance: given - paid };
}

/** Index, in sorted order, of the first row below zero. -1 when there is none. */
export function firstNegativeRow(entries: Entry[]): number {
  return runningBalance(entries).findIndex((row) => row.balance < 0);
}

function entryError(entry: Entry, today: string): EntryError | null {
  const { amount, date } = entry;
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_AMOUNT) return 'amount_invalid';
  if (!isValidDate(date)) return 'date_invalid';
  if (date > today) return 'date_future';
  return null;
}

function applyChange(existing: Entry[], change: Change): Entry[] {
  switch (change.kind) {
    case 'add':
      return [...existing, change.entry];
    case 'replace':
      return existing.map((entry) => (entry.id === change.entry.id ? change.entry : entry));
    case 'remove':
      return existing.filter((entry) => entry.id !== change.id);
  }
}

/**
 * Says whether a change to one person's entries is allowed. On failure,
 * `balance` is the person's balance before the change.
 */
export function checkChange(
  existing: Entry[],
  change: Change,
  today: string,
): { ok: true } | { ok: false; error: EntryError; balance: number } {
  let error = change.kind === 'remove' ? null : entryError(change.entry, today);
  if (!error && firstNegativeRow(applyChange(existing, change)) !== -1) {
    error = 'balance_negative';
  }
  return error ? { ok: false, error, balance: totals(existing).balance } : { ok: true };
}

export function entryErrorMessage(error: EntryError, type: EntryType, balance: number): string {
  switch (error) {
    case 'amount_invalid':
      return 'Enter a whole amount more than 0.';
    case 'date_invalid':
      return 'Choose a date.';
    case 'date_future':
      return 'Date cannot be after today.';
    case 'balance_negative':
      return type === 'paid'
        ? `Payment is more than the balance. Balance is ${formatRupees(balance)}.`
        : 'This change would make the balance go below zero.';
  }
}
