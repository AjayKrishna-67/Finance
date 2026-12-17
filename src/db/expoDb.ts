import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { migrate } from './migrate';
import { serialDb, type Queries } from './serialDb';
import type { SqlDb, SqlValue } from './types';

function queries(connection: SQLiteDatabase): Queries {
  return {
    run: async (sql, params = []) => {
      await connection.runAsync(sql, params);
    },
    all: <T>(sql: string, params: SqlValue[] = []) =>
      connection.getAllAsync<T>(sql, params),
  };
}

async function open(): Promise<SqlDb> {
  const connection = await openDatabaseAsync('vishwa.db');
  await connection.execAsync('PRAGMA journal_mode = WAL');
  const db = serialDb(queries(connection), async <T>(fn: (tx: Queries) => Promise<T>) => {
    // expo-sqlite opens a second connection for the transaction and gives
    // nothing back from it, so the result is carried out by hand.
    let result!: T;
    await connection.withExclusiveTransactionAsync(async (txn) => {
      result = await fn(queries(txn));
    });
    return result;
  });
  await migrate(db);
  return db;
}

let opened: Promise<SqlDb> | null = null;

/**
 * The app's database, with its tables ready. Every call gives the same one,
 * because its queue works only when all queries go through it. After a failure
 * the next call tries again.
 */
export async function openAppDb(): Promise<SqlDb> {
  opened ??= open().catch((error: unknown) => {
    opened = null;
    throw error;
  });
  return opened;
}
