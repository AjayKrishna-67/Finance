import { read, utils, write, type WorkBook, type WorkSheet } from 'xlsx';

import type { AllData } from '@/domain/types';
import { buildBackup } from '@/excel/backup';
import { parseBackup, type Problem } from '@/excel/parse';
import { buildStatement } from '@/excel/statement';
import { SAVED_AT, TODAY, allData, entry, person, ravi, raviEntries } from '@/excel/testData';

const toBytes = (wb: WorkBook) =>
  new Uint8Array(write(wb, { bookType: 'xlsx', type: 'array', compression: true }));

/** The backup of `allData` after a change made in a spreadsheet app. */
function edited(change: (sheets: Record<string, WorkSheet>, wb: WorkBook) => void): Uint8Array {
  const wb = read(buildBackup(allData, SAVED_AT));
  change(wb.Sheets, wb);
  return toBytes(wb);
}

/** Puts values into cells of one sheet: `{ D3: 0 }`. */
const withCells = (sheet: string, cells: Record<string, string | number | boolean>) =>
  edited((sheets) => {
    for (const [address, value] of Object.entries(cells)) {
      utils.sheet_add_aoa(sheets[sheet], [[value]], { origin: address });
    }
  });

function problemsOf(bytes: Uint8Array): Problem[] {
  const result = parseBackup(bytes, TODAY);
  return result.ok ? [] : result.problems;
}

const roundTrip = (data: AllData) => parseBackup(buildBackup(data, SAVED_AT), TODAY);

