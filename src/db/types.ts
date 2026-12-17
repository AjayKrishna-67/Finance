export type SqlValue = string | number | null;

/**
 * The small database surface the app uses. The app wraps expo-sqlite in it
 * and tests wrap SQLite in Node, so the same SQL runs in both.
 */
export interface SqlDb {
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /**
   * Runs `fn` as one unit: everything it writes is kept, or nothing is when it
   * throws. Inside `fn` use only `tx`. Anything asked of the outer database
   * waits until the transaction ends, so awaiting it inside `fn` never finishes.
   */
  transaction<T>(fn: (tx: SqlDb) => Promise<T>): Promise<T>;
}
