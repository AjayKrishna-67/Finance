/// <reference types="node" />
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { SqlDb } from '@/db/types';

// expo-sqlite has no native side under Jest. This stand-in keeps its shape
// that matters here: one file, a shared connection, and a second connection
// for each exclusive transaction, so real SQLite locks apply.
const mockOpened: string[] = [];
const mockConnections: { close(): void }[] = [];
let mockFolder = '';
let mockOpenFailures = 0;

jest.mock('expo-sqlite', () => {
  const connect = () => {
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
    const native = new DatabaseSync(`${mockFolder}/test.db`, { timeout: 0 });
    mockConnections.push(native);
    return {
      native,
      execAsync: async (sql: string) => native.exec(sql),
      runAsync: async (sql: string, params: (string | number | null)[]) =>
        native.prepare(sql).run(...params),
      getAllAsync: async (sql: string, params: (string | number | null)[]) =>
        native.prepare(sql).all(...params),
    };
  };
  return {
    openDatabaseAsync: async (name: string) => {
      mockOpened.push(name);
      if (mockOpenFailures > 0) {
        mockOpenFailures -= 1;
        throw new Error('cannot open');
      }
      const main = connect();
      return {
        ...main,
        withExclusiveTransactionAsync: async (
          task: (txn: ReturnType<typeof connect>) => Promise<void>,
        ) => {
          const txn = connect();
          try {
            await txn.execAsync('BEGIN');
            await task(txn);
            await txn.execAsync('COMMIT');
          } catch (error) {
            await txn.execAsync('ROLLBACK');
            throw error;
          } finally {
            txn.native.close();
            mockConnections.splice(mockConnections.indexOf(txn.native), 1);
          }
        },
      };
    },
  };
});

let openAppDb: () => Promise<SqlDb>;
let repo: typeof import('@/db/repo');

beforeEach(() => {
  mockFolder = mkdtempSync(join(tmpdir(), 'vishwa-db-'));
  mockOpened.length = 0;
  mockOpenFailures = 0;
  jest.resetModules();
  openAppDb = jest.requireActual<typeof import('@/db/expoDb')>('@/db/expoDb').openAppDb;
  repo = jest.requireActual<typeof import('@/db/repo')>('@/db/repo');
});

afterEach(() => {
  for (const connection of mockConnections.splice(0)) connection.close();
  rmSync(mockFolder, { recursive: true, force: true });
});

const TODAY = '2026-12-17';

it('opens vishwa.db once, ready for use', async () => {
  const [first, second] = await Promise.all([openAppDb(), openAppDb()]);
  expect(second).toBe(first);
  expect(mockOpened).toEqual(['vishwa.db']);
  expect(await repo.listPeople(first)).toEqual([]);
});

it('can be tried again after opening failed', async () => {
  mockOpenFailures = 1;
  await expect(openAppDb()).rejects.toThrow('cannot open');
  expect(await repo.listPeople(await openAppDb())).toEqual([]);
});

it('runs queries that arrive during a transaction after it, without a lock error', async () => {
  const db = await openAppDb();
  const person = await repo.createPerson(db, { name: 'Ravi' });
  const entry = { personId: person.id, date: TODAY, mode: 'cash', note: '' } as const;
  const [, , , people] = await Promise.all([
    repo.addEntry(db, { ...entry, type: 'given', amount: 5000 }, TODAY),
    repo.setSetting(db, 'reminder_time', '18:30'),
    repo.addEntry(db, { ...entry, type: 'paid', amount: 2000 }, TODAY),
    repo.listPeople(db),
  ]);
  expect(people[0]).toMatchObject({ given: 5000, paid: 2000, balance: 3000 });
  expect(await repo.getSetting(db, 'reminder_time')).toBe('18:30');
});

it('undoes a failed transaction, gives its error and keeps working', async () => {
  const db = await openAppDb();
  const person = await repo.createPerson(db, { name: 'Ravi' });
  const failed = db.transaction(async (tx) => {
    await repo.updatePerson(tx, person.id, { name: 'Changed' });
    expect((await repo.getPersonSummary(tx, person.id))?.name).toBe('Changed');
    throw new Error('stop');
  });
  await expect(failed).rejects.toThrow('stop');
  expect((await repo.getPersonSummary(db, person.id))?.name).toBe('Ravi');
});
