import { read, utils } from 'xlsx';

import { backupFileName, buildBackup } from '@/excel/backup';
import { formatDate } from '@/domain/dates';
import { SAVED_AT, allData } from '@/excel/testData';

function rowsOf(bytes: Uint8Array, sheet: string): unknown[][] {
  return utils.sheet_to_json(read(bytes).Sheets[sheet], { header: 1, defval: null });
}

describe('backupFileName', () => {
  it('carries the local date', () => {
    expect(backupFileName(new Date(2026, 11, 17, 0, 5))).toBe('Vishwa-backup-2026-12-17.xlsx');
    expect(backupFileName(new Date(2026, 0, 2, 23, 55))).toBe('Vishwa-backup-2026-01-02.xlsx');
  });
});

describe('buildBackup', () => {
  const bytes = buildBackup(allData, SAVED_AT);

  it('gives the bytes of a zip file, which is what .xlsx is', () => {
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect([...bytes.slice(0, 2)]).toEqual([0x50, 0x4b]);
  });

  it('has the five sheets in order', () => {
    expect(read(bytes).SheetNames).toEqual(['Summary', 'All entries', 'People', 'Entries', 'Info']);
  });

  it("lists every entry newest first with the person's name, in words and rupees", () => {
    const rows = rowsOf(bytes, 'All entries');
    expect(rows[0]).toEqual(['Name', 'Date', 'Given', 'Paid', 'Mode', 'Note']);
    expect(rows).toHaveLength(allData.entries.length + 1);
    const dates = allData.entries.map((entry) => entry.date).sort().reverse();
    expect(rows[1][1]).toBe(formatDate(dates[0]));
    const shelf = rows.find((row) => row[5] === 'For the new shelf');
    expect(shelf).toEqual(['Ravi Kumar', '22 Nov 2026', 20000, null, 'Cash', 'For the new shelf']);
    const names = new Set(allData.people.map((person) => person.name));
    for (const row of rows.slice(1)) expect(names.has(row[0] as string)).toBe(true);
  });

  it('sums up each person by name, then the total', () => {
    expect(rowsOf(bytes, 'Summary')).toEqual([
      ['Name', 'Phone', 'Given', 'Paid', 'Balance', 'Next due'],
      ['Abdul Rahim', '+91 98400 00002', 100000, 55500, 44500, '12 Dec 2026'],
      ['Joseph', null, 80000, 80000, 0, null],
      ['Lakshmi Stores', null, 120000, 70000, 50000, '2 Jan 2027'],
      ['Meena S.', null, 100000, 40000, 60000, '17 Dec 2026'],
      ['Ravi Kumar', '98400 00001', 50000, 20000, 30000, '20 Dec 2026'],
      ['Total', null, 450000, 265500, 184500, null],
    ]);
  });

  it('shows summary amounts with Indian grouping', () => {
    const summary = read(bytes).Sheets.Summary;
    expect(['C7', 'D7', 'E7', 'E3'].map((cell) => summary[cell].w)).toEqual([
      '4,50,000',
      '2,65,500',
      '1,84,500',
      '0',
    ]);
  });

  it('writes every field of people and entries', () => {
    const people = rowsOf(bytes, 'People');
    expect(people[0]).toEqual([
      'id',
      'name',
      'phone',
      'note',
      'next_due_date',
      'reminder_on',
      'created_at',
      'updated_at',
    ]);
    expect(people[1]).toEqual([
      'p-ravi',
      'Ravi Kumar',
      '98400 00001',
      'Shop near the bus stand',
      '2026-12-20',
      1,
      '2026-11-01T04:00:00.000Z',
      '2026-12-14T04:00:00.000Z',
    ]);
    expect(people[4].slice(4, 6)).toEqual(['2027-01-02', 0]);
    expect(people[5][4]).toBeNull();

    const entries = rowsOf(bytes, 'Entries');
    expect(entries).toHaveLength(15);
    expect(entries[0]).toEqual([
      'id',
      'person_id',
      'person_name',
      'type',
      'amount',
      'date',
      'mode',
      'note',
      'created_at',
      'updated_at',
    ]);
    expect(entries[3]).toEqual([
      'r3',
      'p-ravi',
      'Ravi Kumar',
      'given',
      20000,
      '2026-11-22',
      'cash',
      'For the new shelf',
      '2026-11-22T09:00:00.000Z',
      '2026-11-22T09:00:00.000Z',
    ]);
  });

  it('says what the file is', () => {
    expect(rowsOf(bytes, 'Info')).toEqual([
      ['key', 'value'],
      ['app', 'Vishwa'],
      ['format_version', 1],
      ['saved_at', '2026-12-17T06:30:15.123Z'],
      ['people_count', 5],
      ['entry_count', 14],
    ]);
  });
});
