import { migrate } from '@/db/migrate';
import { getAllData, listEntries, listPeople, replaceAllData } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import { firstNegativeRow, runningBalance, totals } from '@/domain/ledger';
import { todayLocal } from '@/domain/dates';
import { personStatus, sortPeople, statusLabel } from '@/domain/status';

import { DESIGN_TODAY, RAVI_ID, designBackup, designData, freezeDesignDate } from './designData';
import { openTestDb } from './nodeDb';

async function seeded(): Promise<SqlDb> {
  const db = openTestDb();
  await migrate(db);
  await replaceAllData(db, designData);
  return db;
}

describe('designData', () => {
  it('has the totals of the home card', () => {
    expect(totals(designData.entries)).toEqual({ given: 450000, paid: 265500, balance: 184500 });
  });

  it('has the five rows of the home list, in order', async () => {
    const people = sortPeople(await listPeople(await seeded()), DESIGN_TODAY);
    expect(
      people.map((p) => [
        p.name,
        p.balance,
        p.lastPaidDate,
        statusLabel(personStatus(p, DESIGN_TODAY)),
      ]),
    ).toEqual([
      ['Abdul Rahim', 44500, '2026-11-28', '5 days late'],
      ['Meena S.', 60000, '2026-11-17', 'Due today'],
      ['Ravi Kumar', 30000, '2026-12-14', 'Due 20 Dec'],
      ['Lakshmi Stores', 50000, '2026-12-02', 'Due 2 Jan'],
      ['Joseph', 0, '2026-11-30', 'Settled'],
    ]);
  });

  it("has Ravi Kumar's six entries, newest first", async () => {
    const entries = await listEntries(await seeded(), RAVI_ID);
    expect(totals(entries)).toEqual({ given: 50000, paid: 20000, balance: 30000 });
    expect(
      runningBalance(entries)
        .reverse()
        .map(({ entry: e, balance }) => [e.date, e.mode, e.type, e.amount, balance]),
    ).toEqual([
      ['2026-12-14', 'cash', 'paid', 5000, 30000],
      ['2026-12-10', 'upi', 'paid', 5000, 35000],
      ['2026-12-01', 'cash', 'paid', 5000, 40000],
      ['2026-11-22', 'bank', 'given', 20000, 45000],
      ['2026-11-15', 'cash', 'paid', 5000, 25000],
      ['2026-11-01', 'cash', 'given', 30000, 30000],
    ]);
  });

  it('never takes a balance below zero', () => {
    for (const { id } of designData.people) {
      const entries = designData.entries.filter((e) => e.personId === id);
      expect(firstNegativeRow(entries)).toBe(-1);
    }
  });

  it('comes back from the database unchanged', async () => {
    const saved = await getAllData(await seeded());
    expect(saved.people).toHaveLength(5);
    expect(saved.people).toEqual(expect.arrayContaining(designData.people));
    expect(saved.entries).toHaveLength(23);
    expect(saved.entries).toEqual(expect.arrayContaining(designData.entries));
  });
});

describe('designBackup', () => {
  it('has the counts of the restore screen', () => {
    expect(designBackup.people).toHaveLength(5);
    expect(designBackup.entries).toHaveLength(22);
    expect(totals(designBackup.entries).balance).toBe(189500);
  });
});

describe('freezeDesignDate', () => {
  freezeDesignDate();

  it('makes today the day of the design', () => {
    expect(todayLocal()).toBe(DESIGN_TODAY);
  });

  it('leaves timers running', async () => {
    await new Promise((resolve) => setTimeout(resolve, 1));
  });
});
