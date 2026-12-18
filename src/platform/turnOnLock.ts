import { setSetting } from '@/db/repo';
import type { SqlDb } from '@/db/types';

import { authenticate, deviceCanLock } from './lock';

/**
 * Turns the app lock on after one unlock, which proves that the owner can open
 * the lock again. Null when it is on, otherwise the reason why it is still off.
 */
export async function turnOnLock(db: SqlDb): Promise<string | null> {
  if (!(await deviceCanLock())) {
    return 'Set a screen lock on your phone first, then turn this on.';
  }
  if (!(await authenticate())) return 'Could not unlock. Try again.';
  await setSetting(db, 'lock_enabled', '1');
  return null;
}
