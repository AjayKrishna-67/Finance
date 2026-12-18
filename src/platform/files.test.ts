import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { read, utils } from 'xlsx';

import { migrate } from '@/db/migrate';
import {
  addEntry,
  createPerson,
  deletePerson,
  getAllData,
  getSetting,
  replaceAllData,
  setSetting,
  updateEntry,
} from '@/db/repo';
import type { SqlDb } from '@/db/types';
import type { AllData } from '@/domain/types';
import { parseBackup } from '@/excel/parse';
import { allData, entry, person, TODAY } from '@/excel/testData';
import {
  downloadBackup,
  downloadStatement,
  pickExcel,
  pickExcelFile,
  saveToPhone,
  shareLastFile,
  type ToSave,
} from '@/platform/files';
import { notifyExcelSaved, syncBackupReminder } from '@/platform/notifications';
import { openTestDb } from '@/testing/nodeDb';

// expo-file-system runs for real here, on the in-memory files of jest-expo.
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('@/platform/notifications', () => ({
  notifyExcelSaved: jest.fn(),
  syncBackupReminder: jest.fn(),
}));

const TREE = 'content://com.android.externalstorage.documents/tree/';
const VISHWA = `${TREE}primary%3ADownload%2FVishwa/`;
const OTHER = `${TREE}primary%3ADocuments%2FMoney/`;
/** Noon on the phone's own clock, so file names carry this date in every time zone. */
const NOW = new Date(2026, 11, 17, 12);
const BACKUP = 'Vishwa-backup-2026-12-17.xlsx';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const bytes = (...values: number[]) => new Uint8Array(values);

const save = (name: string, content: Uint8Array, extra: Partial<ToSave> = {}) =>
  saveToPhone(db, { name, bytes: content, owner: 'test', savedAt: NOW, ...extra });

/** The copies in the app's own cache, by name. */
const cached = () => Paths.cache.list().map((item) => decodeURIComponent(item.uri).split('/').pop());

/** The files in a folder by name, with their bytes. */
function filesIn(uri: string): Record<string, number[]> {
  return Object.fromEntries(
    new Directory(uri)
      .list()
      .map((item) => [
        decodeURIComponent(item.uri).split('/').pop() ?? '',
        Array.from((item as File).bytesSync()),
      ]),
  );
}

const makeFolder = (uri: string) =>
  new Directory(uri).create({ intermediates: true, idempotent: true });

const cancelledPicker = () =>
  Object.assign(new Error('The file picker was cancelled by the user'), {
    code: 'ERR_PICKER_CANCELLED',
  });

/** Writing to the app's own cache still works; writing to the picked folder does not. */
function failWritesInFolder() {
  const original = File.prototype.write;
  jest.spyOn(File.prototype, 'write').mockImplementation(async function (this: File, content) {
    if (this.uri.startsWith('content:')) throw new Error('No space left on device');
    return original.call(this, content);
  });
}

let db: SqlDb;
let pickFolder: jest.SpyInstance;
let createFile: jest.SpyInstance;

beforeEach(async () => {
  jest.clearAllMocks();
  for (const uri of [VISHWA, OTHER]) {
    const folder = new Directory(uri);
    if (folder.exists) folder.delete();
    makeFolder(uri);
  }
  for (const item of Paths.cache.list()) item.delete();

  pickFolder = jest
    .spyOn(Directory, 'pickDirectoryAsync')
    .mockImplementation(async () => new Directory(VISHWA));
  // Android names files in a picked folder itself: the whole document id is one
  // encoded part, and a name that is taken becomes "name (1).xlsx".
  const original = Directory.prototype.createFile;
  createFile = jest
    .spyOn(Directory.prototype, 'createFile')
    .mockImplementation(function (this: Directory, name: string, mimeType: string | null) {
      const taken = Object.keys(filesIn(this.uri));
      const folderId = decodeURIComponent(this.uri).split('/tree/')[1];
      let free = name;
      for (let n = 1; taken.includes(free); n += 1) free = name.replace('.xlsx', ` (${n}).xlsx`);
      return original.call(this, encodeURIComponent(folderId + free), mimeType);
    });

  jest.mocked(isAvailableAsync).mockResolvedValue(true);
  jest.mocked(shareAsync).mockResolvedValue(undefined);

  db = openTestDb();
  await migrate(db);
});

