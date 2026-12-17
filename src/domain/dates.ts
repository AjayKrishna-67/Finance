// Dates are local calendar dates written `YYYY-MM-DD`, so plain string
// comparison puts them in order. Date maths uses UTC midnights, where every day
// has 24 hours, so neither the time zone nor a clock change can shift a day.

const DAY_MS = 24 * 60 * 60 * 1000;

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function split(date: string): [year: number, month: number, day: number] {
  const [year, month, day] = date.split('-').map(Number);
  return [year, month, day];
}

function toUtcMs(date: string): number {
  const [year, month, day] = split(date);
  return Date.UTC(year, month - 1, day);
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The calendar date on the phone's own clock. */
export function todayLocal(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** True only for a real calendar date written `YYYY-MM-DD`. */
export function isValidDate(s: string): boolean {
  // Date.UTC rolls a day such as 30 February into the next month, so a date is
  // real only when it comes back unchanged.
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && fromUtcMs(toUtcMs(s)) === s;
}

/** Days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return (toUtcMs(to) - toUtcMs(from)) / DAY_MS;
}

export function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** "17 Dec 2026". Expects a valid date. */
export function formatDate(s: string): string {
  return `${formatShortDate(s)} ${split(s)[0]}`;
}

/** "17 Dec". Expects a valid date. */
export function formatShortDate(s: string): string {
  const [, month, day] = split(s);
  return `${day} ${MONTHS[month - 1]}`;
}
