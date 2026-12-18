import { read, utils } from 'xlsx';

import { buildStatement, statementFileName } from '@/excel/statement';
import { SAVED_AT, person, ravi, raviEntries } from '@/excel/testData';

const date = new Date(2026, 11, 17, 12);

describe('statementFileName', () => {
  it('gives every person a name of their own', () => {
    const names = ['Ravi', 'Ravi', 'Ravi 2', 'RAVI', '***', '?'];
    const files = names.map((name, index) => statementFileName(name, date, names.slice(0, index)));
    expect(files).toEqual([
      'Statement-Ravi-2026-12-17.xlsx',
      'Statement-Ravi-2-2026-12-17.xlsx',
      'Statement-Ravi-2-2-2026-12-17.xlsx',
      'Statement-RAVI-3-2026-12-17.xlsx',
      'Statement-person-2026-12-17.xlsx',
      'Statement-person-2-2026-12-17.xlsx',
    ]);
  });

  it('cleans the name for use in a file name', () => {
    expect(statementFileName('Ravi Kumar', date)).toBe('Statement-Ravi-Kumar-2026-12-17.xlsx');
    expect(statementFileName('Ravi / Kumar', date)).toBe('Statement-Ravi-Kumar-2026-12-17.xlsx');
    expect(statementFileName('  Meena S. ', date)).toBe('Statement-Meena-S-2026-12-17.xlsx');
    expect(statementFileName('A_b-c 2', date)).toBe('Statement-A_b-c-2-2026-12-17.xlsx');
  });

  it('keeps names in any script whole, vowel signs included', () => {
    expect(statementFileName('ரவி குமார்', date)).toBe('Statement-ரவி-குமார்-2026-12-17.xlsx');
    expect(statementFileName('रवि', date)).toBe('Statement-रवि-2026-12-17.xlsx');
  });

  it('says "person" when nothing is left', () => {
    expect(statementFileName('/\\:*?"<>|', date)).toBe('Statement-person-2026-12-17.xlsx');
    expect(statementFileName(' - ', date)).toBe('Statement-person-2026-12-17.xlsx');
    expect(statementFileName('', date)).toBe('Statement-person-2026-12-17.xlsx');
  });

  it('cuts a long name at 40 characters', () => {
    expect(statementFileName('a'.repeat(100), date)).toBe(
      `Statement-${'a'.repeat(40)}-2026-12-17.xlsx`,
    );
    // The cut falls on the space, which must not leave a double hyphen.
    expect(statementFileName(`${'a'.repeat(39)} bc`, date)).toBe(
      `Statement-${'a'.repeat(39)}-2026-12-17.xlsx`,
    );
  });
});

describe('buildStatement', () => {
  const workbook = (entries = raviEntries, who = ravi) =>
    read(buildStatement(who, entries, SAVED_AT));
  const rows = (...args: Parameters<typeof workbook>): unknown[][] =>
    utils.sheet_to_json(workbook(...args).Sheets.Statement, { header: 1, defval: null });

  const header = ['Name', 'Date', 'Given', 'Paid', 'Balance', 'Mode', 'Note'];

  it('is one sheet with the totals, then every entry with the running balance', () => {
    expect(workbook().SheetNames).toEqual(['Statement']);
    expect(rows()).toEqual([
      ['Ravi Kumar', null, null, null, null, null, null],
      ['98400 00001', null, null, null, null, null, null],
      ['Given', 50000, null, null, null, null, null],
      ['Paid', 20000, null, null, null, null, null],
      ['Balance', 30000, null, null, null, null, null],
      [null, null, null, null, null, null, null],
      header,
      ['Ravi Kumar', '1 Nov 2026', 30000, null, 30000, 'Bank', null],
      ['Ravi Kumar', '15 Nov 2026', null, 5000, 25000, 'Cash', null],
      ['Ravi Kumar', '22 Nov 2026', 20000, null, 45000, 'Cash', 'For the new shelf'],
      ['Ravi Kumar', '1 Dec 2026', null, 5000, 40000, 'UPI', null],
      ['Ravi Kumar', '10 Dec 2026', null, 5000, 35000, 'Cash', null],
      ['Ravi Kumar', '14 Dec 2026', null, 5000, 30000, 'UPI', null],
    ]);
  });

  it('puts entries in date order whatever the input order', () => {
    expect(rows([...raviEntries].reverse())).toEqual(rows());
  });

  it("leaves out the owner's private note about the person", () => {
    expect(JSON.stringify(rows())).not.toContain('bus stand');
  });

  it('keeps the same layout without a phone and without entries', () => {
    const empty = rows([], person('x', 'New'));
    expect(empty).toHaveLength(7);
    expect(empty[0][0]).toBe('New');
    expect(empty[1][0]).toBeNull();
    expect(empty[4].slice(0, 2)).toEqual(['Balance', 0]);
    expect(empty[6]).toEqual(header);
  });
});
