/// <reference types="node" />
import { serialDb, type Queries } from '@/db/serialDb';
import type { SqlDb, SqlValue } from '@/db/types';

/**
 * An empty database in memory for tests, using the SQLite built into Node.
 * Run `migrate` on it first. `getBuiltinModule` is used because Jest does not
 * resolve `node:sqlite`.
 */
export function openTestDb(): SqlDb {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const connection = new DatabaseSync(':memory:');
  const queries: Queries = {
    run: async (sql, params = []) => {
      connection.prepare(sql).run(...params);
    },
    all: async <T>(sql: string, params: SqlValue[] = []) =>
      connection.prepare(sql).all(...params) as T[],
  };
  return serialDb(queries, async (fn) => {
    connection.exec('BEGIN');
    try {
      const result = await fn(queries);
      connection.exec('COMMIT');
      return result;
    } catch (error) {
      connection.exec('ROLLBACK');
      throw error;
    }
  });
}
