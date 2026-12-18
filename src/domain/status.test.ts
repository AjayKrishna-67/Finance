import { dueDateWhenAnswered, personStatus, sortPeople, statusLabel } from '@/domain/status';
import type { PersonSummary } from '@/domain/types';

const TODAY = '2026-12-17';

function person(name: string, extra: Partial<PersonSummary> = {}): PersonSummary {
  return {
    id: name,
    name,
    phone: '',
    note: '',
    nextDueDate: null,
    reminderOn: true,
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
    given: 1000,
    paid: 0,
    balance: 1000,
    entryCount: 1,
    lastPaidDate: null,
    ...extra,
  };
}

const settled = { given: 1000, paid: 1000, balance: 0, entryCount: 2 };
const names = (people: PersonSummary[]) => people.map((p) => p.name);

describe('personStatus', () => {
  it('is late when the due date has passed', () => {
    expect(personStatus(person('A', { nextDueDate: '2026-12-12' }), TODAY)).toEqual({
      kind: 'late',
      days: 5,
    });
  });

  it('is today on the due date', () => {
    expect(personStatus(person('A', { nextDueDate: TODAY }), TODAY)).toEqual({ kind: 'today' });
  });

  it('is upcoming before the due date', () => {
    expect(personStatus(person('A', { nextDueDate: '2026-12-20' }), TODAY)).toEqual({
      kind: 'upcoming',
      date: '2026-12-20',
    });
  });

  it('is none without a due date', () => {
    expect(personStatus(person('A'), TODAY)).toEqual({ kind: 'none' });
  });

  it('is settled at balance zero, even with a due date left over', () => {
    expect(personStatus(person('A', settled), TODAY)).toEqual({ kind: 'settled' });
    expect(
      personStatus(person('A', { ...settled, nextDueDate: '2026-12-12' }), TODAY),
    ).toEqual({ kind: 'settled' });
  });

  it('is not settled before the first entry', () => {
    const empty = { given: 0, paid: 0, balance: 0, entryCount: 0 };
    expect(personStatus(person('A', empty), TODAY)).toEqual({ kind: 'none' });
    expect(personStatus(person('A', { ...empty, nextDueDate: TODAY }), TODAY)).toEqual({
      kind: 'today',
    });
  });
});

describe('statusLabel', () => {
  it('says each status in words', () => {
    expect(statusLabel({ kind: 'late', days: 5 })).toBe('5 days late');
    expect(statusLabel({ kind: 'late', days: 1 })).toBe('1 day late');
    expect(statusLabel({ kind: 'today' })).toBe('Due today');
    expect(statusLabel({ kind: 'upcoming', date: '2026-12-20' })).toBe('Due 20 Dec');
    expect(statusLabel({ kind: 'none' })).toBe('');
    expect(statusLabel({ kind: 'settled' })).toBe('Settled');
  });
});

describe('sortPeople', () => {
  it('lists late, due today, upcoming, no due date, then settled', () => {
    const people = [
      person('Joseph', settled),
      person('Lakshmi Stores'),
      person('Ravi Kumar', { nextDueDate: '2026-12-20' }),
      person('Meena S.', { nextDueDate: TODAY }),
      person('Abdul Rahim', { nextDueDate: '2026-12-12' }),
    ];
    const before = [...people];
    expect(names(sortPeople(people, TODAY))).toEqual([
      'Abdul Rahim',
      'Meena S.',
      'Ravi Kumar',
      'Lakshmi Stores',
      'Joseph',
    ]);
    expect(people).toEqual(before);
  });

  it('puts the most days late first and the earliest upcoming first', () => {
    const people = [
      person('A', { nextDueDate: '2027-01-05' }),
      person('B', { nextDueDate: '2026-12-16' }),
      person('C', { nextDueDate: '2026-12-18' }),
      person('D', { nextDueDate: '2026-11-30' }),
    ];
    expect(names(sortPeople(people, TODAY))).toEqual(['D', 'B', 'C', 'A']);
  });

  it.each([
    ['late', { nextDueDate: '2026-12-12' }],
    ['today', { nextDueDate: TODAY }],
    ['upcoming', { nextDueDate: '2026-12-20' }],
    ['none', {}],
    ['settled', settled],
  ])('breaks ties by name in any letter case: %s', (_kind, extra) => {
    const people = [person('charu', extra), person('Bala', extra), person('anand', extra)];
    expect(names(sortPeople(people, TODAY))).toEqual(['anand', 'Bala', 'charu']);
  });

  it('ignores the old due dates of settled people', () => {
    const people = [
      person('Zoya', { ...settled, nextDueDate: '2026-01-01' }),
      person('Arun', settled),
    ];
    expect(names(sortPeople(people, TODAY))).toEqual(['Arun', 'Zoya']);
  });
});

describe('dueDateWhenAnswered', () => {
  it('clears a due date that is today or earlier', () => {
    expect(dueDateWhenAnswered('2026-12-12', TODAY)).toBeNull();
    expect(dueDateWhenAnswered(TODAY, TODAY)).toBeNull();
  });

  it('keeps a due date still to come', () => {
    expect(dueDateWhenAnswered('2026-12-18', TODAY)).toBe('2026-12-18');
  });

  it('stays empty when there was none', () => {
    expect(dueDateWhenAnswered(null, TODAY)).toBeNull();
  });
});
