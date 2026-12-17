// Made-up people and entries shared by the tests in this folder.
import type { AllData, Entry, EntryType, Person } from '@/domain/types';

export const TODAY = '2026-12-17';
export const SAVED_AT = new Date('2026-12-17T06:30:15.123Z');

export function person(id: string, name: string, extra: Partial<Person> = {}): Person {
  return {
    id,
    name,
    phone: '',
    note: '',
    nextDueDate: null,
    reminderOn: true,
    createdAt: '2026-11-01T04:00:00.000Z',
    updatedAt: '2026-12-14T04:00:00.000Z',
    ...extra,
  };
}

export function entry(
  id: string,
  personId: string,
  type: EntryType,
  amount: number,
  date: string,
  extra: Partial<Entry> = {},
): Entry {
  const createdAt = `${date}T09:00:00.000Z`;
  return {
    id,
    personId,
    type,
    amount,
    date,
    mode: 'cash',
    note: '',
    createdAt,
    updatedAt: createdAt,
    ...extra,
  };
}

export const ravi = person('p-ravi', 'Ravi Kumar', {
  phone: '98400 00001',
  note: 'Shop near the bus stand',
  nextDueDate: '2026-12-20',
});

export const raviEntries: Entry[] = [
  entry('r1', 'p-ravi', 'given', 30000, '2026-11-01', { mode: 'bank' }),
  entry('r2', 'p-ravi', 'paid', 5000, '2026-11-15'),
  entry('r3', 'p-ravi', 'given', 20000, '2026-11-22', { note: 'For the new shelf' }),
  entry('r4', 'p-ravi', 'paid', 5000, '2026-12-01', { mode: 'upi' }),
  entry('r5', 'p-ravi', 'paid', 5000, '2026-12-10'),
  entry('r6', 'p-ravi', 'paid', 5000, '2026-12-14', { mode: 'upi' }),
];

/** Five people: given 4,50,000, paid 2,65,500, balance 1,84,500. */
export const allData: AllData = {
  people: [
    ravi,
    person('p-abdul', 'Abdul Rahim', { nextDueDate: '2026-12-12', phone: '+91 98400 00002' }),
    person('p-meena', 'Meena S.', { nextDueDate: '2026-12-17' }),
    person('p-lakshmi', 'Lakshmi Stores', { nextDueDate: '2027-01-02', reminderOn: false }),
    person('p-joseph', 'Joseph'),
  ],
  entries: [
    ...raviEntries,
    entry('a1', 'p-abdul', 'given', 100000, '2026-10-05'),
    entry('a2', 'p-abdul', 'paid', 55500, '2026-11-28'),
    entry('m1', 'p-meena', 'given', 100000, '2026-10-17'),
    entry('m2', 'p-meena', 'paid', 40000, '2026-11-17'),
    entry('l1', 'p-lakshmi', 'given', 120000, '2026-09-02'),
    entry('l2', 'p-lakshmi', 'paid', 70000, '2026-12-02'),
    entry('j1', 'p-joseph', 'given', 80000, '2026-08-30'),
    entry('j2', 'p-joseph', 'paid', 80000, '2026-11-30'),
  ],
};
