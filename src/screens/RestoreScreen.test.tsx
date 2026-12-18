import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ToastAndroid } from 'react-native';

import { getAllData } from '@/db/repo';
import { buildBackup } from '@/excel/backup';
import { entry, person } from '@/excel/testData';
import { pickExcel } from '@/platform/files';
import { syncAllReminders } from '@/platform/notifications';
import RestoreScreen from '@/screens/RestoreScreen';
import { designBackup, designData, freezeDesignDate } from '@/testing/designData';
import { doubleTap } from '@/testing/doubleTap';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
jest.mock('@/platform/files', () => ({ pickExcel: jest.fn() }));
jest.mock('@/platform/notifications', () => ({
  syncAllReminders: jest.fn(async () => undefined),
}));

freezeDesignDate();

const NAME = 'Vishwa-backup-2026-12-11.xlsx';
const GOOD = 'File is good. The app can read it.';
const BAD = 'This file cannot be used.';
const DONE = { first_run_done: '1' };

const oldData = {
  people: ['Anu', 'Bala', 'Chitra'].map((name, i) => person(`old-${i}`, name)),
  entries: [1, 2, 3, 4, 5].map((i) => entry(`old-e${i}`, 'old-0', 'given', 100 * i, '2026-12-01')),
};

const mockPick = jest.mocked(pickExcel);
const fileOf = (data = designBackup) => ({
  name: NAME,
  bytes: buildBackup(data, new Date(2026, 11, 11, 20)),
});
const photo = { name: 'photo.xlsx', bytes: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]) };

beforeEach(() => {
  jest.clearAllMocks();
  mockPick.mockReset();
  jest.spyOn(ToastAndroid, 'show').mockImplementation(() => undefined);
});

