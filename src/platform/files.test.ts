import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';

import { migrate } from '@/db/migrate';
import { getAllData, getSetting, replaceAllData, setSetting } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import { parseBackup } from '@/excel/parse';
import { allData, TODAY } from '@/excel/testData';
import {
  downloadBackup,
  downloadStatement,
  pickExcel,
  pickExcelFile,
  saveToPhone,
  shareLastFile,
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
    expect(await saveToPhone(db, 'a.xlsx', bytes(1, 2))).toEqual({ ok: true, where: 'Vishwa' });
    expect(await saveToPhone(db, 'b.xlsx', bytes(3))).toEqual({ ok: true, where: 'Vishwa' });
    expect(pickFolder).toHaveBeenCalledTimes(1);
    expect(await getSetting(db, 'backup_folder_uri')).toBe(VISHWA);
    expect(createFile).toHaveBeenCalledWith('a.xlsx', XLSX);
    expect(filesIn(VISHWA)).toEqual({ 'a.xlsx': [1, 2], 'b.xlsx': [3] });
  });

  it('gives plain words when the folder has no name to show', async () => {
    const opaque = 'content://com.android.providers.downloads.documents/tree/msd%3A42/';
    makeFolder(opaque);
    pickFolder.mockResolvedValue(new Directory(opaque));
    expect(await saveToPhone(db, 'a.xlsx', bytes(1))).toEqual({
      ok: true,
      where: 'your backup folder',
    });
  });

  it('does nothing when the owner closes the folder picker', async () => {
    pickFolder.mockRejectedValue(cancelledPicker());
    expect(await saveToPhone(db, 'a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'cancelled' });
    expect(await getSetting(db, 'backup_folder_uri')).toBeNull();
  });

  it('fails when the folder picker cannot open', async () => {
    pickFolder.mockRejectedValue(new Error('no activity'));
    expect(await saveToPhone(db, 'a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'failed' });
  });

  it('asks again when access to the folder is lost', async () => {
    await setSetting(db, 'backup_folder_uri', OTHER);
    new Directory(OTHER).delete();
    expect(await saveToPhone(db, 'a.xlsx', bytes(1))).toEqual({ ok: true, where: 'Vishwa' });
    expect(pickFolder).toHaveBeenCalledTimes(1);
    expect(await getSetting(db, 'backup_folder_uri')).toBe(VISHWA);
  });

  it('asks only once, then fails, when the new folder does not work either', async () => {
    await setSetting(db, 'backup_folder_uri', OTHER);
    new Directory(OTHER).delete();
    new Directory(VISHWA).delete();
    expect(await saveToPhone(db, 'a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'failed' });
    expect(pickFolder).toHaveBeenCalledTimes(1);
    expect(await getSetting(db, 'backup_folder_uri')).toBeNull();
  });

  it('forgets a lost folder when the owner closes the picker', async () => {
    await setSetting(db, 'backup_folder_uri', OTHER);
    new Directory(OTHER).delete();
    pickFolder.mockRejectedValue(cancelledPicker());
    expect(await saveToPhone(db, 'a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'cancelled' });
    expect(await getSetting(db, 'backup_folder_uri')).toBeNull();
  });

  it('leaves no half-written file and does not ask again when writing fails', async () => {
    await setSetting(db, 'backup_folder_uri', VISHWA);
    failWritesInFolder();
    expect(await saveToPhone(db, 'a.xlsx', bytes(1))).toEqual({ ok: false, reason: 'failed' });
    expect(filesIn(VISHWA)).toEqual({});
    expect(pickFolder).not.toHaveBeenCalled();
    expect(await getSetting(db, 'backup_folder_uri')).toBe(VISHWA);
  });

  it('replaces an older file of the same name', async () => {
    await saveToPhone(db, 'a.xlsx', bytes(1, 2, 3));
    expect(await saveToPhone(db, 'a.xlsx', bytes(9))).toEqual({ ok: true, where: 'Vishwa' });
    expect(filesIn(VISHWA)).toEqual({ 'a.xlsx': [9] });
  });

  it('keeps the older file of the same name when writing fails', async () => {
    await saveToPhone(db, 'a.xlsx', bytes(1, 2, 3));
    failWritesInFolder();
    expect(await saveToPhone(db, 'a.xlsx', bytes(9))).toEqual({ ok: false, reason: 'failed' });
    expect(filesIn(VISHWA)).toEqual({ 'a.xlsx': [1, 2, 3] });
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
