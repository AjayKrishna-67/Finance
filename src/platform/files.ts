import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';

import { getAllData, getSetting, listEntries, listPeople, setSetting } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import { todayLocal } from '@/domain/dates';
import type { AllData } from '@/domain/types';
import { backupFileName, buildBackup } from '@/excel/backup';
import { parseBackup } from '@/excel/parse';
import { buildStatement, statementFileName } from '@/excel/statement';

import { notifyExcelSaved, syncBackupReminder } from './notifications';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

type Failure = { ok: false; reason: 'cancelled' | 'failed' };

const FAILED: Failure = { ok: false, reason: 'failed' };

export interface ToSave {
  name: string;
  bytes: Uint8Array;
  savedAt: Date;
  /** Whose data it is. A file is only ever replaced by a newer one of the same owner. */
  owner: string;
  /** False when an older file holds something that would be lost with it. */
  mayReplace?: (older: Uint8Array) => boolean;
}

/** A file that this app wrote into a picked folder. */
interface SavedFile {
  folder: string;
  name: string;
  uri: string;
  owner: string;
}

const BACKUP_OWNER = 'backup';

/** Only files of the same day are ever looked up, so a few are enough. */
const MAX_SAVED_FILES = 50;

// Android describes a picked folder and the files in it with content:// links.
// On phone storage the link holds the path, for example
// ".../tree/primary%3ADownload%2FVishwa". Other places may hold only a number.

/** The last part of the path in a content:// link: a folder or file name, or an id. */
function lastPart(uri: string): string {
  const path = decodeURIComponent(uri).replace(/\/+$/, '');
  return path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf(':')) + 1);
}

function folderName(uri: string): string {
  const name = lastPart(uri);
  return name === '' || /^\d+$/.test(name) ? 'your backup folder' : name;
}

function wasCancelled(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === 'ERR_PICKER_CANCELLED';
}

function removeQuietly(file: File): void {
  try {
    file.delete();
  } catch {
    // Nothing more can be done about a file that will not go away.
  }
}

/** Writes all the bytes, or leaves no file behind: half an Excel file cannot be restored. */
async function writeWhole(file: File, bytes: Uint8Array): Promise<void> {
  try {
    await file.write(bytes);
  } catch (error) {
    removeQuietly(file);
    throw error;
  }
}

/** The name in a file's link, or null when the link holds only an id. */
function nameIn(uri: string): string | null {
  const name = lastPart(uri);
  return name.endsWith('.xlsx') ? name : null;
}

/** "a.xlsx" becomes "a-1530.xlsx". */
function withTime(name: string, time: Date): string {
  const clock = [time.getHours(), time.getMinutes()].map((part) => String(part).padStart(2, '0'));
  return name.replace(/\.xlsx$/, `-${clock.join('')}.xlsx`);
}

/** True when Android had to give a new file another name than `name`. */
function wasRenamed(folder: Directory, written: File, name: string): boolean {
  const given = nameIn(written.uri);
  if (given !== null) return given !== name;
  return folder.info().files?.includes(name.replace(/\.xlsx$/, ' (1).xlsx')) ?? false;
}

/**
 * Android never replaces a file in a picked folder: it names the new one
 * "name (1).xlsx". Left like that, the file with the plain name would be the
 * older one, and the wrong one to restore. So the older file is replaced, but
 * only while `written` is there as a whole copy of the new one, and only when
 * this app wrote it and nothing is lost with it. Otherwise both stay, and the
 * new one gets the time in its name. Gives the name and link of the new file.
 */
async function settleName(
  folder: Directory,
  { name, bytes, savedAt, mayReplace }: ToSave,
  written: File,
  older: File | null,
): Promise<{ name: string; uri: string }> {
  try {
    const own = older?.exists ? older : null;
    if (!own && !wasRenamed(folder, written, name)) return { name, uri: written.uri };
    let wanted = withTime(name, savedAt);
    if (own && (!mayReplace || mayReplace(await own.bytes()))) {
      own.delete();
      wanted = name;
    }
    const final = folder.createFile(wanted, XLSX_MIME);
    await writeWhole(final, bytes);
    removeQuietly(written);
    return { name: nameIn(final.uri) ?? wanted, uri: final.uri };
  } catch {
    // The first copy is whole and stays, with the name that Android gave it.
    return { name: nameIn(written.uri) ?? name, uri: written.uri };
  }
}

async function writeToFolder(
  db: SqlDb,
  uri: string,
  file: ToSave,
): Promise<{ name: string } | 'no access' | 'failed'> {
  let folder: Directory;
  let written: File;
  try {
    folder = new Directory(uri);
    written = folder.createFile(file.name, XLSX_MIME);
  } catch {
    // The folder was deleted or moved, or the app's access to it was taken away.
    return 'no access';
  }
  try {
    await writeWhole(written, file.bytes);
  } catch {
    return 'failed';
  }
  const saved: SavedFile[] = JSON.parse((await getSetting(db, 'saved_files')) ?? '[]');
  const older = saved.find(
    (each) => each.folder === uri && each.name === file.name && each.owner === file.owner,
  );
  const settled = await settleName(folder, file, written, older ? new File(older.uri) : null);
  const others = saved.filter((each) => each.folder !== uri || each.name !== settled.name);
  const all = [...others, { folder: uri, owner: file.owner, ...settled }];
  await setSetting(db, 'saved_files', JSON.stringify(all.slice(-MAX_SAVED_FILES)));
  return settled;
}

type Saved = { ok: true; where: string; fileName: string };

