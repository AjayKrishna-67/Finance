import { daysBetween, formatShortDate } from './dates';
import type { PersonSummary } from './types';

export type DueStatus =
  | { kind: 'late'; days: number }
  | { kind: 'today' }
  | { kind: 'upcoming'; date: string }
  | { kind: 'none' }
  | { kind: 'settled' };

const ORDER: Record<DueStatus['kind'], number> = {
  late: 0,
  today: 1,
  upcoming: 2,
  none: 3,
  settled: 4,
};

export function personStatus(p: PersonSummary, today: string): DueStatus {
  if (p.entryCount > 0 && p.balance === 0) return { kind: 'settled' };
  if (p.nextDueDate === null) return { kind: 'none' };
  const days = daysBetween(p.nextDueDate, today);
  if (days > 0) return { kind: 'late', days };
  if (days === 0) return { kind: 'today' };
  return { kind: 'upcoming', date: p.nextDueDate };
}

export function statusLabel(s: DueStatus): string {
  switch (s.kind) {
    case 'late':
      return s.days === 1 ? '1 day late' : `${s.days} days late`;
    case 'today':
      return 'Due today';
    case 'upcoming':
      return `Due ${formatShortDate(s.date)}`;
    case 'none':
      return '';
    case 'settled':
      return 'Settled';
  }
}

/** The due date when it decides the order: most days late first, then soonest. */
function dueKey(p: PersonSummary, status: DueStatus): string {
  return status.kind === 'late' || status.kind === 'upcoming' ? (p.nextDueDate ?? '') : '';
}

/** A new array: late, due today, upcoming, no due date, settled; ties by name. */
export function sortPeople(people: PersonSummary[], today: string): PersonSummary[] {
  return people
    .map((person) => {
      const status = personStatus(person, today);
      return {
        person,
        order: ORDER[status.kind],
        due: dueKey(person, status),
        name: person.name.toLowerCase(),
      };
    })
    .sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      if (a.due !== b.due) return a.due < b.due ? -1 : 1;
      if (a.name !== b.name) return a.name < b.name ? -1 : 1;
      return 0;
    })
    .map(({ person }) => person);
}

/**
 * The due date to keep once what it was set for has happened, such as a payment:
 * one of today or earlier is done with, a later one is kept.
 */
export function dueDateWhenAnswered(nextDueDate: string | null, today: string): string | null {
  return nextDueDate !== null && nextDueDate > today ? nextDueDate : null;
}
