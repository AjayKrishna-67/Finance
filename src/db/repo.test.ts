import { migrate } from '@/db/migrate';
import {
  addEntry,
  createPerson,
  deleteEntry,
  deletePerson,
  EntryRuleError,
  getAllData,
  getEntry,
  getPersonSummary,
  getSetting,
  listAllEntries,
  listEntries,
  listPeople,
  replaceAllData,
  SETTING_DEFAULTS,
  setSetting,
  updateEntry,
  updatePerson,
  type EntryInput,
  type SettingKey,
} from '@/db/repo';
import type { SqlDb } from '@/db/types';
import type { AllData, Entry, EntryType, Person } from '@/domain/types';
import { openTestDb } from '@/testing/nodeDb';

const TODAY = '2026-12-17';

let db: SqlDb;

beforeEach(async () => {
  db = openTestDb();
  await migrate(db);
});

afterEach(() => {
  jest.restoreAllMocks();
});

function add(
  personId: string,
  type: EntryType,
  amount: number,
  date: string,
  extra: Partial<EntryInput> = {},
): Promise<Entry> {
  return addEntry(db, { personId, type, amount, date, mode: 'cash', note: '', ...extra }, TODAY);
}

/** Ravi with his six entries, saved in mixed date order. */
async function addRavi(): Promise<Person> {
  const ravi = await createPerson(db, { name: 'Ravi Kumar' });
  await add(ravi.id, 'given', 20000, '2026-11-22');
  await add(ravi.id, 'given', 30000, '2026-11-01');
  await add(ravi.id, 'paid', 5000, '2026-12-14');
  await add(ravi.id, 'paid', 5000, '2026-11-15');
  await add(ravi.id, 'paid', 5000, '2026-12-10');
  await add(ravi.id, 'paid', 5000, '2026-12-01');
  return ravi;
}

/** The error a promise rejects with; fails when it does not reject. */
async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected a rejection');
}

describe('migrate', () => {
  it('can run twice and keeps data', async () => {
    const person = await createPerson(db, { name: 'Meena' });
    await migrate(db);
    expect((await listPeople(db)).map((p) => p.id)).toEqual([person.id]);
  });

  it('can run twice at the same time on a new database', async () => {
    const fresh = openTestDb();
    await Promise.all([migrate(fresh), migrate(fresh)]);
    expect(await listPeople(fresh)).toEqual([]);
  });
});

describe('people', () => {
  it('creates and lists a person with zero totals', async () => {
    const person = await createPerson(db, { name: '  Meena  ' });
    expect(person).toMatchObject({
      name: 'Meena',
      phone: '',
      note: '',
      nextDueDate: null,
      reminderOn: true,
    });
    const summary = {
      ...person,
      given: 0,
      paid: 0,
      balance: 0,
      entryCount: 0,
      lastPaidDate: null,
    };
    expect(await listPeople(db)).toEqual([summary]);
    expect(await getPersonSummary(db, person.id)).toEqual(summary);
  });

  it('refuses an empty name', async () => {
    await expect(createPerson(db, { name: '   ' })).rejects.toThrow('name_required');
    expect(await listPeople(db)).toEqual([]);
  });

  it('returns null for a person who is not there', async () => {
    expect(await getPersonSummary(db, 'missing')).toBeNull();
  });

  it('keeps names with quotes and Tamil script as typed', async () => {
    const names = [`O'Brien "Bob"; DROP TABLE people;`, 'ரவி குமார்'];
    for (const name of names) await createPerson(db, { name });
    expect((await listPeople(db)).map((p) => p.name).sort()).toEqual([...names].sort());
  });

  it('updates only the fields in the patch', async () => {
    const person = await createPerson(db, { name: 'Meena', phone: '98400 11111', note: 'Shop' });
    await updatePerson(db, person.id, { nextDueDate: '2026-12-20', reminderOn: false });
    await updatePerson(db, person.id, { name: ' Meena Devi ', phone: undefined });
    expect(await getPersonSummary(db, person.id)).toMatchObject({
      name: 'Meena Devi',
      phone: '98400 11111',
      note: 'Shop',
      nextDueDate: '2026-12-20',
      reminderOn: false,
    });
    await updatePerson(db, person.id, { nextDueDate: null });
    expect((await getPersonSummary(db, person.id))?.nextDueDate).toBeNull();
  });

  it('refuses to blank a name or to update a missing person', async () => {
    const person = await createPerson(db, { name: 'Meena' });
    await expect(updatePerson(db, person.id, { name: ' ' })).rejects.toThrow('name_required');
    await expect(updatePerson(db, 'missing', { note: 'x' })).rejects.toThrow('person_not_found');
    expect((await getPersonSummary(db, person.id))?.name).toBe('Meena');
  });

  it('deletes a person with their entries and nobody else', async () => {
    const ravi = await addRavi();
    const meena = await createPerson(db, { name: 'Meena' });
    await add(meena.id, 'given', 1000, '2026-12-01');
    await deletePerson(db, ravi.id);
    expect(await getPersonSummary(db, ravi.id)).toBeNull();
    expect(await listEntries(db, ravi.id)).toEqual([]);
    const left = await getAllData(db);
    expect(left.people.map((p) => p.id)).toEqual([meena.id]);
    expect(left.entries.map((e) => e.personId)).toEqual([meena.id]);
  });
});

