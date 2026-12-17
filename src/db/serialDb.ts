import type { SqlDb, SqlValue } from './types';

export type Queries = Pick<SqlDb, 'run' | 'all'>;

/** A transaction already open: a transaction inside it simply joins it. */
function joined(queries: Queries): SqlDb {
  const tx: SqlDb = { ...queries, transaction: (fn) => fn(tx) };
  return tx;
}

/**
 * A database that does one thing at a time, in the order asked. A query that
 * arrives during a transaction waits for it, so it can neither slip into the
 * transaction nor fail because the database is locked.
 *
 * `exclusive` runs its function between BEGIN and COMMIT, or ROLLBACK when the
 * function throws.
 */
export function serialDb(
  queries: Queries,
  exclusive: <T>(fn: (tx: Queries) => Promise<T>) => Promise<T>,
): SqlDb {
  let last: Promise<unknown> = Promise.resolve();

  function inTurn<T>(job: () => Promise<T>): Promise<T> {
    const result = last.then(job);
    // The caller gets the error; the next job runs either way.
    last = result.catch(() => undefined);
    return result;
  }

  return {
    run: (sql, params) => inTurn(() => queries.run(sql, params)),
    all: <T>(sql: string, params?: SqlValue[]) =>
      inTurn(() => queries.all<T>(sql, params)),
    transaction: (fn) => inTurn(() => exclusive((tx) => fn(joined(tx)))),
  };
}
