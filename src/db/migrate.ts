import type { SqlDb } from './types';

/**
 * One list of statements per schema version, oldest first. Never change a list
 * that has shipped: add a new one.
 *
 * `entries.person_id` has no foreign key clause because SQLite enforces those
 * only on connections that ask for it. The functions in `repo.ts` keep people
 * and entries matched instead.
 */
const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE people (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      note TEXT NOT NULL,
      next_due_date TEXT,
      reminder_on INTEGER NOT NULL CHECK (reminder_on IN (0, 1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE entries (
      id TEXT PRIMARY KEY NOT NULL,
      person_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('given', 'paid')),
      amount INTEGER NOT NULL CHECK (amount > 0),
      date TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('cash', 'upi', 'bank')),
      note TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    'CREATE INDEX entries_person_id ON entries (person_id)',
    'CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)',
  ],
];

/** Brings the tables up to date. Safe to run every time the app starts. */
export async function migrate(db: SqlDb): Promise<void> {
  await db.transaction(async (tx) => {
    const [{ user_version: version }] = await tx.all<{ user_version: number }>(
      'PRAGMA user_version',
    );
    if (version >= MIGRATIONS.length) return;
    for (const statements of MIGRATIONS.slice(version)) {
      for (const sql of statements) await tx.run(sql);
    }
    await tx.run(`PRAGMA user_version = ${MIGRATIONS.length}`);
  });
}