describe('entries', () => {
  it("lists everybody's entries newest first, with the person's name", async () => {
    const ravi = await addRavi();
    const meena = await createPerson(db, { name: 'Meena' });
    await add(meena.id, 'given', 1000, '2026-12-16');
    const all = await listAllEntries(db);
    expect(all.map((e) => [e.personName, e.date, e.type, e.amount])).toEqual([
      ['Meena', '2026-12-16', 'given', 1000],
      ['Ravi Kumar', '2026-12-14', 'paid', 5000],
      ['Ravi Kumar', '2026-12-10', 'paid', 5000],
      ['Ravi Kumar', '2026-12-01', 'paid', 5000],
      ['Ravi Kumar', '2026-11-22', 'given', 20000],
      ['Ravi Kumar', '2026-11-15', 'paid', 5000],
      ['Ravi Kumar', '2026-11-01', 'given', 30000],
    ]);
    expect(all[1].personId).toBe(ravi.id);
    await updatePerson(db, meena.id, { name: 'Meena S.' });
    expect((await listAllEntries(db))[0].personName).toBe('Meena S.');
  });

  it('lists entries oldest first and sums them', async () => {
    const ravi = await addRavi();
    const entries = await listEntries(db, ravi.id);
    expect(entries.map((e) => [e.date, e.type, e.amount])).toEqual([
      ['2026-11-01', 'given', 30000],
      ['2026-11-15', 'paid', 5000],
      ['2026-11-22', 'given', 20000],
      ['2026-12-01', 'paid', 5000],
      ['2026-12-10', 'paid', 5000],
      ['2026-12-14', 'paid', 5000],
    ]);
    expect(await getPersonSummary(db, ravi.id)).toMatchObject({
      given: 50000,
      paid: 20000,
      balance: 30000,
      entryCount: 6,
      lastPaidDate: '2026-12-14',
    });
  });

  it('keeps every field of an entry', async () => {
    const ravi = await createPerson(db, { name: 'Ravi' });
    const saved = await add(ravi.id, 'given', 99_99_99_999, '2026-12-01', {
      mode: 'upi',
      note: "for Ravi's shop",
    });
    expect(saved).toMatchObject({ personId: ravi.id, mode: 'upi', note: "for Ravi's shop" });
    expect(await getEntry(db, saved.id)).toEqual(saved);
    expect(await getEntry(db, 'missing')).toBeNull();
  });

  it('refuses a payment above the balance and changes nothing', async () => {
    const ravi = await addRavi();
    await updatePerson(db, ravi.id, { nextDueDate: TODAY });
    const before = await getAllData(db);
    const error = await rejection(add(ravi.id, 'paid', 30001, TODAY));
    expect(error).toBeInstanceOf(EntryRuleError);
    expect(error).toMatchObject({ code: 'balance_negative', balance: 30000 });
    expect(await getAllData(db)).toEqual(before);
    await add(ravi.id, 'paid', 30000, TODAY);
    expect((await getPersonSummary(db, ravi.id))?.balance).toBe(0);
  });

  it('refuses a wrong amount, a wrong date and a date after today', async () => {
    const ravi = await createPerson(db, { name: 'Ravi' });
    await expect(add(ravi.id, 'given', 0, TODAY)).rejects.toMatchObject({ code: 'amount_invalid' });
    await expect(add(ravi.id, 'given', 5, '2026-02-30')).rejects.toMatchObject({
      code: 'date_invalid',
    });
    await expect(add(ravi.id, 'given', 5, '2026-12-18')).rejects.toMatchObject({
      code: 'date_future',
    });
    expect(await listEntries(db, ravi.id)).toEqual([]);
  });

  it('refuses an entry for a person who is not there', async () => {
    await expect(add('missing', 'given', 500, TODAY)).rejects.toThrow('person_not_found');
    expect((await getAllData(db)).entries).toEqual([]);
  });

  it('lets only one of two payments saved at the same moment use the balance', async () => {
    const ravi = await addRavi();
    const results = await Promise.allSettled([
      add(ravi.id, 'paid', 30000, TODAY),
      add(ravi.id, 'paid', 30000, TODAY),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await getPersonSummary(db, ravi.id))?.balance).toBe(0);
  });

  it('keeps saving order on one date even when the clock stands still or goes back', async () => {
    const ravi = await createPerson(db, { name: 'Ravi' });
    const now = jest.spyOn(Date, 'now');
    const saved: string[] = [];
    for (const time of ['10:05', '10:05', '10:00', '10:00', '09:00', '09:00']) {
      now.mockReturnValue(Date.parse(`2026-12-17T${time}:00.000Z`));
      const type = saved.length % 2 === 0 ? 'given' : 'paid';
      saved.push((await add(ravi.id, type, 1000, TODAY)).id);
    }
    expect((await listEntries(db, ravi.id)).map((e) => e.id)).toEqual(saved);
  });

  it('updates a payment only within what the balance allows', async () => {
    const ravi = await addRavi();
    const last = (await listEntries(db, ravi.id))[5];
    await expect(updateEntry(db, last.id, { amount: 35001 }, TODAY)).rejects.toMatchObject({
      code: 'balance_negative',
      balance: 30000,
    });
    expect(await getEntry(db, last.id)).toEqual(last);

    const updated = await updateEntry(db, last.id, { amount: 4000, mode: 'bank' }, TODAY);
    expect(updated).toMatchObject({ ...last, amount: 4000, mode: 'bank', updatedAt: expect.any(String) });
    expect(await getEntry(db, last.id)).toEqual(updated);
    expect((await getPersonSummary(db, ravi.id))?.balance).toBe(31000);
  });

  it('refuses to update an entry that is not there', async () => {
    await expect(updateEntry(db, 'missing', { amount: 5 }, TODAY)).rejects.toThrow(
      'entry_not_found',
    );
  });

  it('deletes an entry only when the balance stays at zero or more', async () => {
    const ravi = await addRavi();
    const entries = await listEntries(db, ravi.id);
    const error = await rejection(deleteEntry(db, entries[0].id, TODAY));
    expect(error).toBeInstanceOf(EntryRuleError);
    expect(error).toMatchObject({ code: 'balance_negative', balance: 30000 });
    expect(await listEntries(db, ravi.id)).toEqual(entries);

    await deleteEntry(db, entries[5].id, TODAY);
    expect(await listEntries(db, ravi.id)).toEqual(entries.slice(0, 5));
    expect((await getPersonSummary(db, ravi.id))?.balance).toBe(35000);
  });

  it('ignores a second delete of the same entry', async () => {
    const ravi = await addRavi();
    const last = (await listEntries(db, ravi.id))[5];
    await deleteEntry(db, last.id, TODAY);
    await deleteEntry(db, last.id, TODAY);
    expect(await listEntries(db, ravi.id)).toHaveLength(5);
  });
});

