import { formatDate, todayLocal } from '@/domain/dates';
import { runningBalance, totals } from '@/domain/ledger';
import type { Entry, Mode, Person } from '@/domain/types';

import { amountCell, writeWorkbook } from './workbook';

const MAX_NAME_LENGTH = 40;

const MODE_NAMES: Record<Mode, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };

/** The person's name as a part of a file name. */
function forFileName(personName: string): string {
  const cleaned = personName
    // \p{M} keeps the vowel signs of Tamil, Hindi and other Indian scripts,
    // which are marks and not letters.
    .replace(/[^\p{L}\p{M}\p{Nd}\s_-]/gu, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-/, '');
  // Array.from splits by whole characters, so the cut cannot break one in two.
  const name = Array.from(cleaned).slice(0, MAX_NAME_LENGTH).join('').replace(/-$/, '');
  return name || 'person';
}

/**
 * Two people can have the same name, and the file of one must never take the
 * place of the other's. So a number is added for a person whose name was already
 * used by one of `addedBefore`: the names of everybody added before them.
 */
export function statementFileName(
  personName: string,
  savedAt: Date,
  addedBefore: string[] = [],
): string {
  // Android sees "Ravi" and "ravi" as one file name.
  const used = new Set<string>();
  let name = '';
  for (const each of [...addedBefore, personName]) {
    const plain = forFileName(each);
    name = plain;
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${plain}-${n}`;
    used.add(name.toLowerCase());
  }
  return `Statement-${name}-${todayLocal(savedAt)}.xlsx`;
}

/**
 * One person's account, made to be sent to that person. It must never hold
 * `person.note`, which is the owner's own note about them.
 */
export function buildStatement(person: Person, entries: Entry[], savedAt: Date): Uint8Array {
  const { given, paid, balance } = totals(entries);
  return writeWorkbook(
    [
      {
        name: 'Statement',
        rows: [
          [person.name],
          [person.phone || null],
          ['Given', amountCell(given)],
          ['Paid', amountCell(paid)],
          ['Balance', amountCell(balance)],
          [],
          ['Name', 'Date', 'Given', 'Paid', 'Balance', 'Mode', 'Note'],
          ...runningBalance(entries).map(({ entry, balance: after }) => [
            person.name,
            formatDate(entry.date),
            entry.type === 'given' ? amountCell(entry.amount) : null,
            entry.type === 'paid' ? amountCell(entry.amount) : null,
            amountCell(after),
            MODE_NAMES[entry.mode],
            entry.note || null,
          ]),
        ],
        widths: [26, 14, 14, 14, 14, 8, 30],
      },
    ],
    savedAt,
  );
}
