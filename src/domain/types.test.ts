import type { AllData, Entry, Person, PersonSummary } from '@/domain/types';

// Smoke test: the shared types compile and the test runner is wired up.
describe('domain types', () => {
  it('describe a person, an entry and a summary', () => {
    const person: Person = {
      id: 'p1',
      name: 'Ravi Kumar',
      phone: '',
      note: '',
      nextDueDate: null,
      reminderOn: true,
      createdAt: '2026-12-17T09:00:00.000Z',
      updatedAt: '2026-12-17T09:00:00.000Z',
    };
    const entry: Entry = {
      id: 'e1',
      personId: person.id,
      type: 'given',
      amount: 30000,
      date: '2026-11-01',
      mode: 'cash',
      note: '',
      createdAt: '2026-11-01T09:00:00.000Z',
      updatedAt: '2026-11-01T09:00:00.000Z',
    };
    const summary: PersonSummary = {
      ...person,
      given: 30000,
      paid: 0,
      balance: 30000,
      entryCount: 1,
      lastPaidDate: null,
    };
    const all: AllData = { people: [person], entries: [entry] };

    expect(all.people).toHaveLength(1);
    expect(all.entries[0].personId).toBe(summary.id);
    expect(true).toBe(true);
  });
});