describe('due date after an entry', () => {
  async function dueAfter(type: EntryType, nextDueDate: string): Promise<string | null | undefined> {
    const person = await createPerson(db, { name: 'Ravi' });
    await add(person.id, 'given', 1000, '2026-12-01');
    await updatePerson(db, person.id, { nextDueDate });
    await add(person.id, type, 500, '2026-12-16');
    return (await getPersonSummary(db, person.id))?.nextDueDate;
  }

  it('is cleared by a payment when it has come', async () => {
    expect(await dueAfter('paid', '2026-12-15')).toBeNull();
    expect(await dueAfter('paid', TODAY)).toBeNull();
  });

  it('is kept by a payment when it is still ahead', async () => {
    expect(await dueAfter('paid', '2026-12-20')).toBe('2026-12-20');
  });

  it('is kept when more money is given', async () => {
    expect(await dueAfter('given', '2026-12-15')).toBe('2026-12-15');
  });

  describe('when money is given to a person who had paid everything', () => {
    async function dueAfterNewLoan(nextDueDate: string): Promise<string | null | undefined> {
      const person = await createPerson(db, { name: 'Ravi' });
      await add(person.id, 'given', 1000, '2026-12-01');
      await add(person.id, 'paid', 1000, '2026-12-10');
      await updatePerson(db, person.id, { nextDueDate });
      await add(person.id, 'given', 8000, TODAY);
      return (await getPersonSummary(db, person.id))?.nextDueDate;
    }

    it('is cleared when it has come, because it was for the older money', async () => {
      expect(await dueAfterNewLoan('2026-12-15')).toBeNull();
      expect(await dueAfterNewLoan(TODAY)).toBeNull();
    });

    it('is kept when it is still ahead', async () => {
      expect(await dueAfterNewLoan('2026-12-20')).toBe('2026-12-20');
    });
  });

  it('is kept when the first money is given after the date was set', async () => {
    const person = await createPerson(db, { name: 'Ravi' });
    await updatePerson(db, person.id, { nextDueDate: '2026-12-15' });
    await add(person.id, 'given', 8000, '2026-12-01');
    expect((await getPersonSummary(db, person.id))?.nextDueDate).toBe('2026-12-15');
  });
});