afterEach(() => jest.restoreAllMocks());

describe('saveToPhone', () => {
  it('asks for a folder once, then keeps using it', async () => {
    expect(await save('a.xlsx', bytes(1, 2))).toEqual({
      ok: true,
      where: 'Vishwa',
      fileName: 'a.xlsx',
    });
    expect(await save('b.xlsx', bytes(3))).toEqual({
      ok: true,
      where: 'Vishwa',
      fileName: 'b.xlsx',
    });
    expect(pickFolder).toHaveBeenCalledTimes(1);
    expect(await getSetting(db, 'backup_folder_uri')).toBe(VISHWA);
    expect(createFile).toHaveBeenCalledWith('a.xlsx', XLSX);
    expect(filesIn(VISHWA)).toEqual({ 'a.xlsx': [1, 2], 'b.xlsx': [3] });
  });

  it('gives plain words when the folder has no name to show', async () => {
    const opaque = 'content://com.android.providers.downloads.documents/tree/msd%3A42/';
    makeFolder(opaque);
    pickFolder.mockResolvedValue(new Directory(opaque));
    expect(await save('a.xlsx', bytes(1))).toEqual({
      ok: true,
      where: 'your backup folder',
      fileName: 'a.xlsx',
    });
  });

  it('does nothing when the owner closes the folder picker', async () => {
    pickFolder.mockRejectedValue(cancelledPicker());
    expect(await save('a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'cancelled' });
    expect(await getSetting(db, 'backup_folder_uri')).toBeNull();
  });

  it('fails when the folder picker cannot open', async () => {
    pickFolder.mockRejectedValue(new Error('no activity'));
    expect(await save('a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'failed' });
  });

  it('asks again when access to the folder is lost', async () => {
    await setSetting(db, 'backup_folder_uri', OTHER);
    new Directory(OTHER).delete();
    expect(await save('a.xlsx', bytes(1))).toEqual({
      ok: true,
      where: 'Vishwa',
      fileName: 'a.xlsx',
    });
    expect(pickFolder).toHaveBeenCalledTimes(1);
    expect(await getSetting(db, 'backup_folder_uri')).toBe(VISHWA);
  });

  it('asks only once, then fails, when the new folder does not work either', async () => {
    await setSetting(db, 'backup_folder_uri', OTHER);
    new Directory(OTHER).delete();
    new Directory(VISHWA).delete();
    expect(await save('a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'failed' });
    expect(pickFolder).toHaveBeenCalledTimes(1);
    expect(await getSetting(db, 'backup_folder_uri')).toBeNull();
  });

  it('forgets a lost folder when the owner closes the picker', async () => {
    await setSetting(db, 'backup_folder_uri', OTHER);
    new Directory(OTHER).delete();
    pickFolder.mockRejectedValue(cancelledPicker());
    expect(await save('a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'cancelled' });
    expect(await getSetting(db, 'backup_folder_uri')).toBeNull();
  });

  it('leaves no half-written file and does not ask again when writing fails', async () => {
    await setSetting(db, 'backup_folder_uri', VISHWA);
    failWritesInFolder();
    expect(await save('a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'failed' });
    expect(filesIn(VISHWA)).toEqual({});
    expect(pickFolder).not.toHaveBeenCalled();
    expect(await getSetting(db, 'backup_folder_uri')).toBe(VISHWA);
  });

  it('replaces an older file of the same name', async () => {
    await save('a.xlsx', bytes(1, 2, 3));
    expect(await save('a.xlsx', bytes(9))).toEqual({
      ok: true,
      where: 'Vishwa',
      fileName: 'a.xlsx',
    });
    expect(filesIn(VISHWA)).toEqual({ 'a.xlsx': [9] });
    expect(cached()).toEqual(['a.xlsx']);
  });

  it('never replaces a file that it did not make, and says the real name', async () => {
    new File(VISHWA + encodeURIComponent('primary:Download/Vishwa/a.xlsx')).writeSync(bytes(1, 2, 3));
    expect(await save('a.xlsx', bytes(9))).toEqual({
      ok: true,
      where: 'Vishwa',
      fileName: 'a-1200.xlsx',
    });
    expect(filesIn(VISHWA)).toEqual({ 'a.xlsx': [1, 2, 3], 'a-1200.xlsx': [9] });
    expect(cached()).toEqual(['a-1200.xlsx']);
  });

  it('never replaces a file that belongs to somebody else', async () => {
    await save('a.xlsx', bytes(1));
    const saved = await save('a.xlsx', bytes(2), { owner: 'other' });
    expect(saved).toMatchObject({ ok: true, fileName: 'a-1200.xlsx' });
    expect(filesIn(VISHWA)).toEqual({ 'a.xlsx': [1], 'a-1200.xlsx': [2] });
  });

  it('keeps the whole new file when the older one cannot be replaced', async () => {
    await save('a.xlsx', bytes(1));
    jest.spyOn(File.prototype, 'delete').mockImplementationOnce(() => {
      throw new Error('not allowed');
    });
    const saved = await save('a.xlsx', bytes(2));
    expect(saved).toMatchObject({ ok: true, fileName: 'a (1).xlsx' });
    expect(filesIn(VISHWA)).toEqual({ 'a.xlsx': [1], 'a (1).xlsx': [2] });
  });

  describe('in a folder where the links of older files hold only a number', () => {
    // "Downloads" in the menu of Android's folder picker. The phone's own list
    // of names is the only way to see what is there.
    const DOWNLOADS = 'content://com.android.providers.downloads.documents/tree/msd%3A42/';

    beforeEach(() => {
      makeFolder(DOWNLOADS);
      for (const item of new Directory(DOWNLOADS).list()) item.delete();
      pickFolder.mockResolvedValue(new Directory(DOWNLOADS));
    });

    /** Android gives the new file a number too, so its link does not tell its name. */
    function numberedFiles(names: string[]) {
      let id = 100;
      createFile.mockImplementation(function (this: Directory, name: string) {
        let free = name;
        for (let n = 1; names.includes(free); n += 1) free = name.replace('.xlsx', ` (${n}).xlsx`);
        names.push(free);
        id += 1;
        const file = new File(`${this.uri}msf%3A${id}`);
        file.writeSync(new Uint8Array());
        return file;
      });
      jest
        .spyOn(Directory.prototype, 'info')
        .mockImplementation(() => ({ exists: true, files: names }));
      return names;
    }

    it('replaces its own older file', async () => {
      // As on Android 14: a new file gets a link with a path, but the list does not give it.
      const inStorage = (folder: string, name: string) =>
        new File(folder + encodeURIComponent(`raw:/storage/emulated/0/Download/Vishwa/${name}`));
      createFile.mockImplementation(function (this: Directory, name: string) {
        let free = name;
        for (let n = 1; inStorage(this.uri, free).exists; n += 1) {
          free = name.replace('.xlsx', ` (${n}).xlsx`);
        }
        inStorage(this.uri, free).writeSync(new Uint8Array());
        return inStorage(this.uri, free);
      });
      const list = jest
        .spyOn(Directory.prototype, 'list')
        .mockImplementation(() => [new File(`${DOWNLOADS}msf%3A7`)]);
      await save('b.xlsx', bytes(1));
      expect(await save('b.xlsx', bytes(2))).toMatchObject({ fileName: 'b.xlsx' });
      list.mockRestore();
      expect(filesIn(DOWNLOADS)).toEqual({ 'b.xlsx': [2] });
    });

    it('sees that a name is taken although no link says so', async () => {
      const names = numberedFiles(['b.xlsx']);
      expect(await save('b.xlsx', bytes(2))).toMatchObject({
        ok: true,
        fileName: 'b-1200.xlsx',
      });
      expect(names).toContain('b-1200.xlsx');
    });

    it('uses the plain name when it is free', async () => {
      numberedFiles(['other.xlsx']);
      expect(await save('b.xlsx', bytes(2))).toMatchObject({ fileName: 'b.xlsx' });
    });
  });

  it('keeps the older file of the same name when writing fails', async () => {
    await save('a.xlsx', bytes(1, 2, 3));
    failWritesInFolder();
    expect(await save('a.xlsx', bytes(9))).toEqual({ ok: false, reason: 'failed' });
    expect(filesIn(VISHWA)).toEqual({ 'a.xlsx': [1, 2, 3] });
    expect(new File(Paths.cache, 'a.xlsx').bytesSync()).toEqual(bytes(1, 2, 3));
    expect(cached()).toEqual(['a.xlsx']);
  });
});

describe('downloadBackup', () => {
  beforeEach(() => replaceAllData(db, allData));

  it('saves a file that can be restored, and records it', async () => {
    expect(await downloadBackup(db, NOW)).toEqual({ ok: true, fileName: BACKUP });
    const saved = parseBackup(new Uint8Array(filesIn(VISHWA)[BACKUP]), TODAY);
    expect(saved).toMatchObject({ ok: true, data: await getAllData(db) });
    expect(await getSetting(db, 'last_backup_at')).toBe(NOW.toISOString());
    expect(await getSetting(db, 'last_backup_file')).toBe(BACKUP);
    expect(notifyExcelSaved).toHaveBeenCalledWith(BACKUP);
    expect(syncBackupReminder).toHaveBeenCalledWith(db);
  });

  it.each([
    ['cancelled', () => void pickFolder.mockRejectedValue(cancelledPicker())],
    ['failed', failWritesInFolder],
  ])('records nothing when it is %s', async (reason, arrange) => {
    arrange();
    expect(await downloadBackup(db, NOW)).toEqual({ ok: false, reason });
    expect(await getSetting(db, 'last_backup_at')).toBeNull();
    expect(await getSetting(db, 'last_backup_file')).toBeNull();
    expect(notifyExcelSaved).not.toHaveBeenCalled();
    expect(syncBackupReminder).not.toHaveBeenCalled();
  });

  describe('a second time on the same day', () => {
    const LATER = new Date(2026, 11, 17, 15, 30);
    const KEPT = 'Vishwa-backup-2026-12-17-1530.xlsx';
    const inFile = (name: string) => {
      const parsed = parseBackup(new Uint8Array(filesIn(VISHWA)[name]), TODAY);
      if (!parsed.ok) throw new Error('not a backup');
      return parsed.data;
    };

    let before: AllData;

    beforeEach(async () => {
      before = await getAllData(db);
      await downloadBackup(db, NOW);
    });

    it('replaces the file when the new one holds everything of it', async () => {
      const input = { personId: 'p-ravi', type: 'paid', amount: 500, date: TODAY } as const;
      await addEntry(db, { ...input, mode: 'cash', note: '' }, TODAY);
      await updateEntry(db, 'm2', { amount: 30000 }, TODAY);
      expect(await downloadBackup(db, LATER)).toEqual({ ok: true, fileName: BACKUP });
      expect(Object.keys(filesIn(VISHWA))).toEqual([BACKUP]);
      expect(inFile(BACKUP)).toEqual(await getAllData(db));
    });

    it('keeps the fuller file when a person was deleted since', async () => {
      await deletePerson(db, 'p-ravi');
      expect(await downloadBackup(db, LATER)).toEqual({ ok: true, fileName: KEPT });
      expect(inFile(BACKUP)).toEqual(before);
      expect(inFile(KEPT)).toEqual(await getAllData(db));
      expect(await getSetting(db, 'last_backup_file')).toBe(KEPT);
      expect(notifyExcelSaved).toHaveBeenLastCalledWith(KEPT);
    });

    it('keeps the file when an older one was restored since', async () => {
      const older = allData.entries.map((each) =>
        each.id === 'r6' ? { ...each, amount: 1, updatedAt: '2026-12-01T00:00:00.000Z' } : each,
      );
      await replaceAllData(db, { ...allData, entries: older });
      expect(await downloadBackup(db, LATER)).toEqual({ ok: true, fileName: KEPT });
      expect(inFile(BACKUP)).toEqual(before);
    });

    it('keeps the file of an earlier install', async () => {
      const fresh = openTestDb();
      await migrate(fresh);
      await createPerson(fresh, { name: 'Nila' });
      expect(await downloadBackup(fresh, LATER)).toEqual({ ok: true, fileName: KEPT });
      expect(inFile(BACKUP)).toEqual(before);
      expect(inFile(KEPT).people).toHaveLength(1);
    });
  });

  it('fails, without an error, when the file cannot be built', async () => {
    const [first, ...rest] = allData.people;
    // Longer than one Excel cell can hold.
    const people = [{ ...first, note: 'x'.repeat(40000) }, ...rest];
    await replaceAllData(db, { ...allData, people });
    expect(await downloadBackup(db, NOW)).toEqual({ ok: false, reason: 'failed' });
    expect(pickFolder).not.toHaveBeenCalled();
  });
});

describe('downloadStatement', () => {
  beforeEach(() => replaceAllData(db, allData));

  it("saves one person's file and does not count as a backup", async () => {
    const fileName = 'Statement-Ravi-Kumar-2026-12-17.xlsx';
    expect(await downloadStatement(db, 'p-ravi', NOW)).toEqual({ ok: true, fileName });
    expect(Object.keys(filesIn(VISHWA))).toEqual([fileName]);
    expect(notifyExcelSaved).toHaveBeenCalledWith(fileName);
    expect(await getSetting(db, 'last_backup_at')).toBeNull();
    expect(await getSetting(db, 'last_backup_file')).toBeNull();
    expect(syncBackupReminder).not.toHaveBeenCalled();
  });

  it('gives two people with the same name two files, and sends the right one', async () => {
    const people = [person('a', 'Ravi'), person('b', 'ravi ')];
    const entries = [
      entry('a1', 'a', 'given', 111, '2026-12-01'),
      entry('b1', 'b', 'given', 999, '2026-12-01'),
    ];
    await replaceAllData(db, { people, entries });
    const first = await downloadStatement(db, 'a', NOW);
    const second = await downloadStatement(db, 'b', NOW);
    expect(first).toEqual({ ok: true, fileName: 'Statement-Ravi-2026-12-17.xlsx' });
    expect(second).toEqual({ ok: true, fileName: 'Statement-ravi-2-2026-12-17.xlsx' });

    const balance = (file: Uint8Array) => utils.sheet_to_json<unknown[]>(
      read(file).Sheets.Statement, { header: 1 },
    )[4][1];
    const inFolder = filesIn(VISHWA);
    expect(balance(new Uint8Array(inFolder['Statement-Ravi-2026-12-17.xlsx']))).toBe(111);
    expect(balance(new Uint8Array(inFolder['Statement-ravi-2-2026-12-17.xlsx']))).toBe(999);
    await shareLastFile(db, 'Statement-Ravi-2026-12-17.xlsx');
    expect(balance(new File(jest.mocked(shareAsync).mock.lastCall![0]).bytesSync())).toBe(111);
  });

  it('replaces the file of the same person on the same day', async () => {
    await downloadStatement(db, 'p-ravi', NOW);
    await downloadStatement(db, 'p-ravi', NOW);
    expect(Object.keys(filesIn(VISHWA))).toEqual(['Statement-Ravi-Kumar-2026-12-17.xlsx']);
  });

  it('fails for a person who is gone', async () => {
    expect(await downloadStatement(db, 'nobody', NOW)).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('reports a closed folder picker', async () => {
    pickFolder.mockRejectedValue(cancelledPicker());
    expect(await downloadStatement(db, 'p-ravi', NOW)).toEqual({
      ok: false,
      reason: 'cancelled',
    });
  });
});

describe('shareLastFile', () => {
  const shareOptions = { mimeType: XLSX, dialogTitle: 'Send file' };

  beforeEach(() => replaceAllData(db, allData));

  it('does nothing before the first download', async () => {
    expect(await shareLastFile(db)).toBe(false);
    expect(shareAsync).not.toHaveBeenCalled();
  });

  it('shares the last full file, even after a statement was saved', async () => {
    await downloadBackup(db, NOW);
    await downloadStatement(db, 'p-ravi', NOW);
    expect(await shareLastFile(db)).toBe(true);
    expect(jest.mocked(shareAsync).mock.calls).toEqual([
      [new File(Paths.cache, BACKUP).uri, shareOptions],
    ]);
  });

  it('shares a statement when it is named', async () => {
    await downloadBackup(db, NOW);
    await downloadStatement(db, 'p-ravi', NOW);
    const fileName = 'Statement-Ravi-Kumar-2026-12-17.xlsx';
    expect(await shareLastFile(db, fileName)).toBe(true);
    expect(shareAsync).toHaveBeenCalledWith(new File(Paths.cache, fileName).uri, shareOptions);
  });

  it('still shares the last good file after a download that broke off', async () => {
    await downloadBackup(db, NOW);
    const original = File.prototype.write;
    jest.spyOn(File.prototype, 'write').mockImplementation(async function (this: File, content) {
      await original.call(this, (content as Uint8Array).slice(0, 3000));
      throw new Error('No space left on device');
    });
    expect(await downloadBackup(db, NOW)).toEqual({ ok: false, reason: 'failed' });
    expect(await shareLastFile(db)).toBe(true);
    const shared = new File(jest.mocked(shareAsync).mock.lastCall![0]).bytesSync();
    expect(parseBackup(shared, TODAY)).toMatchObject({ ok: true, data: await getAllData(db) });
    expect(cached()).toEqual([BACKUP]);
  });

  it('is false when Android has cleared the copy', async () => {
    await downloadBackup(db, NOW);
    new File(Paths.cache, BACKUP).delete();
    expect(await shareLastFile(db)).toBe(false);
    expect(shareAsync).not.toHaveBeenCalled();
  });

  it('is false when the phone cannot share', async () => {
    await downloadBackup(db, NOW);
    jest.mocked(isAvailableAsync).mockResolvedValue(false);
    expect(await shareLastFile(db)).toBe(false);
    jest.mocked(isAvailableAsync).mockResolvedValue(true);
    jest.mocked(shareAsync).mockRejectedValue(new Error('busy'));
    expect(await shareLastFile(db)).toBe(false);
  });
});

describe('pickExcelFile', () => {
  const pickBackup = () => {
    const file = new File(Paths.cache, 'picked.xlsx');
    file.writeSync(bytes(80, 75, 3, 4));
    jest.mocked(getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [{ name: BACKUP, uri: file.uri, lastModified: 0 }],
    });
  };

  it('gives the bytes of the picked file', async () => {
    pickBackup();
    expect(await pickExcelFile()).toEqual(bytes(80, 75, 3, 4));
  });

  it('gives the name too, for the restore screen', async () => {
    pickBackup();
    expect(await pickExcel()).toEqual({ name: BACKUP, bytes: bytes(80, 75, 3, 4) });
  });

  it('gives null when the owner closes the picker', async () => {
    jest.mocked(getDocumentAsync).mockResolvedValue({ canceled: true, assets: null });
    expect(await pickExcelFile()).toBeNull();
    expect(await pickExcel()).toBeNull();
  });
});
