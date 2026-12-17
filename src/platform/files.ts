import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';

import { getAllData, getPersonSummary, getSetting, listEntries, setSetting } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import { backupFileName, buildBackup } from '@/excel/backup';
import { buildStatement, statementFileName } from '@/excel/statement';

import { notifyExcelSaved, syncBackupReminder } from './notifications';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

type Failure = { ok: false; reason: 'cancelled' | 'failed' };

const FAILED: Failure = { ok: false, reason: 'failed' };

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

/**
 * Android never replaces a file in a picked folder: it names the new one
 * "name (1).xlsx". Left like that, the file with the plain name would be the
 * older one, and the wrong one to restore. So the older file is replaced, but
 * only while `written` is there as a whole copy of the new one.
 */
async function replaceOlder(
  folder: Directory,
  name: string,
  written: File,
  bytes: Uint8Array,
): Promise<void> {
  if (lastPart(written.uri) === name) return;
  const older = folder.list().find((item) => lastPart(item.uri) === name);
  if (!older) return;
  older.delete();
  await writeWhole(folder.createFile(name, XLSX_MIME), bytes);
  removeQuietly(written);
}

async function writeToFolder(
  uri: string,
  name: string,
  bytes: Uint8Array,
): Promise<'saved' | 'no access' | 'failed'> {
  let folder: Directory;
  let file: File;
  try {
    folder = new Directory(uri);
    file = folder.createFile(name, XLSX_MIME);
  } catch {
    // The folder was deleted or moved, or the app's access to it was taken away.
    return 'no access';
  }
  try {
    await writeWhole(file, bytes);
  } catch {
    return 'failed';
  }
  try {
    await replaceOlder(folder, name, file, bytes);
  } catch {
    // The new file is whole and in the folder, only its name ends in "(1)".
  }
  return 'saved';
}

/**
 * Writes the file into the folder the owner picked, and asks for a folder the
 * first time or when the picked one no longer works. `where` is the folder's name.
 */
export async function saveToPhone(
  db: SqlDb,
  fileName: string,
  bytes: Uint8Array,
): Promise<{ ok: true; where: string } | Failure> {
  try {
    // The app's own copy, for sharing.
    await new File(Paths.cache, fileName).write(bytes);

    const known = await getSetting(db, 'backup_folder_uri');
    if (known !== null) {
      const result = await writeToFolder(known, fileName, bytes);
      if (result === 'saved') return { ok: true, where: folderName(known) };
      if (result === 'failed') return FAILED;
      await setSetting(db, 'backup_folder_uri', null);
    }

    const picked = (await Directory.pickDirectoryAsync()).uri;
    const result = await writeToFolder(picked, fileName, bytes);
    if (result === 'no access') return FAILED;
    await setSetting(db, 'backup_folder_uri', picked);
    return result === 'saved' ? { ok: true, where: folderName(picked) } : FAILED;
  } catch (error) {
    return wasCancelled(error) ? { ok: false, reason: 'cancelled' } : FAILED;
  }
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

/** Saves the full Excel file. Only a finished save counts as a backup. */
export async function downloadBackup(
  db: SqlDb,
  now: Date,
): Promise<{ ok: true; fileName: string } | Failure> {
  try {
    const fileName = backupFileName(now);
    const saved = await saveToPhone(db, fileName, buildBackup(await getAllData(db), now));
    if (!saved.ok) return saved;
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
    const person = await getPersonSummary(db, personId);
    if (!person) return FAILED;
    const fileName = statementFileName(person.name, now);
    const bytes = buildStatement(person, await listEntries(db, personId), now);
    const saved = await saveToPhone(db, fileName, bytes);
    if (!saved.ok) return saved;
    await notifyExcelSaved(fileName);
    return { ok: true, fileName };
  } catch {
    return FAILED;
  }
}