describe('getAllData and replaceAllData', () => {
  const stamp = '2026-10-01T09:00:00.000Z';
  const data: AllData = {
    people: [
      {
        id: 'p1',
        name: 'Selvi',
        phone: '98400 22222',
        note: 'Tailor',
        nextDueDate: '2026-12-25',
        reminderOn: false,
        createdAt: stamp,
        updatedAt: stamp,
      },
      {
        id: 'p2',
        name: 'Arun',
        phone: '',
        note: '',
        nextDueDate: null,
        reminderOn: true,
        createdAt: '2026-10-02T09:00:00.000Z',
        updatedAt: stamp,
      },
    ],
    entries: [
      {
        id: 'e1',
        personId: 'p1',
        type: 'given',
        amount: 60000,
        date: '2026-10-01',
        mode: 'bank',
        note: 'first',
        createdAt: stamp,
        updatedAt: stamp,
      },
    ],
  };

  it('replaces everything and keeps ids', async () => {
    await addRavi();
    await replaceAllData(db, data);
    expect(await getAllData(db)).toEqual(data);
    expect(await getPersonSummary(db, 'p1')).toMatchObject({ balance: 60000, entryCount: 1 });
  });

  it('keeps the old data when an entry has no person', async () => {
    await addRavi();
    const before = await getAllData(db);
    const broken = { ...data, entries: [{ ...data.entries[0], personId: 'nobody' }] };
    await expect(replaceAllData(db, broken)).rejects.toThrow('person_not_found');
    expect(await getAllData(db)).toEqual(before);
  });

  it('keeps the old data when saving fails half way', async () => {
    await addRavi();
    const before = await getAllData(db);
    const broken = { ...data, entries: [data.entries[0], data.entries[0]] };
    await expect(replaceAllData(db, broken)).rejects.toThrow();
    expect(await getAllData(db)).toEqual(before);
  });

  it('leaves settings alone', async () => {
    await setSetting(db, 'reminder_time', '18:30');
    await replaceAllData(db, data);
    expect(await getSetting(db, 'reminder_time')).toBe('18:30');
  });
});

describe('settings', () => {
  it('has the agreed defaults', async () => {
    expect(SETTING_DEFAULTS).toEqual({
      first_run_done: null,
      lock_enabled: '0',
      due_reminders_on: '1',
      backup_reminder_on: '1',
      reminder_time: '09:00',
      last_backup_at: null,
      last_backup_file: null,
      backup_folder_uri: null,
      saved_files: null,
    });
    for (const key of Object.keys(SETTING_DEFAULTS) as SettingKey[]) {
      expect(await getSetting(db, key)).toBe(SETTING_DEFAULTS[key]);
    }
  });

  it('keeps a value until it is set to null', async () => {
    await setSetting(db, 'reminder_time', '18:30');
    await setSetting(db, 'reminder_time', '07:15');
    expect(await getSetting(db, 'reminder_time')).toBe('07:15');
    await setSetting(db, 'reminder_time', null);
    expect(await getSetting(db, 'reminder_time')).toBe('09:00');
  });
});
