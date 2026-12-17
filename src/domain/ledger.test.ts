import {
  checkChange,
  entryErrorMessage,
  firstNegativeRow,
  runningBalance,
  sortEntries,
  totals,
} from '@/domain/ledger';
import { MAX_AMOUNT } from '@/domain/money';
import type { Entry, EntryType } from '@/domain/types';

const TODAY = '2026-12-17';

let nextId = 1;

function entry(type: EntryType, amount: number, date: string, extra: Partial<Entry> = {}): Entry {
  const createdAt = `${date}T09:00:00.000Z`;
  return {
    id: `e${nextId++}`,
    personId: 'ravi',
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

const given = (amount: number, date: string, extra?: Partial<Entry>) =>
  entry('given', amount, date, extra);
const paid = (amount: number, date: string, extra?: Partial<Entry>) =>
  entry('paid', amount, date, extra);

const ravi: Entry[] = [
  given(30000, '2026-11-01'),
  paid(5000, '2026-11-15'),
  given(20000, '2026-11-22'),
  paid(5000, '2026-12-01'),
  paid(5000, '2026-12-10'),
  paid(5000, '2026-12-14'),
];

describe('sortEntries', () => {
  it('orders by date and leaves the input alone', () => {
    const shuffled = [ravi[3], ravi[0], ravi[5], ravi[2], ravi[1], ravi[4]];
    const before = [...shuffled];
    expect(sortEntries(shuffled)).toEqual(ravi);
    expect(shuffled).toEqual(before);
  });

  it('orders the same date by creation time, then by id', () => {
    const late = given(1, '2026-12-01', { id: 'a', createdAt: '2026-12-05T10:00:00.000Z' });
    const early = given(2, '2026-12-01', { id: 'z', createdAt: '2026-12-05T09:00:00.000Z' });
    const sameTime = given(3, '2026-12-01', { id: 'b', createdAt: '2026-12-05T10:00:00.000Z' });
    expect(sortEntries([sameTime, late, early]).map((e) => e.id)).toEqual(['z', 'a', 'b']);
  });

  it('puts the date before the creation time', () => {
    const backDated = given(1, '2026-11-01', { id: 'x', createdAt: '2026-12-16T09:00:00.000Z' });
    const older = given(1, '2026-11-02', { id: 'y', createdAt: '2026-11-02T09:00:00.000Z' });
    expect(sortEntries([older, backDated]).map((e) => e.id)).toEqual(['x', 'y']);
  });
});

describe('runningBalance', () => {
  it('gives the balance after every entry', () => {
    expect(runningBalance(ravi).map((r) => r.balance)).toEqual([
      30000, 25000, 45000, 40000, 35000, 30000,
    ]);
  });

  it('works in date order whatever the input order', () => {
    const rows = runningBalance([...ravi].reverse());
    expect(rows.map((r) => r.entry.id)).toEqual(ravi.map((e) => e.id));
    expect(rows.map((r) => r.balance)).toEqual([30000, 25000, 45000, 40000, 35000, 30000]);
  });

  it('is empty without entries', () => {
    expect(runningBalance([])).toEqual([]);
  });
});

describe('totals', () => {
  it('adds up both sides', () => {
    expect(totals(ravi)).toEqual({ given: 50000, paid: 20000, balance: 30000 });
  });

  it('is zero without entries', () => {
    expect(totals([])).toEqual({ given: 0, paid: 0, balance: 0 });
  });
});

describe('firstNegativeRow', () => {
  it('is -1 when the balance never goes below zero', () => {
    expect(firstNegativeRow([])).toBe(-1);
    expect(firstNegativeRow(ravi)).toBe(-1);
    expect(firstNegativeRow([given(500, '2026-12-01'), paid(500, '2026-12-02')])).toBe(-1);
  });

  it('is the place in date order, not in the input', () => {
    const entries = [
      given(1000, '2026-12-03'),
      paid(600, '2026-12-02'),
      given(500, '2026-12-01'),
    ];
    expect(firstNegativeRow(entries)).toBe(1);
  });
});

describe('checkChange', () => {
  it('allows a payment up to the whole balance', () => {
    expect(checkChange(ravi, { kind: 'add', entry: paid(30000, TODAY) }, TODAY)).toEqual({
      ok: true,
    });
  });

  it('refuses a payment above the balance', () => {
    expect(checkChange(ravi, { kind: 'add', entry: paid(30001, TODAY) }, TODAY)).toEqual({
      ok: false,
      error: 'balance_negative',
      balance: 30000,
    });
  });

  it('refuses a payment dated before any money was given', () => {
    expect(checkChange(ravi, { kind: 'add', entry: paid(1000, '2026-10-31') }, TODAY)).toEqual({
      ok: false,
      error: 'balance_negative',
      balance: 30000,
    });
  });

  it('refuses a back-dated payment that only breaks a later row', () => {
    const entries = [
      given(1000, '2026-12-01'),
      paid(1000, '2026-12-05'),
      given(5000, '2026-12-10'),
    ];
    expect(checkChange(entries, { kind: 'add', entry: paid(500, '2026-12-03') }, TODAY)).toEqual({
      ok: false,
      error: 'balance_negative',
      balance: 5000,
    });
  });

  it('refuses a payment when nothing was given', () => {
    expect(checkChange([], { kind: 'add', entry: paid(1, TODAY) }, TODAY)).toEqual({
      ok: false,
      error: 'balance_negative',
      balance: 0,
    });
  });

  it('refuses to remove money that payments were made against', () => {
    expect(checkChange(ravi, { kind: 'remove', id: ravi[0].id }, TODAY)).toEqual({
      ok: false,
      error: 'balance_negative',
      balance: 30000,
    });
  });

  it('allows removing a payment, and removing money nothing depends on', () => {
    expect(checkChange(ravi, { kind: 'remove', id: ravi[5].id }, TODAY)).toEqual({ ok: true });
    expect(checkChange(ravi, { kind: 'remove', id: ravi[2].id }, TODAY)).toEqual({ ok: true });
  });

  it('checks an edit against the ledger without the old version', () => {
    const edit = (amount: number) =>
      checkChange(ravi, { kind: 'replace', entry: { ...ravi[5], amount } }, TODAY);
    expect(edit(35000)).toEqual({ ok: true });
    expect(edit(35001)).toEqual({ ok: false, error: 'balance_negative', balance: 30000 });
  });

  it('refuses an edit that moves given money after its payments', () => {
    const moved = { ...ravi[0], date: '2026-11-20' };
    expect(checkChange(ravi, { kind: 'replace', entry: moved }, TODAY)).toMatchObject({
      ok: false,
      error: 'balance_negative',
    });
  });

  it.each([0, -5, 1.5, NaN, Infinity, MAX_AMOUNT + 1])('refuses the amount %d', (amount) => {
    const result = { ok: false, error: 'amount_invalid', balance: 30000 };
    expect(checkChange(ravi, { kind: 'add', entry: given(amount, TODAY) }, TODAY)).toEqual(result);
    expect(
      checkChange(ravi, { kind: 'replace', entry: { ...ravi[0], amount } }, TODAY),
    ).toEqual(result);
  });

  it('allows the smallest and the largest amount', () => {
    for (const amount of [1, MAX_AMOUNT]) {
      expect(checkChange([], { kind: 'add', entry: given(amount, TODAY) }, TODAY)).toEqual({
        ok: true,
      });
    }
  });

  it.each(['', '2026-02-30', '17 Dec 2026'])('refuses the date %j', (date) => {
    expect(checkChange(ravi, { kind: 'add', entry: given(100, date) }, TODAY)).toEqual({
      ok: false,
      error: 'date_invalid',
      balance: 30000,
    });
  });

  it('refuses a date after today', () => {
    expect(checkChange(ravi, { kind: 'add', entry: paid(1000, '2026-12-18') }, TODAY)).toEqual({
      ok: false,
      error: 'date_future',
      balance: 30000,
    });
  });

  it('leaves the existing entries alone', () => {
    const before = structuredClone(ravi);
    checkChange(ravi, { kind: 'add', entry: paid(100, TODAY) }, TODAY);
    checkChange(ravi, { kind: 'replace', entry: { ...ravi[1], amount: 1 } }, TODAY);
    checkChange(ravi, { kind: 'remove', id: ravi[5].id }, TODAY);
    expect(ravi).toEqual(before);
  });
});

describe('entryErrorMessage', () => {
  it.each(['given', 'paid'] as const)('explains a bad amount or date for %s', (type) => {
    expect(entryErrorMessage('amount_invalid', type, 30000)).toBe(
      'Enter a whole amount more than 0.',
    );
    expect(entryErrorMessage('date_invalid', type, 30000)).toBe('Choose a date.');
    expect(entryErrorMessage('date_future', type, 30000)).toBe('Date cannot be after today.');
  });

  it('names the balance for a payment', () => {
    expect(entryErrorMessage('balance_negative', 'paid', 30000)).toBe(
      'Payment is more than the balance. Balance is ₹30,000.',
    );
  });

  it('explains a change to given money', () => {
    expect(entryErrorMessage('balance_negative', 'given', 30000)).toBe(
      'This change would make the balance go below zero.',
    );
  });
});
