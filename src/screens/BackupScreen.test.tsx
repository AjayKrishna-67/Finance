import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { getSetting, setSetting } from '@/db/repo';
import { downloadBackup, shareLastFile } from '@/platform/files';
import { syncBackupReminder } from '@/platform/notifications';
import BackupScreen from '@/screens/BackupScreen';
import { answerAlert, lastAlert } from '@/testing/alerts';
import { designData, freezeDesignDate } from '@/testing/designData';
import { doubleTap } from '@/testing/doubleTap';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
jest.mock('@/platform/files', () => ({ downloadBackup: jest.fn(), shareLastFile: jest.fn() }));
jest.mock('@/platform/notifications', () => ({
  syncBackupReminder: jest.fn(async () => undefined),
}));

freezeDesignDate();

const FILE = 'Vishwa-backup-2026-12-17.xlsx';
const FOLDER = 'content://tree/Vishwa';
const downloadedOn = (day: number) => ({
  backup_folder_uri: FOLDER,
  last_backup_at: new Date(2026, 11, day, 9).toISOString(),
  last_backup_file: `Vishwa-backup-2026-12-${day}.xlsx`,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.mocked(shareLastFile).mockResolvedValue(true);
  // Saves what the real one saves.
  jest.mocked(downloadBackup).mockImplementation(async (db, now) => {
    await setSetting(db, 'backup_folder_uri', FOLDER);
    await setSetting(db, 'last_backup_at', now.toISOString());
    await setSetting(db, 'last_backup_file', FILE);
    return { ok: true, fileName: FILE };
  });
});

const render = (settings = {}) => renderWithDb(<BackupScreen />, designData, settings);

describe('the last download', () => {
  it('is missing at first, and then there is nothing to send', async () => {
    await render();
    expect(await screen.findByTestId('backup-last')).toHaveTextContent('Not downloaded yet');
    expect(screen.getByTestId('backup-share')).toHaveTextContent(/Send file$/);
    expect(screen.getByTestId('backup-share')).toBeDisabled();
  });

  it.each([
    [11, 'Last download: 11 Dec 2026 (6 days ago)', 'Send file of 11 Dec'],
    [16, 'Last download: 16 Dec 2026 (1 day ago)', 'Send file of 16 Dec'],
    [17, 'Last download: 17 Dec 2026 (today)', 'Send file of 17 Dec'],
  ])('of %i Dec is shown with its age', async (day, chip, send) => {
    await render(downloadedOn(day));
    expect(await screen.findByText(chip)).toBeOnTheScreen();
    expect(screen.getByText(send)).toBeOnTheScreen();
  });

  it('is sent with the send button', async () => {
    const { db } = await render(downloadedOn(11));
    await fireEvent.press(await screen.findByText('Send file of 11 Dec'));
    await waitFor(() => expect(shareLastFile).toHaveBeenCalledWith(db));
  });

  it('must be made again when the file cannot be sent any more', async () => {
    jest.mocked(shareLastFile).mockResolvedValue(false);
    await render(downloadedOn(11));
    await fireEvent.press(await screen.findByText('Send file of 11 Dec'));
    expect(await screen.findByText('The file could not be sent. Download it again, then send it.')).toBeOnTheScreen();
  });
});

describe('Download Excel', () => {
  it('explains the folder before the first download', async () => {
    await render();
    await screen.findByText('Not downloaded yet');
    await fireEvent.press(screen.getByTestId('backup-download'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(1));
    const { title, message, buttons } = lastAlert();
    expect(`${title} ${message}`).toBe(
      'Choose a folder for your Excel files. You can make a new folder named Vishwa.',
    );
    expect(buttons).toEqual(['Cancel', 'Choose folder']);
    await answerAlert('Cancel');
    await waitFor(() => expect(screen.getByTestId('backup-download')).toBeEnabled());
    expect(downloadBackup).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('backup-download'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(2));
    await answerAlert('Choose folder');
    expect(await screen.findByText(`Excel downloaded: ${FILE}`)).toBeOnTheScreen();
    expect(await screen.findByText('Last download: 17 Dec 2026 (today)')).toBeOnTheScreen();
  });

  it('starts at once when the folder is known, shows that it is busy, and runs once', async () => {
    let finish: () => void = () => undefined;
    jest.mocked(downloadBackup).mockImplementation(async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      return { ok: true, fileName: FILE };
    });
    await render(downloadedOn(11));
    await screen.findByText('Send file of 11 Dec');
    await doubleTap(screen.getByTestId('backup-download'));
    // Making the file blocks the app, so these words must be drawn before it.
    expect(downloadBackup).not.toHaveBeenCalled();
    expect(screen.getByTestId('backup-download')).toHaveTextContent(/Please wait…$/);
    expect(screen.getByTestId('backup-download')).toBeDisabled();
    expect(screen.getByTestId('backup-restore')).toBeDisabled();
    await waitFor(() => expect(downloadBackup).toHaveBeenCalled());
    await act(async () => finish());
    expect(await screen.findByText(`Excel downloaded: ${FILE}`)).toBeOnTheScreen();
    expect(downloadBackup).toHaveBeenCalledTimes(1);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(screen.getByTestId('backup-download')).toBeEnabled();
  });

  it.each([
    ['cancelled', 'You did not choose a folder. The file is not downloaded.'],
    ['failed', 'The file could not be downloaded. Try again.'],
  ] as const)('says so when it is %s', async (reason, message) => {
    jest.mocked(downloadBackup).mockResolvedValue({ ok: false, reason });
    await render(downloadedOn(11));
    await screen.findByText('Send file of 11 Dec');
    await fireEvent.press(screen.getByTestId('backup-download'));
    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.getByText('Last download: 11 Dec 2026 (6 days ago)')).toBeOnTheScreen();
  });
});

it('opens the restore screen', async () => {
  await render();
  await screen.findByText('Not downloaded yet');
  expect(screen.getByTestId('backup-restore')).toHaveTextContent(/Choose Excel file$/);
  await fireEvent.press(screen.getByTestId('backup-restore'));
  expect(router.navigate).toHaveBeenCalledWith('/restore');
});

it('turns the weekly reminder off and on', async () => {
  const { db } = await render();
  expect(
    await screen.findByRole('switch', { name: 'Remind me every week to download Excel' }),
  ).toBeChecked();
  await fireEvent.press(screen.getByRole('switch'));
  await waitFor(() => expect(syncBackupReminder).toHaveBeenCalledTimes(1));
  expect(await getSetting(db, 'backup_reminder_on')).toBe('0');
  expect(screen.getByRole('switch')).not.toBeChecked();
  await fireEvent.press(screen.getByRole('switch'));
  await waitFor(() => expect(syncBackupReminder).toHaveBeenCalledTimes(2));
  expect(await getSetting(db, 'backup_reminder_on')).toBe('1');
});
