import { formatRupees } from '@/domain/money';
import type { PersonSummary } from '@/domain/types';

export interface PlannedReminder {
  id: string;
  at: Date;
  title: string;
  body: string;
  personId: string;
}

export const DUE_REMINDER_PREFIX = 'due-';

export function dueReminderId(personId: string): string {
  return DUE_REMINDER_PREFIX + personId;
}

/** A calendar date and an "HH:MM" time as a moment on the phone's own clock. */
function localMoment(date: string, time: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute);
}

/** The reminder this person should have now, or null when there is nothing to remind about. */
export function planDueReminder(
  p: PersonSummary,
  opts: { reminderTime: string; dueRemindersOn: boolean; now: Date },
): PlannedReminder | null {
  if (!opts.dueRemindersOn || !p.reminderOn || p.nextDueDate === null || p.balance <= 0) {
    return null;
  }
  const at = localMoment(p.nextDueDate, opts.reminderTime);
  if (at <= opts.now) return null;
  return {
    id: dueReminderId(p.id),
    at,
    title: `${p.name} is due today`,
    body: `Balance ${formatRupees(p.balance)}. Tap to open.`,
    personId: p.id,
  };
}
