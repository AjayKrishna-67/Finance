import {
  NO_FILTER,
  entryTotals,
  filterEntries,
  newestFirst,
  type EntryWithPerson,
} from './entryFilter';

function row(
  id: string,
  personName: string,
  type: 'given' | 'paid',
  amount: number,
  date: string,
  createdAt = `${date}T10:00:00.000Z`,
): EntryWithPerson {
  return {
    id,
    personId: `p-${personName}`,
    personName,
    type,
    amount,
    date,
    mode: 'cash',
    note: '',
    createdAt,
    updatedAt: createdAt,
  };
}

const ROWS = [
  row('e1', 'Ravi Kumar', 'given', 50000, '2026-10-01'),
  row('e2', 'Ravi Kumar', 'paid', 5000, '2026-11-15'),
  row('e3', 'Meena S.', 'given', 20000, '2026-11-20'),
  row('e4', 'Abdul Rahim', 'paid', 3000, '2026-12-01'),
  row('e5', 'ravi  shankar', 'paid', 1000, '2026-12-10'),
];

const ids = (rows: EntryWithPerson[]) => rows.map((each) => each.id);

describe('filterEntries', () => {
  it('keeps everything with no filter', () => {
    expect(ids(filterEntries(ROWS, NO_FILTER))).toEqual(['e1', 'e2', 'e3', 'e4', 'e5']);
  });

  it('finds part of a name, without caring about case or extra spaces', () => {
    expect(ids(filterEntries(ROWS, { ...NO_FILTER, name: '  RAVI ' }))).toEqual(['e1', 'e2', 'e5']);
    expect(ids(filterEntries(ROWS, { ...NO_FILTER, name: 'ravi shankar' }))).toEqual(['e5']);
    expect(filterEntries(ROWS, { ...NO_FILTER, name: 'nobody' })).toEqual([]);
  });

  it('shows only money given, or only payments', () => {
    expect(ids(filterEntries(ROWS, { ...NO_FILTER, type: 'given' }))).toEqual(['e1', 'e3']);
    expect(ids(filterEntries(ROWS, { ...NO_FILTER, type: 'paid' }))).toEqual(['e2', 'e4', 'e5']);
  });

  it('includes both ends of the date range', () => {
    const filter = { ...NO_FILTER, from: '2026-11-15', to: '2026-12-01' };
    expect(ids(filterEntries(ROWS, filter))).toEqual(['e2', 'e3', 'e4']);
  });

  it('works with only a first date or only a last date', () => {
    expect(ids(filterEntries(ROWS, { ...NO_FILTER, from: '2026-12-01' }))).toEqual(['e4', 'e5']);
    expect(ids(filterEntries(ROWS, { ...NO_FILTER, to: '2026-10-01' }))).toEqual(['e1']);
  });

  it('swaps a range that was picked the wrong way round', () => {
    const filter = { ...NO_FILTER, from: '2026-12-01', to: '2026-11-15' };
    expect(ids(filterEntries(ROWS, filter))).toEqual(['e2', 'e3', 'e4']);
  });

  it('combines name, type and dates', () => {
    const filter = { name: 'ravi', type: 'paid' as const, from: '2026-11-01', to: '2026-11-30' };
    expect(ids(filterEntries(ROWS, filter))).toEqual(['e2']);
  });
});

describe('newestFirst', () => {
  it('puts the newest date first, and the last saved first on one date', () => {
    const sameDay = [
      row('a', 'X', 'given', 1, '2026-12-01', '2026-12-01T08:00:00.000Z'),
      row('b', 'X', 'paid', 1, '2026-12-01', '2026-12-01T09:00:00.000Z'),
      row('c', 'X', 'given', 1, '2026-12-05'),
      row('d', 'X', 'given', 1, '2026-11-01'),
    ];
    expect(ids(newestFirst(sameDay))).toEqual(['c', 'b', 'a', 'd']);
  });

  it('does not change the list it was given', () => {
    const copy = [...ROWS];
    newestFirst(ROWS);
    expect(ROWS).toEqual(copy);
  });
});

describe('entryTotals', () => {
  it('adds money given and payments separately', () => {
    expect(entryTotals(ROWS)).toEqual({ given: 70000, paid: 9000 });
    expect(entryTotals([])).toEqual({ given: 0, paid: 0 });
  });
});