const dateSerial = (date: string) =>
  (Date.parse(`${date}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000;

describe('round trip', () => {
  it('gives back exactly what was saved, with its counts', () => {
    expect(roundTrip(allData)).toEqual({
      ok: true,
      data: allData,
      info: {
        savedAt: '2026-12-17T06:30:15.123Z',
        peopleCount: 5,
        entryCount: 14,
        balance: 184500,
      },
    });
  });

  it('works with no data', () => {
    const empty: AllData = { people: [], entries: [] };
    expect(roundTrip(empty)).toEqual({
      ok: true,
      data: empty,
      info: { savedAt: SAVED_AT.toISOString(), peopleCount: 0, entryCount: 0, balance: 0 },
    });
  });

  it.each([
    'ரவி குமார்',
    'A/B \\ : * ? " < > | & \'c\'',
    '  spaces  ',
    '=1+1',
    '007',
    '2026-12-17',
    'TRUE',
    'smile 😀',
    // Codes that .xlsx files use for characters, typed as plain text.
    'part _x0041_x0042_',
  ])('keeps the text %j as it is', (text) => {
    const data: AllData = {
      people: [person('p', text, { phone: text, note: `${text}\nsecond line` })],
      entries: [entry('e', 'p', 'given', 1, TODAY, { note: text })],
    };
    expect(roundTrip(data)).toMatchObject({ ok: true, data });
  });
});

describe('a file saved again by a spreadsheet app', () => {
  it('reads date cells and amounts that became text', () => {
    const bytes = edited(({ People, Entries }) => {
      for (const [sheet, column] of [
        [People, 'E'],
        [Entries, 'F'],
      ] as const) {
        for (const address of Object.keys(sheet)) {
          if (!address.startsWith(column) || address === `${column}1`) continue;
          sheet[address] = { t: 'n', v: dateSerial(sheet[address].v), z: 'dd/mm/yyyy' };
        }
      }
      for (const address of Object.keys(Entries)) {
        if (!address.startsWith('E') || address === 'E1') continue;
        Entries[address] = { t: 's', v: String(Entries[address].v) };
      }
    });
    expect(read(bytes).Sheets.Entries.F2.t).toBe('n');
    expect(parseBackup(bytes, TODAY)).toMatchObject({ ok: true, data: allData });
  });

  it('reads amounts as text with commas, numbers for names and true for the reminder', () => {
    const result = parseBackup(
      edited(({ People, Entries }) => {
        utils.sheet_add_aoa(Entries, [['30,000']], { origin: 'E2' });
        utils.sheet_add_aoa(People, [[12345, 9840000001]], { origin: 'B2' });
        utils.sheet_add_aoa(People, [[false]], { origin: 'F2' });
        utils.sheet_add_aoa(People, [[true]], { origin: 'F3' });
      }),
      TODAY,
    );
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    expect(result.data.entries[0].amount).toBe(30000);
    expect(result.data.people[0]).toMatchObject({
      name: '12345',
      phone: '9840000001',
      reminderOn: false,
    });
    expect(result.data.people[1].reminderOn).toBe(true);
  });

  it('reads an older backup that has no person_name and no All entries sheet', () => {
    const bytes = edited((sheets, wb) => {
      const rows: unknown[][] = utils.sheet_to_json(sheets.Entries, { header: 1, defval: null });
      expect(rows[0][2]).toBe('person_name');
      sheets.Entries = utils.aoa_to_sheet(rows.map((row) => row.filter((_, i) => i !== 2)));
      delete sheets['All entries'];
      wb.SheetNames.splice(wb.SheetNames.indexOf('All entries'), 1);
    });
    expect(parseBackup(bytes, TODAY)).toMatchObject({ ok: true, data: allData });
  });

  it('takes names from the People sheet, not from person_name in Entries', () => {
    const bytes = withCells('Entries', { C2: 'Somebody else', C3: '' });
    expect(parseBackup(bytes, TODAY)).toMatchObject({ ok: true, data: allData });
  });

  it('follows the column names, not their order', () => {
    const bytes = edited((sheets) => {
      const rows: unknown[][] = utils.sheet_to_json(sheets.Entries, { header: 1, defval: null });
      sheets.Entries = utils.aoa_to_sheet(rows.map((row) => ['extra', ...row.reverse()]));
    });
    expect(parseBackup(bytes, TODAY)).toMatchObject({ ok: true, data: allData });
  });

  it('ignores columns and sheets it does not know, even beside empty rows', () => {
    const bytes = edited(({ People, Entries }, wb) => {
      utils.sheet_add_aoa(Entries, [['checked'], ['yes']], { origin: 'L1' });
      utils.sheet_add_aoa(Entries, [['call him on Monday']], { origin: 'M30' });
      utils.sheet_add_aoa(People, [['my own remark']], { origin: 'K12' });
      utils.book_append_sheet(wb, utils.aoa_to_sheet([['rough work']]), 'Sheet5');
    });
    expect(parseBackup(bytes, TODAY)).toMatchObject({ ok: true, data: allData });
  });

  it('skips empty rows and still names the row shown in Excel', () => {
    const shifted = (amount: number) =>
      edited((sheets) => {
        const rows: unknown[][] = utils.sheet_to_json(sheets.Entries, { header: 1, defval: null });
        rows.splice(1, 0, [null], ['']);
        rows[4][4] = amount;
        sheets.Entries = utils.aoa_to_sheet(rows);
      });
    expect(parseBackup(shifted(5000), TODAY)).toMatchObject({ ok: true, data: allData });
    expect(problemsOf(shifted(0))).toMatchObject([{ sheet: 'Entries', row: 5 }]);
  });

  it('gives a row without a saved time the time of the file', () => {
    const result = parseBackup(withCells('Entries', { I15: '', J15: 'later' }), TODAY);
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    expect(result.data.entries[13]).toMatchObject({
      createdAt: SAVED_AT.toISOString(),
      updatedAt: SAVED_AT.toISOString(),
    });
  });

  it('ignores the Summary sheet', () => {
    const bytes = edited((sheets, wb) => {
      delete sheets.Summary;
      wb.SheetNames.shift();
    });
    expect(parseBackup(bytes, TODAY)).toMatchObject({ ok: true, data: allData });
  });
});

describe('a file that is not a backup', () => {
  const notABackup = [{ sheet: 'File', row: null, message: 'This file is not a Vishwa backup.' }];
  const csv = new TextEncoder().encode('app,Vishwa\nformat_version,1\n');
  const noInfo = edited((sheets, wb) => {
    delete sheets.Info;
    wb.SheetNames.pop();
  });

  it.each<[string, Uint8Array]>([
    ['random bytes', Uint8Array.from({ length: 500 }, (_, i) => (i * 197 + 31) % 256)],
    ['an empty file', new Uint8Array()],
    ['a photo', new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1])],
    ['a text file', csv],
    ['a cut-off backup', buildBackup(allData, SAVED_AT).slice(0, 4000)],
    ['a zip start with rubbish after it', new Uint8Array([0x50, 0x4b, 3, 4, 9, 9, 9, 9])],
    ['a workbook without Info', noInfo],
    ['a person statement', buildStatement(ravi, raviEntries, SAVED_AT)],
    ['the backup of another app', withCells('Info', { B2: 'Other' })],
    ['a backup without a format version', withCells('Info', { B3: '' })],
  ])('refuses %s', (_, bytes) => {
    expect(problemsOf(bytes)).toEqual(notABackup);
  });

  it('refuses a file from a newer version of the app', () => {
    expect(problemsOf(withCells('Info', { B3: 2 }))).toEqual([
      { sheet: 'File', row: null, message: 'This file was made by a newer version of the app.' },
    ]);
  });

  it('refuses a file whose saved time cannot be read', () => {
    expect(problemsOf(withCells('Info', { B4: 'soon' }))).toEqual([
      { sheet: 'Info', row: null, message: 'The saved time cannot be read.' },
    ]);
  });
});

describe('a backup with mistakes', () => {
  // Row 3 of Entries is Ravi's first payment; row 4 is his second loan.
  it.each<[string, string, Record<string, string | number>, number, string]>([
    ['unknown person', 'Entries', { B4: 'nobody' }, 4, 'This person is not in the People sheet.'],
    ['bad type', 'Entries', { D4: 'lent' }, 4, 'Type must be given or paid.'],
    ['bad mode', 'Entries', { G4: 'gold' }, 4, 'Mode must be cash, upi or bank.'],
    [
      'amount 0',
      'Entries',
      { E4: 0 },
      4,
      'Amount must be a whole number from 1 to 99,99,99,999.',
    ],
    [
      'amount 500.5',
      'Entries',
      { E4: 500.5 },
      4,
      'Amount must be a whole number from 1 to 99,99,99,999.',
    ],
    [
      'amount too large',
      'Entries',
      { E4: 1000000000 },
      4,
      'Amount must be a whole number from 1 to 99,99,99,999.',
    ],
    ['no amount', 'Entries', { E4: '' }, 4, 'Amount must be a whole number from 1 to 99,99,99,999.'],
    ['date in the future', 'Entries', { F7: '2026-12-18' }, 7, 'Date cannot be after today.'],
    ['date that does not exist', 'Entries', { F4: '2026-02-30' }, 4, 'Date is not valid.'],
    ['balance below zero', 'Entries', { E5: 45001 }, 5, 'Balance goes below zero here.'],
    ['entry id used twice', 'Entries', { A4: 'r1' }, 4, 'This id is used more than once.'],
    ['empty entry id', 'Entries', { A4: '' }, 4, 'The id is empty.'],
    ['person id used twice', 'People', { A7: 'p-ravi', B7: 'Copy' }, 7, 'This id is used more than once.'],
    ['empty person id', 'People', { B7: 'No id' }, 7, 'The id is empty.'],
    ['empty name', 'People', { B6: ' ' }, 6, 'The name is empty.'],
    ['bad due date', 'People', { E3: 'Friday' }, 3, 'Next due date is not valid.'],
  ])('names the sheet and row: %s', (_, sheet, cells, row, message) => {
    expect(problemsOf(withCells(sheet, cells))).toEqual([{ sheet, row, message }]);
  });

  it('names the first row below zero in date order', () => {
    // The first loan moves after the first payment, so that payment is at fault.
    expect(problemsOf(withCells('Entries', { F2: '2026-11-20' }))).toEqual([
      { sheet: 'Entries', row: 3, message: 'Balance goes below zero here.' },
    ]);
  });

  it('refuses a date cell after today', () => {
    const bytes = edited(({ Entries }) => {
      Entries.F7 = { t: 'n', v: dateSerial('2026-12-18'), z: 'yyyy-mm-dd' };
    });
    expect(problemsOf(bytes)).toEqual([
      { sheet: 'Entries', row: 7, message: 'Date cannot be after today.' },
    ]);
  });

  it('names a missing column', () => {
    expect(problemsOf(withCells('Entries', { E1: 'money' }))).toEqual([
      { sheet: 'Entries', row: 1, message: 'Column "amount" is missing.' },
    ]);
    expect(problemsOf(withCells('People', { B1: 'title' }))).toEqual([
      { sheet: 'People', row: 1, message: 'Column "name" is missing.' },
    ]);
  });

  it('names a missing sheet', () => {
    const bytes = edited((sheets, wb) => {
      delete sheets.Entries;
      wb.SheetNames.splice(wb.SheetNames.indexOf('Entries'), 1);
    });
    expect(problemsOf(bytes)).toEqual([
      { sheet: 'Entries', row: null, message: 'This sheet is missing.' },
    ]);
  });

  it('stops at five problems', () => {
    const problems = problemsOf(
      withCells('Entries', { D2: 0, D3: 0, D4: 0, D5: 0, D6: 0, D7: 0, D8: 0 }),
    );
    expect(problems.map((problem) => problem.row)).toEqual([2, 3, 4, 5, 6]);
  });
});
