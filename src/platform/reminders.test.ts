import type { PersonSummary } from '@/domain/types';
import { dueReminderId, planDueReminder } from '@/platform/reminders';

const meena: PersonSummary = {
  id: 'p-meena',
  name: 'Meena S.',
  phone: '',
  note: '',
  nextDueDate: '2026-12-17',
  reminderOn: true,
  createdAt: '2026-10-17T04:00:00.000Z',
  updatedAt: '2026-10-17T04:00:00.000Z',
  given: 100000,
  paid: 40000,
  balance: 60000,
  entryCount: 2,
  lastPaidDate: '2026-11-17',
};

/** 17 Dec 2026 on the phone's own clock. */
const at = (hour: number, minute = 0) => new Date(2026, 11, 17, hour, minute);

const options = { reminderTime: '09:00', dueRemindersOn: true, now: at(8) };

describe('dueReminderId', () => {
  it('is made from the person id', () => {
    expect(dueReminderId('p-meena')).toBe('due-p-meena');
  });
});

describe('planDueReminder', () => {
  it('plans a reminder at the reminder time on the due date', () => {
    expect(planDueReminder(meena, options)).toEqual({
      id: 'due-p-meena',
      at: at(9),
      title: 'Meena S. is due today',
      body: 'Balance ₹60,000. Tap to open.',
      personId: 'p-meena',
    });
  });

  it('uses the chosen time and a later date', () => {
    const plan = planDueReminder(
      { ...meena, nextDueDate: '2027-01-02' },
      { ...options, reminderTime: '18:45' },
    );
    expect(plan?.at).toEqual(new Date(2027, 0, 2, 18, 45));
  });

  it('returns null when due reminders are off', () => {
    expect(planDueReminder(meena, { ...options, dueRemindersOn: false })).toBeNull();
  });

  it("returns null when the person's reminder is off", () => {
    expect(planDueReminder({ ...meena, reminderOn: false }, options)).toBeNull();
  });

  it('returns null when there is no due date', () => {
    expect(planDueReminder({ ...meena, nextDueDate: null }, options)).toBeNull();
  });

  it('returns null when the balance is 0', () => {
    expect(planDueReminder({ ...meena, paid: 100000, balance: 0 }, options)).toBeNull();
  });

  it('returns null when the time has passed or is now', () => {
    expect(planDueReminder(meena, { ...options, now: at(9, 1) })).toBeNull();
    expect(planDueReminder(meena, { ...options, now: at(9) })).toBeNull();
  });

  it('returns null when the due date is in the past', () => {
    expect(planDueReminder({ ...meena, nextDueDate: '2026-12-16' }, options)).toBeNull();
  });
});
