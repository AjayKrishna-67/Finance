import { formatDate, todayLocal } from '@/domain/dates';
import { totals } from '@/domain/ledger';
import type { AllData, Entry, Person } from '@/domain/types';

import { amountCell, writeWorkbook, type Cell } from './workbook';

export const BACKUP_APP = 'Vishwa';
/** Raise this when a change to the sheets would stop an older app reading them. */
export const BACKUP_FORMAT_VERSION = 1;

export const PEOPLE_COLUMNS = [
  'id',
  'name',
  'phone',
  'note',
  'next_due_date',
  'reminder_on',
  'created_at',
  'updated_at',
] as const;

export const ENTRY_COLUMNS = [
  'id',
  'person_id',
  'type',
  'amount',
  'date',
  'mode',
  'note',
  'created_at',
  'updated_at',
] as const;

type Columns<C extends string> = Record<C, Cell>;

function personColumns(person: Person): Columns<(typeof PEOPLE_COLUMNS)[number]> {
  return {
    id: person.id,
    name: person.name,
    phone: person.phone || null,
    note: person.note || null,
    next_due_date: person.nextDueDate,
    reminder_on: person.reminderOn ? 1 : 0,
    created_at: person.createdAt,
    updated_at: person.updatedAt,
  };
}

function entryColumns(entry: Entry): Columns<(typeof ENTRY_COLUMNS)[number]> {
  return {
    id: entry.id,
    person_id: entry.personId,
    type: entry.type,
    amount: entry.amount,
    date: entry.date,
    mode: entry.mode,
    note: entry.note || null,
    created_at: entry.createdAt,
    updated_at: entry.updatedAt,
  };
}

function table<C extends string>(columns: readonly C[], records: Columns<C>[]): Cell[][] {
  return [[...columns], ...records.map((record) => columns.map((column) => record[column]))];
}

function summaryRows({ people, entries }: AllData): Cell[][] {
  const entriesOf = new Map<string, Entry[]>(people.map((person) => [person.id, []]));
  for (const entry of entries) entriesOf.get(entry.personId)?.push(entry);

  const amounts = (some: Entry[]): Cell[] => {
    const { given, paid, balance } = totals(some);
    return [amountCell(given), amountCell(paid), amountCell(balance)];
  };
  const byName = people
    .map((person) => ({ person, key: person.name.toLowerCase() }))
    .sort((a, b) => (a.key === b.key ? 0 : a.key < b.key ? -1 : 1));

  return [
    ['Name', 'Phone', 'Given', 'Paid', 'Balance', 'Next due'],
    ...byName.map(({ person }) => [
      person.name,
      person.phone || null,
      ...amounts(entriesOf.get(person.id) ?? []),
      person.nextDueDate && formatDate(person.nextDueDate),
    ]),
    ['Total', null, ...amounts(entries), null],
  ];
}

export function backupFileName(savedAt: Date): string {
  return `${BACKUP_APP}-backup-${todayLocal(savedAt)}.xlsx`;
}

/** The full Excel file: a summary to read, then everything a restore needs. */
export function buildBackup(data: AllData, savedAt: Date): Uint8Array {
  return writeWorkbook(
    [
      { name: 'Summary', rows: summaryRows(data), widths: [26, 18, 14, 14, 14, 14] },
      {
        name: 'People',
        rows: table(PEOPLE_COLUMNS, data.people.map(personColumns)),
        widths: [38, 26, 18, 30, 14, 12, 26, 26],
      },
      {
        name: 'Entries',
        rows: table(ENTRY_COLUMNS, data.entries.map(entryColumns)),
        widths: [38, 38, 8, 14, 12, 8, 30, 26, 26],
      },
      {
        name: 'Info',
        rows: [
          ['key', 'value'],
          ['app', BACKUP_APP],
          ['format_version', BACKUP_FORMAT_VERSION],
          ['saved_at', savedAt.toISOString()],
          ['people_count', data.people.length],
          ['entry_count', data.entries.length],
        ],
        widths: [16, 26],
      },
    ],
    savedAt,
  );
}
