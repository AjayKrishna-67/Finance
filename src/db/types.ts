export type SqlValue = string | number | null;

/**
 * The small database surface the app uses. The app wraps expo-sqlite in it
 * and tests wrap SQLite in Node, so the same SQL runs in both.
 */
export interface SqlDb {
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
}
