// The five people of the design sheet. Every name, amount, date and total that
// the sheet shows is the same here. Entries and phone numbers it does not show
// are made up to fit.
import type { AllData } from '@/domain/types';
import { entry, person } from '@/excel/testData';

/** The day on which the design sheet is drawn. */
export const DESIGN_TODAY = '2026-12-17';

export const RAVI_ID = 'p-ravi';

/** 23 entries: given 4,50,000, paid 2,65,500, balance 1,84,500. */
export const designData: AllData = {
  people: [
    person(RAVI_ID, 'Ravi Kumar', { phone: '98765 43210', nextDueDate: '2026-12-20' }),
    person('p-abdul', 'Abdul Rahim', { phone: '98400 00002', nextDueDate: '2026-12-12' }),
    person('p-meena', 'Meena S.', { phone: '98400 00003', nextDueDate: '2026-12-17' }),
    person('p-lakshmi', 'Lakshmi Stores', { phone: '98400 00004', nextDueDate: '2027-01-02' }),
    person('p-joseph', 'Joseph'),
  ],
  entries: [
    entry('r1', RAVI_ID, 'given', 30000, '2026-11-01'),
    entry('r2', RAVI_ID, 'paid', 5000, '2026-11-15'),
    entry('r3', RAVI_ID, 'given', 20000, '2026-11-22', { mode: 'bank' }),
    entry('r4', RAVI_ID, 'paid', 5000, '2026-12-01'),
    entry('r5', RAVI_ID, 'paid', 5000, '2026-12-10', { mode: 'upi' }),
    entry('r6', RAVI_ID, 'paid', 5000, '2026-12-14'),

    entry('a1', 'p-abdul', 'given', 60000, '2026-08-10', { mode: 'bank' }),
    entry('a2', 'p-abdul', 'paid', 20000, '2026-09-12'),
    entry('a3', 'p-abdul', 'given', 40000, '2026-10-05', { mode: 'bank' }),
    entry('a4', 'p-abdul', 'paid', 20000, '2026-10-30', { mode: 'upi' }),
    entry('a5', 'p-abdul', 'paid', 15500, '2026-11-28'),

    entry('m1', 'p-meena', 'given', 100000, '2026-08-17', { mode: 'bank' }),
    entry('m2', 'p-meena', 'paid', 10000, '2026-09-17', { mode: 'upi' }),
    entry('m3', 'p-meena', 'paid', 10000, '2026-10-17', { mode: 'upi' }),
    entry('m4', 'p-meena', 'paid', 20000, '2026-11-17'),

    entry('l1', 'p-lakshmi', 'given', 120000, '2026-09-02', { mode: 'bank' }),
    entry('l2', 'p-lakshmi', 'paid', 20000, '2026-10-02', { mode: 'bank' }),
    entry('l3', 'p-lakshmi', 'paid', 25000, '2026-11-02', { mode: 'bank' }),
    entry('l4', 'p-lakshmi', 'paid', 25000, '2026-12-02', { mode: 'bank' }),

    entry('j1', 'p-joseph', 'given', 80000, '2026-08-30'),
    entry('j2', 'p-joseph', 'paid', 30000, '2026-09-30'),
    entry('j3', 'p-joseph', 'paid', 30000, '2026-10-30'),
    entry('j4', 'p-joseph', 'paid', 20000, '2026-11-30'),
  ],
};

/** The file of 11 Dec on the restore screen: 22 entries, balance 1,89,500. */
export const designBackup: AllData = {
  ...designData,
  entries: designData.entries.filter((e) => e.date <= '2026-12-11'),
};

/**
 * Makes today the day of the design for the tests of the file, or of the
 * `describe`, that calls it. Only the clock is fixed: timers run as normal.
 */
export function freezeDesignDate(): void {
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date(2026, 11, 17, 12),
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
  });
  afterEach(() => jest.useRealTimers());
}
