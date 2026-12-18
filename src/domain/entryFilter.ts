import type { Entry, EntryType } from './types';

/** An entry with the name of the person it belongs to. */
export interface EntryWithPerson extends Entry {
  personName: string;
}

export interface EntryFilter {
  /** Part of the person's name. Case and extra spaces do not matter. */
  name: string;
  type: EntryType | 'all';
  /** First and last date to show, `YYYY-MM-DD`, both included. Null means no limit. */
  from: string | null;
  to: string | null;
}

export const NO_FILTER: EntryFilter = { name: '', type: 'all', from: null, to: null };

/** Newest date first; on one date, the entry saved last comes first. */
export function newestFirst(entries: EntryWithPerson[]): EntryWithPerson[] {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });
}

/**
 * The entries that pass every part of the filter. When `from` is after `to`
 * the two are swapped, so a range picked the wrong way round still works.
 */
export function filterEntries(entries: EntryWithPerson[], filter: EntryFilter): EntryWithPerson[] {
  const name = filter.name.trim().replace(/\s+/g, ' ').toLowerCase();
  let { from, to } = filter;
  if (from !== null && to !== null && from > to) [from, to] = [to, from];
  return entries.filter(
    (entry) =>
      (filter.type === 'all' || entry.type === filter.type) &&
      (from === null || entry.date >= from) &&
      (to === null || entry.date <= to) &&
      (name === '' || entry.personName.replace(/\s+/g, ' ').toLowerCase().includes(name)),
  );
}

export function entryTotals(entries: Entry[]): { given: number; paid: number } {
  let given = 0;
  let paid = 0;
  for (const entry of entries) {
    if (entry.type === 'given') given += entry.amount;
    else paid += entry.amount;
  }
  return { given, paid };
}
