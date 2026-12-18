import { render, type RenderResult } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DbProvider } from '@/db/DbProvider';
import { migrate } from '@/db/migrate';
import { replaceAllData, setSetting, type SettingKey } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import type { AllData } from '@/domain/types';

import { openTestDb } from './nodeDb';

const NO_INSETS = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};

/**
 * Renders a screen on its own new database in memory, holding `seed` and
 * `settings`. The screen loads its data after the first render, so wait for it
 * with `findBy...`.
 */
export async function renderWithDb(
  ui: ReactElement,
  seed?: AllData,
  settings: Partial<Record<SettingKey, string>> = {},
): Promise<RenderResult & { db: SqlDb }> {
  const db = openTestDb();
  await migrate(db);
  if (seed) await replaceAllData(db, seed);
  for (const [key, value] of Object.entries(settings)) {
    await setSetting(db, key as SettingKey, value);
  }

  // In the app, expo-router puts the safe area provider around every screen.
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={NO_INSETS}>
      <DbProvider db={db}>{children}</DbProvider>
    </SafeAreaProvider>
  );
  const result = await render(ui, { wrapper });
  return { ...result, db };
}
