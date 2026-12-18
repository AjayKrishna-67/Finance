import { newestFirst, type EntryWithPerson } from '@/domain/entryFilter';
import { checkChange, sortEntries, totals, type Change, type EntryError } from '@/domain/ledger';
import { dueDateWhenAnswered } from '@/domain/status';
import type { AllData, Entry, EntryType, Mode, Person, PersonSummary } from '@/domain/types';
import { newId } from '@/platform/ids';

import type { SqlDb } from './types';

/** A change to a person's entries that the rules refuse. Nothing was saved. */
export class EntryRuleError extends Error {
  code: EntryError;
  /** The person's balance before the refused change. */
  balance: number;

  constructor(code: EntryError, balance: number) {
    super(code);
    this.name = 'EntryRuleError';
    this.code = code;
    this.balance = balance;
  }
}

export interface EntryInput {
  personId: string;
  type: EntryType;
  amount: number;
  date: string;
  mode: Mode;
  note: string;
}

// Rows as SQLite returns them.

interface PersonRow {
  id: string;
  name: string;
  phone: string;
  note: string;
  next_due_date: string | null;
  reminder_on: number;
  created_at: string;
  updated_at: string;
}

interface SummaryRow extends PersonRow {
  given: number;
  paid: number;
  entry_count: number;
  last_paid_date: string | null;
}

interface EntryRow {
  id: string;
  person_id: string;
  type: EntryType;
  amount: number;
  date: string;
  mode: Mode;
  note: string;
  created_at: string;
  updated_at: string;
}

