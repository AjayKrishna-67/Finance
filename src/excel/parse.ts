import { read, utils, type WorkBook, type WorkSheet } from 'xlsx';

import { isValidDate } from '@/domain/dates';
import { firstNegativeRow, sortEntries, totals } from '@/domain/ledger';
import { MAX_AMOUNT, formatAmount, parseAmount } from '@/domain/money';
import type { AllData, Entry, Person } from '@/domain/types';

import { BACKUP_APP, BACKUP_FORMAT_VERSION, ENTRY_COLUMNS, PEOPLE_COLUMNS } from './backup';

export interface BackupInfo {
  /** When the file was made, as an ISO time. */
  savedAt: string;
  peopleCount: number;
  entryCount: number;
  /** The sum of all balances. */
  balance: number;
}

export interface Problem {
  sheet: string;
  /** Row number as Excel shows it, or null when no single row is at fault. */
  row: number | null;
  message: string;
}

export type ParseResult =
  | { ok: true; data: AllData; info: BackupInfo }
  | { ok: false; problems: Problem[] };

const MAX_PROBLEMS = 5;

const NOT_A_BACKUP = `This file is not a ${BACKUP_APP} backup.`;
const NEWER_VERSION = 'This file was made by a newer version of the app.';

type Report = (sheet: string, row: number | null, message: string) => void;

/** One row of a sheet, its cells by column name. */
interface TableRow<C extends string> {
  row: number;
  cells: Record<C, unknown>;
}

function openWorkbook(bytes: Uint8Array): WorkBook | null {
  // An .xlsx file is a zip file, which starts with "PK". The library would try
  // to read anything else, such as a photo, as a table of text.
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return null;
  try {
    return read(bytes, {
      type: 'array',
      sheets: ['Info', 'People', 'Entries'],
      cellDates: true,
      // Find the used area from the cells themselves. The area written in the
      // file can be wrong, and rows outside it would be lost without a word.
      nodim: true,
    });
  } catch {
    return null;
  }
}

/** All rows from row 1 on, empty ones included, so index + 1 is the row number. */
function rowsOf(sheet: WorkSheet): unknown[][] {
  return utils.sheet_to_json(sheet, { header: 1, blankrows: true, UTC: true });
}

/** A cell as text. A date cell gives its ISO time, an empty cell ''. */
function text(cell: unknown): string {
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? '' : cell.toISOString();
  return cell === null || cell === undefined ? '' : String(cell);
}

/** A calendar date, from text or from a date cell. Not checked yet. */
function dateText(cell: unknown): string {
  return cell instanceof Date ? text(cell).slice(0, 10) : text(cell);
}

function isTime(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T/.test(s) && !Number.isNaN(Date.parse(s));
}

function readTable<C extends string>(
  workbook: WorkBook,
  sheet: string,
  columns: readonly C[],
  report: Report,
): TableRow<C>[] {
  const worksheet = workbook.Sheets[sheet];
  if (!worksheet) {
    report(sheet, null, 'This sheet is missing.');
    return [];
  }
  const [header = [], ...rows] = rowsOf(worksheet);
  for (const column of columns) {
    if (!header.includes(column)) report(sheet, 1, `Column "${column}" is missing.`);
  }
  const places = columns.map((column) => [column, header.indexOf(column)] as const);
  return rows
    .map((cells, index) => ({
      row: index + 2,
      cells: Object.fromEntries(
        places.map(([column, place]) => [column, cells[place]]),
      ) as Record<C, unknown>,
      // Only the known columns count: a remark beside the table is not a record.
      empty: places.every(([, place]) => text(cells[place]) === ''),
    }))
    .filter(({ empty }) => !empty);
}

/**
 * Turns rows into records and reports the first problem of each bad row.
 * `convert` returns the record, or the problem as text.
 */
function readRecords<C extends string, T>(
  sheet: string,
  rows: TableRow<C | 'id'>[],
  convert: (id: string, cells: Record<C | 'id', unknown>) => T | string,
  report: Report,
): { records: T[]; rowOfId: Map<string, number> } {
  const records: T[] = [];
  const rowOfId = new Map<string, number>();
  for (const { row, cells } of rows) {
    const id = text(cells.id);
    if (id.trim() === '') {
      report(sheet, row, 'The id is empty.');
      continue;
    }
    if (rowOfId.has(id)) {
      report(sheet, row, 'This id is used more than once.');
      continue;
    }
    rowOfId.set(id, row);
    const record = convert(id, cells);
    if (typeof record === 'string') report(sheet, row, record);
    else records.push(record);
  }
  return { records, rowOfId };
}

