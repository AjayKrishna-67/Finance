import { utils, write, type CellObject } from 'xlsx';

/** One cell to write. `null` leaves the cell empty. */
export type Cell = string | number | CellObject | null;

export interface Sheet {
  name: string;
  rows: Cell[][];
  /** Column widths in characters. */
  widths: number[];
}

// Excel groups digits by the phone's or PC's own region. This format gives
// Indian grouping everywhere: 1,84,500.
const INDIAN_GROUPING = '[>=10000000]##\\,##\\,##\\,##0;[>=100000]##\\,##\\,##0;##,##0';

/** A number cell that shows an amount the way the app does. */
export function amountCell(amount: number): CellObject {
  return { t: 'n', v: amount, z: INDIAN_GROUPING };
}

/**
 * In an .xlsx file "_x0041_" stands for the character with that code. Text
 * that happens to look like this needs its first "_" written as a code too.
 */
function plainText(cell: Cell): Cell {
  return typeof cell === 'string' ? cell.replace(/_(?=x[\da-f]{4}_)/gi, '_x005F_') : cell;
}

/** The bytes of an .xlsx file with these sheets. */
export function writeWorkbook(sheets: Sheet[], savedAt: Date): Uint8Array {
  const workbook = utils.book_new();
  workbook.Props = { CreatedDate: savedAt };
  for (const { name, rows, widths } of sheets) {
    const sheet = utils.aoa_to_sheet(rows.map((row) => row.map(plainText)));
    sheet['!cols'] = widths.map((wch) => ({ wch }));
    utils.book_append_sheet(workbook, sheet, name);
  }
  // With the shared string table (bookSST) text comes back exactly as written.
  // Without it, text such as "&amp;" is changed on the way.
  return new Uint8Array(write(workbook, { bookType: 'xlsx', type: 'array', bookSST: true }));
}
