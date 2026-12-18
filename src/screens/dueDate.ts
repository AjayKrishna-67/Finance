import { updatePerson } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import { todayLocal } from '@/domain/dates';
import { syncPersonReminder } from '@/platform/notifications';
import { pickDate } from '@/platform/pickDate';

import { showSaveFailed } from './saveFailed';

/** Lets the owner choose or clear the day a person should pay, and saves it. */
export function chooseDueDate(
  { db, changed }: { db: SqlDb; changed: () => void },
  personId: string,
  current: string | null,
): void {
  const save = async (nextDueDate: string | null) => {
    try {
      await updatePerson(db, personId, { nextDueDate });
      changed();
      await syncPersonReminder(db, personId);
    } catch (error) {
      showSaveFailed(error);
    }
  };
  pickDate({
    date: current ?? todayLocal(),
    onPick: (date) => void save(date),
    onClear: current === null ? undefined : () => void save(null),
  });
}