function toPerson(row: PersonRow): Person {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    note: row.note,
    nextDueDate: row.next_due_date,
    reminderOn: row.reminder_on === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toSummary(row: SummaryRow): PersonSummary {
  return {
    ...toPerson(row),
    given: row.given,
    paid: row.paid,
    balance: row.given - row.paid,
    entryCount: row.entry_count,
    lastPaidDate: row.last_paid_date,
  };
}

function toEntry(row: EntryRow): Entry {
  return {
    id: row.id,
    personId: row.person_id,
    type: row.type,
    amount: row.amount,
    date: row.date,
    mode: row.mode,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cleanName(name: string): string {
  const trimmed = name.trim();
  if (trimmed === '') throw new Error('name_required');
  return trimmed;
}

function nowStamp(): string {
  return new Date(Date.now()).toISOString();
}

// People

function summarySql(where: string): string {
  return `SELECT p.*,
      COALESCE(SUM(CASE WHEN e.type = 'given' THEN e.amount END), 0) AS given,
      COALESCE(SUM(CASE WHEN e.type = 'paid' THEN e.amount END), 0) AS paid,
      COUNT(e.id) AS entry_count,
      MAX(CASE WHEN e.type = 'paid' THEN e.date END) AS last_paid_date
    FROM people p
    LEFT JOIN entries e ON e.person_id = p.id
    ${where}
    GROUP BY p.id
    ORDER BY p.created_at, p.id`;
}

async function getPerson(db: SqlDb, id: string): Promise<Person> {
  const [row] = await db.all<PersonRow>('SELECT * FROM people WHERE id = ?', [id]);
  if (!row) throw new Error('person_not_found');
  return toPerson(row);
}

async function insertPerson(db: SqlDb, person: Person): Promise<void> {
  await db.run(
    `INSERT INTO people
      (id, name, phone, note, next_due_date, reminder_on, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      person.id,
      person.name,
      person.phone,
      person.note,
      person.nextDueDate,
      person.reminderOn ? 1 : 0,
      person.createdAt,
      person.updatedAt,
    ],
  );
}

/** Everyone, in the order they were added. Use `sortPeople` for the home list. */
export async function listPeople(db: SqlDb): Promise<PersonSummary[]> {
  return (await db.all<SummaryRow>(summarySql(''))).map(toSummary);
}

export async function getPersonSummary(db: SqlDb, id: string): Promise<PersonSummary | null> {
  const [row] = await db.all<SummaryRow>(summarySql('WHERE p.id = ?'), [id]);
  return row ? toSummary(row) : null;
}

/** Throws `name_required` when the name is blank. */
export async function createPerson(
  db: SqlDb,
  input: { name: string; phone?: string; note?: string },
): Promise<Person> {
  const now = nowStamp();
  const person: Person = {
    id: newId(),
    name: cleanName(input.name),
    phone: input.phone ?? '',
    note: input.note ?? '',
    nextDueDate: null,
    reminderOn: true,
    createdAt: now,
    updatedAt: now,
  };
  await insertPerson(db, person);
  return person;
}

/** Throws `name_required` for a blank name and `person_not_found`. */
export async function updatePerson(
  db: SqlDb,
  id: string,
  patch: Partial<Pick<Person, 'name' | 'phone' | 'note' | 'nextDueDate' | 'reminderOn'>>,
): Promise<void> {
  await db.transaction(async (tx) => {
    const person = await getPerson(tx, id);
    const nextDueDate = patch.nextDueDate === undefined ? person.nextDueDate : patch.nextDueDate;
    await tx.run(
      `UPDATE people
        SET name = ?, phone = ?, note = ?, next_due_date = ?, reminder_on = ?, updated_at = ?
        WHERE id = ?`,
      [
        patch.name === undefined ? person.name : cleanName(patch.name),
        patch.phone ?? person.phone,
        patch.note ?? person.note,
        nextDueDate,
        (patch.reminderOn ?? person.reminderOn) ? 1 : 0,
        nowStamp(),
        id,
      ],
    );
  });
}

/** Removes the person and all their entries. */
export async function deletePerson(db: SqlDb, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.run('DELETE FROM entries WHERE person_id = ?', [id]);
    await tx.run('DELETE FROM people WHERE id = ?', [id]);
  });
}

// Entries

async function insertEntry(db: SqlDb, entry: Entry): Promise<void> {
  await db.run(
    `INSERT INTO entries
      (id, person_id, type, amount, date, mode, note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.personId,
      entry.type,
      entry.amount,
      entry.date,
      entry.mode,
      entry.note,
      entry.createdAt,
      entry.updatedAt,
    ],
  );
}

function assertAllowed(existing: Entry[], change: Change, today: string): void {
  const result = checkChange(existing, change, today);
  if (!result.ok) throw new EntryRuleError(result.error, result.balance);
}

/**
 * The time now, but always after the person's other entries. Creation time
 * orders entries of one date, so a payment must not land before the money it
 * pays back when both are saved at once or the phone's clock was set back.
 */
function nextCreatedAt(existing: Entry[]): string {
  const times = existing.map((entry) => Date.parse(entry.createdAt)).filter(Number.isFinite);
  return new Date(Math.max(Date.now(), ...times.map((time) => time + 1))).toISOString();
}

/** One person's entries, oldest first. */
export async function listEntries(db: SqlDb, personId: string): Promise<Entry[]> {
  const rows = await db.all<EntryRow>('SELECT * FROM entries WHERE person_id = ?', [personId]);
  return sortEntries(rows.map(toEntry));
}

/** Everybody's entries with the person's name, newest first. */
export async function listAllEntries(db: SqlDb): Promise<EntryWithPerson[]> {
  const rows = await db.all<EntryRow & { person_name: string }>(
    'SELECT e.*, p.name AS person_name FROM entries e JOIN people p ON p.id = e.person_id',
  );
  return newestFirst(rows.map((row) => ({ ...toEntry(row), personName: row.person_name })));
}

export async function getEntry(db: SqlDb, id: string): Promise<Entry | null> {
  const [row] = await db.all<EntryRow>('SELECT * FROM entries WHERE id = ?', [id]);
  return row ? toEntry(row) : null;
}

/**
 * Throws `EntryRuleError` when the rules refuse the entry, and
 * `person_not_found`. A due date of today or earlier is cleared by a payment,
 * and by new money for a person who had paid everything: that date was for the
 * older money, and the new money would be shown as late at once.
 */
export async function addEntry(db: SqlDb, input: EntryInput, today: string): Promise<Entry> {
  return db.transaction(async (tx) => {
    const person = await getPerson(tx, input.personId);
    const existing = await listEntries(tx, person.id);
    const createdAt = nextCreatedAt(existing);
    const entry: Entry = {
      id: newId(),
      personId: person.id,
      type: input.type,
      amount: input.amount,
      date: input.date,
      mode: input.mode,
      note: input.note,
      createdAt,
      updatedAt: createdAt,
    };
    assertAllowed(existing, { kind: 'add', entry }, today);
    await insertEntry(tx, entry);
    const wasSettled = existing.length > 0 && totals(existing).balance === 0;
    if (entry.type === 'paid' || wasSettled) {
      const nextDueDate = dueDateWhenAnswered(person.nextDueDate, today);
      if (nextDueDate !== person.nextDueDate) await updatePerson(tx, person.id, { nextDueDate });
    }
    return entry;
  });
}

/** Throws `EntryRuleError` when the rules refuse the change, and `entry_not_found`. */
export async function updateEntry(
  db: SqlDb,
  id: string,
  patch: Partial<Pick<Entry, 'amount' | 'date' | 'mode' | 'note'>>,
  today: string,
): Promise<Entry> {
  return db.transaction(async (tx) => {
    const current = await getEntry(tx, id);
    if (!current) throw new Error('entry_not_found');
    const entry: Entry = {
      ...current,
      amount: patch.amount ?? current.amount,
      date: patch.date ?? current.date,
      mode: patch.mode ?? current.mode,
      note: patch.note ?? current.note,
      updatedAt: nowStamp(),
    };
    assertAllowed(await listEntries(tx, entry.personId), { kind: 'replace', entry }, today);
    await tx.run(
      'UPDATE entries SET amount = ?, date = ?, mode = ?, note = ?, updated_at = ? WHERE id = ?',
      [entry.amount, entry.date, entry.mode, entry.note, entry.updatedAt, id],
    );
    return entry;
  });
}

/**
 * Throws `EntryRuleError` when the balance would go below zero without the
 * entry. Does nothing when the entry is already gone.
 */
export async function deleteEntry(db: SqlDb, id: string, today: string): Promise<void> {
  await db.transaction(async (tx) => {
    const entry = await getEntry(tx, id);
    if (!entry) return;
    assertAllowed(await listEntries(tx, entry.personId), { kind: 'remove', id }, today);
    await tx.run('DELETE FROM entries WHERE id = ?', [id]);
  });
}

// Everything, for the Excel backup and restore

export async function getAllData(db: SqlDb): Promise<AllData> {
  // One transaction, so nothing can be saved between the two reads.
  return db.transaction(async (tx) => {
    const people = await tx.all<PersonRow>('SELECT * FROM people ORDER BY created_at, id');
    const entries = await tx.all<EntryRow>('SELECT * FROM entries');
    return { people: people.map(toPerson), entries: sortEntries(entries.map(toEntry)) };
  });
}

/**
 * Replaces all people and entries, keeping the ids given. All or nothing: on
 * any error, such as `person_not_found` for an entry without its person, the
 * old data stays. Settings are not touched. The entry rules are not checked
 * here, because reading the backup file checks them.
 */
export async function replaceAllData(db: SqlDb, data: AllData): Promise<void> {
  const ids = new Set(data.people.map((person) => person.id));
  if (data.entries.some((entry) => !ids.has(entry.personId))) throw new Error('person_not_found');
  await db.transaction(async (tx) => {
    await tx.run('DELETE FROM entries');
    await tx.run('DELETE FROM people');
    for (const person of data.people) await insertPerson(tx, person);
    for (const entry of data.entries) await insertEntry(tx, entry);
  });
}

// Settings

export type SettingKey =
  | 'first_run_done'
  | 'lock_enabled'
  | 'due_reminders_on'
  | 'backup_reminder_on'
  | 'reminder_time'
  | 'last_backup_at'
  | 'last_backup_file'
  | 'backup_folder_uri'
  /** The files this app wrote into picked folders. Only `platform/files` uses it. */
  | 'saved_files';

export const SETTING_DEFAULTS: Record<SettingKey, string | null> = {
  first_run_done: null,
  lock_enabled: '0',
  due_reminders_on: '1',
  backup_reminder_on: '1',
  reminder_time: '09:00',
  last_backup_at: null,
  last_backup_file: null,
  backup_folder_uri: null,
  saved_files: null,
};

/** The saved value, or the default when none is saved. */
export async function getSetting(db: SqlDb, key: SettingKey): Promise<string | null> {
  const [row] = await db.all<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row ? row.value : SETTING_DEFAULTS[key];
}

/** Saves a value. `null` removes it, so the default applies again. */
export async function setSetting(
  db: SqlDb,
  key: SettingKey,
  value: string | null,
): Promise<void> {
  if (value === null) {
    await db.run('DELETE FROM settings WHERE key = ?', [key]);
    return;
  }
  await db.run(
    `INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [key, value],
  );
}