async function saveInFolder(db: SqlDb, file: ToSave): Promise<Saved | Failure> {
  try {
    const known = await getSetting(db, 'backup_folder_uri');
    if (known !== null) {
      const result = await writeToFolder(db, known, file);
      if (result === 'failed') return FAILED;
      if (result !== 'no access') {
        return { ok: true, where: folderName(known), fileName: result.name };
      }
      await setSetting(db, 'backup_folder_uri', null);
    }

    const picked = (await Directory.pickDirectoryAsync()).uri;
    const result = await writeToFolder(db, picked, file);
    if (result === 'no access') return FAILED;
    await setSetting(db, 'backup_folder_uri', picked);
    if (result === 'failed') return FAILED;
    return { ok: true, where: folderName(picked), fileName: result.name };
  } catch (error) {
    return wasCancelled(error) ? { ok: false, reason: 'cancelled' } : FAILED;
  }
}

/**
 * Writes the file into the folder the owner picked, and asks for a folder the
 * first time or when the picked one no longer works. `where` is the folder's
 * name. `fileName` is the name that the file got: it has the time in it when
 * an older file had to stay.
 */
export async function saveToPhone(db: SqlDb, file: ToSave): Promise<Saved | Failure> {
  // The app's own copy, for sharing. It takes the place of an older one only at
  // the end, so that a download that breaks off leaves the older one whole.
  const copy = new File(Paths.cache, `new-${file.name}`);
  try {
    await copy.write(file.bytes);
  } catch {
    removeQuietly(copy);
    return FAILED;
  }
  const saved = await saveInFolder(db, file);
  if (!saved.ok) {
    removeQuietly(copy);
    return saved;
  }
  const shared = new File(Paths.cache, saved.fileName);
  try {
    await copy.move(shared, { overwrite: true });
  } catch {
    // The file is in the folder. Only an old copy must not be sent in its place.
    removeQuietly(shared);
  }
  return saved;
}

/**
 * Opens the share sheet for the last full Excel file, or for `fileName` when
 * given (a statement just saved). False when there is nothing to share, which
 * also happens when Android has cleared the app's cache. True says only that
 * the sheet was shown, not that anything was sent.
 */
export async function shareLastFile(db: SqlDb, fileName?: string): Promise<boolean> {
  try {
    const name = fileName ?? (await getSetting(db, 'last_backup_file'));
    if (name === null) return false;
    const file = new File(Paths.cache, name);
    if (!file.exists || !(await isAvailableAsync())) return false;
    await shareAsync(file.uri, { mimeType: XLSX_MIME, dialogTitle: 'Send file' });
    return true;
  } catch {
    return false;
  }
}

/** Lets the owner pick a file. Null when cancelled. Throws when the file cannot be read. */
export async function pickExcel(): Promise<{ name: string; bytes: Uint8Array } | null> {
  // All types, because some apps save an .xlsx file with a wrong type and the
  // picker would not let it be chosen. Reading the file tells what it really is.
  const result = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  const [asset] = result.assets;
  return { name: asset.name, bytes: await new File(asset.uri).bytes() };
}

/** `pickExcel` without the name. */
export async function pickExcelFile(): Promise<Uint8Array | null> {
  return (await pickExcel())?.bytes ?? null;
}

interface Dated {
  id: string;
  updatedAt: string;
}

/**
 * True when everything in an older backup is also in `data`, unchanged or
 * changed later. It is not after somebody was deleted or an older file restored.
 */
function holdsAllOf(data: AllData, older: Uint8Array, today: string): boolean {
  const parsed = parseBackup(older, today);
  if (!parsed.ok) return false;
  const holds = (now: Dated[], before: Dated[]) => {
    const changed = new Map(now.map((each) => [each.id, each.updatedAt]));
    return before.every((each) => (changed.get(each.id) ?? '') >= each.updatedAt);
  };
  return holds(data.people, parsed.data.people) && holds(data.entries, parsed.data.entries);
}

/** Saves the full Excel file. Only a finished save counts as a backup. */
export async function downloadBackup(
  db: SqlDb,
  now: Date,
): Promise<{ ok: true; fileName: string } | Failure> {
  try {
    const data = await getAllData(db);
    const saved = await saveToPhone(db, {
      name: backupFileName(now),
      bytes: buildBackup(data, now),
      savedAt: now,
      owner: BACKUP_OWNER,
      mayReplace: (older) => holdsAllOf(data, older, todayLocal(now)),
    });
    if (!saved.ok) return saved;
    const { fileName } = saved;
    await setSetting(db, 'last_backup_at', now.toISOString());
    await setSetting(db, 'last_backup_file', fileName);
    await notifyExcelSaved(fileName);
    await syncBackupReminder(db);
    return { ok: true, fileName };
  } catch {
    return FAILED;
  }
}

/** Saves one person's statement. It is not a backup, so the last download stays as it is. */
export async function downloadStatement(
  db: SqlDb,
  personId: string,
  now: Date,
): Promise<{ ok: true; fileName: string } | Failure> {
  try {
    const people = await listPeople(db);
    const index = people.findIndex((each) => each.id === personId);
    if (index < 0) return FAILED;
    const person = people[index];
    const addedBefore = people.slice(0, index).map((each) => each.name);
    const saved = await saveToPhone(db, {
      name: statementFileName(person.name, now, addedBefore),
      bytes: buildStatement(person, await listEntries(db, personId), now),
      savedAt: now,
      owner: personId,
    });
    if (!saved.ok) return saved;
    await notifyExcelSaved(saved.fileName);
    return { ok: true, fileName: saved.fileName };
  } catch {
    return FAILED;
  }
}