/** Reports, for each person, the first entry that takes the balance below zero. */
function checkBalances(entries: Entry[], rowOfId: Map<string, number>, report: Report): void {
  const byPerson = new Map<string, Entry[]>();
  for (const entry of entries) {
    const own = byPerson.get(entry.personId);
    if (own) own.push(entry);
    else byPerson.set(entry.personId, [entry]);
  }
  const badRows: number[] = [];
  for (const own of byPerson.values()) {
    const index = firstNegativeRow(own);
    if (index !== -1) badRows.push(rowOfId.get(sortEntries(own)[index].id) ?? 0);
  }
  for (const row of badRows.sort((a, b) => a - b)) {
    report('Entries', row, 'Balance goes below zero here.');
  }
}

/** Reads and checks a full Excel file. It is accepted whole or not at all. */
export function parseBackup(bytes: Uint8Array, today: string): ParseResult {
  const problems: Problem[] = [];
  const report: Report = (sheet, row, message) => problems.push({ sheet, row, message });
  const refused = (): ParseResult => ({ ok: false, problems: problems.slice(0, MAX_PROBLEMS) });

  const workbook = openWorkbook(bytes);
  const infoSheet = workbook?.Sheets.Info;
  const info = new Map(
    (infoSheet ? rowsOf(infoSheet) : []).map(([key, value]) => [text(key), text(value)]),
  );
  const version = Number(info.get('format_version'));
  const known = info.get('app') === BACKUP_APP && Number.isInteger(version) && version >= 1;
  if (!workbook || !known) {
    report('File', null, NOT_A_BACKUP);
    return refused();
  }
  if (version > BACKUP_FORMAT_VERSION) {
    report('File', null, NEWER_VERSION);
    return refused();
  }
  const savedAt = info.get('saved_at') ?? '';
  if (!isTime(savedAt)) report('Info', null, 'The saved time cannot be read.');
  const peopleRows = readTable(workbook, 'People', PEOPLE_COLUMNS, report);
  const entryRows = readTable(workbook, 'Entries', ENTRY_COLUMNS, report);
  if (problems.length > 0) return refused();

  // A row added by hand may have no time. The order of entries needs one.
  const time = (cell: unknown) => (isTime(text(cell)) ? text(cell) : savedAt);

  const people = readRecords(
    'People',
    peopleRows,
    (id, cells): Person | string => {
      const name = text(cells.name);
      const nextDueDate = dateText(cells.next_due_date);
      if (name.trim() === '') return 'The name is empty.';
      if (nextDueDate !== '' && !isValidDate(nextDueDate)) return 'Next due date is not valid.';
      return {
        id,
        name,
        phone: text(cells.phone),
        note: text(cells.note),
        nextDueDate: nextDueDate || null,
        // A spreadsheet app may turn 1 and 0 into TRUE and FALSE.
        reminderOn: !['0', 'false'].includes(text(cells.reminder_on).toLowerCase()),
        createdAt: time(cells.created_at),
        updatedAt: time(cells.updated_at),
      };
    },
    report,
  );

  const entries = readRecords(
    'Entries',
    entryRows,
    (id, cells): Entry | string => {
      const personId = text(cells.person_id);
      const type = text(cells.type);
      const amount = parseAmount(text(cells.amount));
      const date = dateText(cells.date);
      const mode = text(cells.mode);
      if (!people.rowOfId.has(personId)) return 'This person is not in the People sheet.';
      if (type !== 'given' && type !== 'paid') return 'Type must be given or paid.';
      if (amount === null) {
        return `Amount must be a whole number from 1 to ${formatAmount(MAX_AMOUNT)}.`;
      }
      if (!isValidDate(date)) return 'Date is not valid.';
      if (date > today) return 'Date cannot be after today.';
      if (mode !== 'cash' && mode !== 'upi' && mode !== 'bank') {
        return 'Mode must be cash, upi or bank.';
      }
      return {
        id,
        personId,
        type,
        amount,
        date,
        mode,
        note: text(cells.note),
        createdAt: time(cells.created_at),
        updatedAt: time(cells.updated_at),
      };
    },
    report,
  );

  // With rows left out, a balance below zero would prove nothing.
  if (problems.length === 0) checkBalances(entries.records, entries.rowOfId, report);
  if (problems.length > 0) return refused();

  return {
    ok: true,
    data: { people: people.records, entries: entries.records },
    info: {
      savedAt,
      peopleCount: people.records.length,
      entryCount: entries.records.length,
      balance: totals(entries.records).balance,
    },
  };
}
