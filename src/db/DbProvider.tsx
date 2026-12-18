import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import type { SqlDb } from './types';

interface DbContextValue {
  db: SqlDb;
  /** Goes up by one with every `changed()`. Name it in the effect that loads data. */
  version: number;
  /** Call after every save or delete, so that all screens load again. */
  changed: () => void;
}

const DbContext = createContext<DbContextValue | null>(null);

/** Gives the open database to every screen below it. */
export function DbProvider({ db, children }: { db: SqlDb; children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((current) => current + 1), []);
  const value = useMemo(() => ({ db, version, changed }), [db, version, changed]);
  return <DbContext.Provider value={value}>{children}</DbContext.Provider>;
}

export function useDb(): DbContextValue {
  const value = useContext(DbContext);
  if (!value) throw new Error('useDb needs a DbProvider above it');
  return value;
}
