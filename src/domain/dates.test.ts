import {
  addDays,
  daysBetween,
  formatDate,
  formatShortDate,
  isValidDate,
  todayLocal,
} from '@/domain/dates';

describe('todayLocal', () => {
  it('uses the calendar date on the phone at both ends of the day', () => {
    expect(todayLocal(new Date(2026, 11, 17, 0, 5))).toBe('2026-12-17');
    expect(todayLocal(new Date(2026, 11, 17, 23, 55))).toBe('2026-12-17');
  });

  it('pads the month and the day', () => {
    expect(todayLocal(new Date(2026, 0, 3, 12))).toBe('2026-01-03');
  });

  it('uses the current time when no time is given', () => {
    jest.useFakeTimers({ now: new Date(2027, 1, 9, 8) });
    try {
      expect(todayLocal()).toBe('2027-02-09');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('isValidDate', () => {
  it.each(['2026-12-17', '2026-01-01', '2026-12-31', '2028-02-29'])('accepts %s', (date) => {
    expect(isValidDate(date)).toBe(true);
  });

  it.each([
    '',
    '2026-02-30',
    '2026-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-04-31',
    '2026-12-00',
    '2026-1-5',
    '17-12-2026',
    '2026/12/17',
    '2026-12-17T00:00:00.000Z',
    ' 2026-12-17',
    '2026-12-17\n',
    'today',
  ])('refuses %j', (date) => {
    expect(isValidDate(date)).toBe(false);
  });
});

describe('daysBetween', () => {
  it('counts from the first date to the second', () => {
    expect(daysBetween('2026-12-12', '2026-12-17')).toBe(5);
    expect(daysBetween('2026-12-17', '2026-12-12')).toBe(-5);
    expect(daysBetween('2026-12-17', '2026-12-17')).toBe(0);
  });

  it('crosses months, years and leap days', () => {
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365);
  });

  it('is whole where clocks change', () => {
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(daysBetween('2026-10-01', '2026-12-01')).toBe(61);
  });
});

describe('addDays', () => {
  it('moves forward and back', () => {
    expect(addDays('2026-12-17', 7)).toBe('2026-12-24');
    expect(addDays('2026-12-17', 0)).toBe('2026-12-17');
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('formatting', () => {
  it('writes the full date', () => {
    expect(formatDate('2026-12-01')).toBe('1 Dec 2026');
    expect(formatDate('2026-12-17')).toBe('17 Dec 2026');
  });

  it('writes the short date', () => {
    expect(formatShortDate('2026-12-17')).toBe('17 Dec');
    expect(formatShortDate('2026-12-01')).toBe('1 Dec');
  });

  it('names every month', () => {
    const months = Array.from({ length: 12 }, (_, i) =>
      formatShortDate(`2026-${String(i + 1).padStart(2, '0')}-05`),
    );
    expect(months).toEqual([
      '5 Jan',
      '5 Feb',
      '5 Mar',
      '5 Apr',
      '5 May',
      '5 Jun',
      '5 Jul',
      '5 Aug',
      '5 Sep',
      '5 Oct',
      '5 Nov',
      '5 Dec',
    ]);
  });
});