describe('a good file', () => {
  it('shows what is inside before anything is changed', async () => {
    mockPick.mockResolvedValue(fileOf());
    const { db } = await renderWithDb(<RestoreScreen />);
    expect(await screen.findByText(GOOD)).toBeOnTheScreen();
    expect(screen.getByText(NAME)).toBeOnTheScreen();
    expect(screen.getByText('Saved on 11 Dec 2026')).toBeOnTheScreen();
    expect(screen.getByTestId('restore-people')).toHaveTextContent('5');
    expect(screen.getByTestId('restore-entries')).toHaveTextContent('22');
    expect(screen.getByTestId('restore-balance')).toHaveTextContent('₹1,89,500');
    expect(
      screen.getByText(
        'This file has your data up to 11 Dec 2026. Entries you added after that date are not in it. You must add them again.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('restore-warning')).toBeNull();
    expect((await getAllData(db)).people).toEqual([]);
  });

  it('is restored once for two taps, then the first run goes on', async () => {
    mockPick.mockResolvedValue(fileOf(designData));
    const { db } = await renderWithDb(<RestoreScreen />);
    expect(await screen.findByTestId('restore-balance')).toHaveTextContent('₹1,84,500');
    const transaction = jest.spyOn(db, 'transaction');
    await doubleTap(screen.getByTestId('restore-confirm'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/onboarding/reminders'));
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledTimes(1);
    const saved = await getAllData(db);
    expect(saved.people).toHaveLength(5);
    expect(saved.entries).toHaveLength(23);
    expect(syncAllReminders).toHaveBeenCalledWith(db);
  });

  it('warns before it replaces what is on the phone, then goes Home', async () => {
    mockPick.mockResolvedValue(fileOf());
    const { db } = await renderWithDb(<RestoreScreen />, oldData, DONE);
    expect(
      await screen.findByText('This replaces what is on the phone now: 3 people, 5 entries.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Start new')).toBeNull();
    await fireEvent.press(screen.getByTestId('restore-confirm'));
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)'));
    expect(ToastAndroid.show).toHaveBeenCalledWith('Data restored.', ToastAndroid.LONG);
    const saved = await getAllData(db);
    expect(saved.people.map((p) => p.name)).not.toContain('Anu');
    expect(saved.entries).toHaveLength(22);
  });

  it('counts one person and one entry in the right words', async () => {
    mockPick.mockResolvedValue(fileOf());
    const one = { people: oldData.people.slice(0, 1), entries: oldData.entries.slice(0, 1) };
    await renderWithDb(<RestoreScreen />, one, DONE);
    expect(
      await screen.findByText('This replaces what is on the phone now: 1 person, 1 entry.'),
    ).toBeOnTheScreen();
  });

  it('leaves all old data when the restore stops half way', async () => {
    mockPick.mockResolvedValue(fileOf());
    const { db } = await renderWithDb(<RestoreScreen />, oldData, DONE);
    const before = await getAllData(db);
    await db.run(
      `CREATE TRIGGER storage_full BEFORE INSERT ON entries WHEN NEW.id = 'l4'
        BEGIN SELECT RAISE(ABORT, 'disk full'); END`,
    );
    await fireEvent.press(await screen.findByTestId('restore-confirm'));
    expect(
      await screen.findByText('The data could not be restored. Nothing on the phone was changed.'),
    ).toBeOnTheScreen();
    expect(await getAllData(db)).toEqual(before);
    expect(syncAllReminders).not.toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('restore-confirm')).toBeEnabled();
  });
});

describe('a file that cannot be used', () => {
  it('is refused and changes nothing', async () => {
    mockPick.mockResolvedValue(photo);
    const { db } = await renderWithDb(<RestoreScreen />, oldData, DONE);
    const before = await getAllData(db);
    expect(await screen.findByText(BAD)).toBeOnTheScreen();
    expect(screen.getByTestId('restore-problem')).toHaveTextContent(
      'This file is not a Vishwa backup.',
    );
    expect(screen.queryByTestId('restore-confirm')).toBeNull();
    expect(await getAllData(db)).toEqual(before);
  });

  it('is explained with the sheet and the row', async () => {
    mockPick.mockResolvedValue(
      fileOf({
        people: [person('p', 'Ravi')],
        entries: [
          entry('e1', 'p', 'given', 100, '2026-12-01'),
          entry('e2', 'p', 'paid', 200, '2026-12-02'),
        ],
      }),
    );
    await renderWithDb(<RestoreScreen />);
    expect(await screen.findByTestId('restore-problem')).toHaveTextContent(
      'Sheet Entries, row 3: Balance goes below zero here.',
    );
  });

  it('can be followed by a good file', async () => {
    mockPick.mockResolvedValueOnce(photo).mockResolvedValueOnce(fileOf());
    await renderWithDb(<RestoreScreen />);
    await screen.findByText(BAD);
    await fireEvent.press(screen.getByTestId('restore-choose'));
    expect(await screen.findByText(GOOD)).toBeOnTheScreen();
    expect(screen.queryByText(BAD)).toBeNull();
  });

  it('may also be one that the phone cannot open', async () => {
    mockPick.mockRejectedValue(new Error('offline'));
    await renderWithDb(<RestoreScreen />);
    expect(await screen.findByTestId('restore-problem')).toHaveTextContent(
      'The phone could not open this file. Save it on the phone first, then try again.',
    );
  });
});

describe('choosing', () => {
  it('opens the phone picker at once, and once', async () => {
    mockPick.mockReturnValue(new Promise(() => undefined));
    await renderWithDb(<RestoreScreen />);
    await waitFor(() => expect(pickExcel).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('restore-confirm')).toBeNull();
  });

  it('goes back when no file is chosen', async () => {
    mockPick.mockResolvedValue(null);
    await renderWithDb(<RestoreScreen />);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  });

  it('keeps the file on screen when choosing another is cancelled', async () => {
    mockPick.mockResolvedValueOnce(fileOf()).mockResolvedValueOnce(null);
    await renderWithDb(<RestoreScreen />);
    await screen.findByText(GOOD);
    await fireEvent.press(screen.getByTestId('restore-choose'));
    await waitFor(() => expect(pickExcel).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId('restore-choose')).toBeEnabled());
    expect(screen.getByText(GOOD)).toBeOnTheScreen();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('can be left for a new start on the first run', async () => {
    mockPick.mockResolvedValue(fileOf());
    const { db } = await renderWithDb(<RestoreScreen />);
    await fireEvent.press(await screen.findByText('Start new'));
    expect(router.dismissAll).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith('/onboarding/reminders');
    expect((await getAllData(db)).people).toEqual([]);
  });

  it('can be cancelled later', async () => {
    mockPick.mockResolvedValue(fileOf());
    await renderWithDb(<RestoreScreen />, oldData, DONE);
    await fireEvent.press(await screen.findByText('Cancel'));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
