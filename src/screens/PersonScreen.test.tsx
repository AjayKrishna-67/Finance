import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, Dimensions, StyleSheet } from 'react-native';

import { getPersonSummary, listEntries, listPeople } from '@/db/repo';
import { entry, person } from '@/excel/testData';
import { downloadStatement, shareLastFile } from '@/platform/files';
import { syncPersonReminder } from '@/platform/notifications';
import PersonScreen from '@/screens/PersonScreen';
import { answerAlert, lastAlert } from '@/testing/alerts';
import { RAVI_ID, designData, freezeDesignDate } from '@/testing/designData';
import { doubleTap } from '@/testing/doubleTap';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
jest.mock('@/platform/notifications', () => ({ syncPersonReminder: jest.fn(async () => {}) }));
jest.mock('@/platform/files', () => ({ downloadStatement: jest.fn(), shareLastFile: jest.fn() }));
jest.mock('@react-native-community/datetimepicker', () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
freezeDesignDate();

const FOLDER = { backup_folder_uri: 'content://tree/primary%3AVishwa' };
const FILE = 'Statement-Ravi-Kumar-2026-12-17.xlsx';

async function openPerson(id = RAVI_ID, data = designData, settings = {}) {
  const result = await renderWithDb(<PersonScreen id={id} />, data, settings);
  await screen.findByTestId('person-balance');
  return result;
}

async function openMenuItem(testID: string) {
  await fireEvent.press(screen.getByTestId('person-menu'));
  await fireEvent.press(screen.getByTestId(testID));
}

describe('PersonScreen', () => {
  it('shows the person and the totals', async () => {
    await openPerson();
    expect(screen.getByText('Ravi Kumar')).toBeOnTheScreen();
    expect(screen.getByText('98765 43210')).toBeOnTheScreen();
    expect(screen.getByText('Balance to collect')).toBeOnTheScreen();
    expect(screen.getByTestId('person-balance')).toHaveTextContent('₹30,000');
    expect(screen.getByTestId('person-paid')).toHaveTextContent('₹20,000');
    expect(screen.getByTestId('person-given')).toHaveTextContent('₹50,000');
    expect(screen.getByTestId('person-due')).toHaveTextContent(/Next due 20 Dec 2026/);
    expect(screen.getByText('Change date')).toBeOnTheScreen();
    expect(screen.getByText('This person’s Excel')).toBeOnTheScreen();
  });

  it('lists the entries, newest first', async () => {
    await openPerson();
    expect(screen.getAllByTestId(/^entry-row-\d+$/)).toHaveLength(6);
    expect(screen.getAllByTestId('entry-balance').map((each) => each.children.join(''))).toEqual([
      '30,000',
      '35,000',
      '40,000',
      '45,000',
      '25,000',
      '30,000',
    ]);
    const upi = within(screen.getByTestId('entry-row-1'));
    for (const text of ['10 Dec 2026', 'UPI', '5,000', '35,000']) {
      expect(upi.getByText(text)).toBeOnTheScreen();
    }
  });

  it('opens an entry, and the forms for a new one', async () => {
    await openPerson();
    await fireEvent.press(screen.getByTestId('entry-row-0'));
    expect(router.navigate).toHaveBeenLastCalledWith({
      pathname: '/entry/[id]',
      params: { id: 'r6' },
    });
    await fireEvent.press(screen.getByTestId('person-give'));
    expect(router.navigate).toHaveBeenLastCalledWith({
      pathname: '/entry/new',
      params: { personId: RAVI_ID, type: 'given' },
    });
    await fireEvent.press(screen.getByTestId('person-pay'));
    expect(router.navigate).toHaveBeenLastCalledWith({
      pathname: '/entry/new',
      params: { personId: RAVI_ID, type: 'paid' },
    });
    await fireEvent.press(screen.getByLabelText('Back to people'));
    expect(router.back).toHaveBeenCalled();
  });

  it('goes home when it was opened by a reminder', async () => {
    await openPerson();
    jest.mocked(router.canGoBack).mockReturnValueOnce(false);
    await fireEvent.press(screen.getByLabelText('Back to people'));
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/(tabs)');
  });

  it('says what to do when there are no entries', async () => {
    await openPerson('n', { people: [person('n', 'Nila')], entries: [] });
    expect(screen.getByText('No entries yet. Tap Give money to start.')).toBeOnTheScreen();
    expect(screen.getByText('No due date')).toBeOnTheScreen();
    expect(screen.getByTestId('person-balance')).toHaveTextContent('₹0');
  });

  it('says so when the person is gone', async () => {
    await renderWithDb(<PersonScreen id="nobody" />, designData);
    expect(await screen.findByText('This person is not in the app any more.')).toBeOnTheScreen();
  });
});

describe('the ledger on a 360 px wide phone', () => {
  // The widest digit and the comma of the amount font, as parts of its size.
  const DIGIT = 0.52;
  const COMMA = 0.21;
  const widthOf = (text: string, size: number) =>
    [...text].reduce((sum, char) => sum + (char === ',' ? COMMA : DIGIT), 0) * size;

  // 360 less the side margins of 20 and the 1 px edges of the table.
  const TABLE = 360 - 2 * 20 - 2;

  let dimensions: jest.SpyInstance;
  afterEach(() => dimensions.mockRestore());

  it.each([
    ['lakhs', 184500, 1, 16],
    ['lakhs, with large phone text', 184500, 1.3, 12],
    ['crores', 999999999, 1, 10],
  ])('fits %s', async (_name, amount, fontScale, smallest) => {
    dimensions = jest
      .spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale });
    await openPerson('n', {
      people: [person('n', 'Nila')],
      entries: [
        entry('n1', 'n', 'given', amount, '2026-12-01'),
        entry('n2', 'n', 'paid', amount, '2026-12-02'),
        entry('n3', 'n', 'given', amount, '2026-12-03'),
      ],
    });
    const cells = ['entry-given', 'entry-paid', 'entry-balance'].flatMap((id) =>
      screen.getAllByTestId(id),
    );
    expect(cells).toHaveLength(6);
    for (const cell of cells) {
      const { fontSize } = StyleSheet.flatten(cell.props.style);
      const box = StyleSheet.flatten(cell.parent!.props.style);
      const room = (TABLE * parseFloat(box.width)) / 100 - box.paddingLeft - box.paddingRight;
      expect(fontSize).toBeGreaterThanOrEqual(smallest);
      expect(widthOf(cell.children.join(''), fontSize * fontScale)).toBeLessThanOrEqual(room);
    }
  });
});

describe('the headings of the ledger', () => {
  // Widths of the headings in Anek Latin semibold, as parts of the font size.
  const HEADINGS: Record<string, number> = { Date: 2.046, Given: 2.444, Paid: 1.893, Balance: 3.389 };
  const TABLE = 360 - 2 * 20 - 2;

  it.each([1, 1.3, 1.5, 2])('stay on one line on a 360 px phone with text %s times as large', async (fontScale) => {
    const dimensions = jest
      .spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale });
    await openPerson();
    for (const [word, width] of Object.entries(HEADINGS)) {
      const heading = screen.getByText(word);
      const { fontSize } = StyleSheet.flatten(heading.props.style);
      const box = StyleSheet.flatten(heading.parent!.props.style);
      const padding = (box.paddingLeft ?? 0) + (box.paddingRight ?? 0);
      const room = (TABLE * parseFloat(box.width)) / 100 - padding;
      expect(width * fontSize * fontScale).toBeLessThanOrEqual(room);
      expect(fontSize).toBeGreaterThanOrEqual(fontScale === 1 ? 13 : 9);
    }
    dimensions.mockRestore();
  });
});

describe('the due date', () => {
  const picker = () => jest.mocked(DateTimePickerAndroid.open).mock.lastCall![0];

  it('is changed and cleared with the date picker', async () => {
    const { db } = await openPerson();
    await fireEvent.press(screen.getByTestId('person-due'));
    expect(picker().value).toEqual(new Date(2026, 11, 20, 12));
    await act(async () =>
      picker().onValueChange!(
        { nativeEvent: { timestamp: 0, utcOffset: 0 } },
        new Date(2027, 0, 5, 12),
      ),
    );
    expect(await screen.findByText('5 Jan 2027')).toBeOnTheScreen();
    expect(syncPersonReminder).toHaveBeenCalledWith(db, RAVI_ID);

    await fireEvent.press(screen.getByTestId('person-due'));
    expect(picker().neutralButton).toEqual({ label: 'Clear date' });
    await act(async () => picker().onNeutralButtonPress!());
    expect(await screen.findByText('No due date')).toBeOnTheScreen();
    expect((await getPersonSummary(db, RAVI_ID))?.nextDueDate).toBeNull();
    expect(syncPersonReminder).toHaveBeenCalledTimes(2);
  });

  it('has a reminder switch', async () => {
    const { db } = await openPerson();
    expect(screen.getByTestId('person-remind')).toBeChecked();
    await fireEvent.press(screen.getByTestId('person-remind'));
    await waitFor(() => expect(screen.getByTestId('person-remind')).not.toBeChecked());
    expect((await getPersonSummary(db, RAVI_ID))?.reminderOn).toBe(false);
    expect(syncPersonReminder).toHaveBeenCalledWith(db, RAVI_ID);
  });
});

describe('the menu', () => {
  it('opens the edit form', async () => {
    await openPerson();
    expect(screen.queryByText('Edit person')).toBeNull();
    await openMenuItem('person-edit');
    expect(router.navigate).toHaveBeenCalledWith({
      pathname: '/person/[id]/edit',
      params: { id: RAVI_ID },
    });
    expect(screen.queryByText('Edit person')).toBeNull();
  });

  it('deletes the person, the entries and the reminder after a question', async () => {
    const { db } = await openPerson();
    await openMenuItem('person-delete');
    expect(lastAlert()).toMatchObject({
      title: 'Delete Ravi Kumar and 6 entries?',
      buttons: ['Cancel', 'Delete'],
    });
    await answerAlert('Cancel');
    expect(await listPeople(db)).toHaveLength(5);
    expect(syncPersonReminder).not.toHaveBeenCalled();

    await openMenuItem('person-delete');
    await answerAlert('Delete');
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)'));
    expect(await getPersonSummary(db, RAVI_ID)).toBeNull();
    expect(await listEntries(db, RAVI_ID)).toEqual([]);
    expect(syncPersonReminder).toHaveBeenCalledWith(db, RAVI_ID);
    // Nothing odd shows while the screen closes.
    expect(screen.queryByText('This person is not in the app any more.')).toBeNull();
  });

  it.each([
    [0, 'Delete Nila?'],
    [1, 'Delete Nila and 1 entry?'],
  ])('counts %d entries in the question', async (count, title) => {
    await openPerson('n', {
      people: [person('n', 'Nila')],
      entries: [entry('n1', 'n', 'given', 500, '2026-12-01')].slice(0, count),
    });
    await openMenuItem('person-delete');
    expect(lastAlert().title).toBe(title);
  });
});

describe('the Excel file of the person', () => {
  it('is downloaded once on a double tap, and only that file is sent', async () => {
    let finish = (_result: { ok: true; fileName: string }) => {};
    jest.mocked(downloadStatement).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    jest.mocked(shareLastFile).mockResolvedValue(true);
    const { db } = await openPerson(RAVI_ID, designData, FOLDER);

    await doubleTap(screen.getByTestId('person-excel'));
    expect(screen.getByText('Please wait…')).toBeOnTheScreen();
    expect(screen.getByTestId('person-excel')).toBeDisabled();
    await waitFor(() => expect(downloadStatement).toHaveBeenCalled());
    await act(async () => finish({ ok: true, fileName: FILE }));

    expect(await screen.findByText(`Excel downloaded: ${FILE}`)).toBeOnTheScreen();
    expect(downloadStatement).toHaveBeenCalledTimes(1);
    expect(downloadStatement).toHaveBeenCalledWith(db, RAVI_ID, new Date(2026, 11, 17, 12));

    await fireEvent.press(screen.getByTestId('person-excel-send'));
    await waitFor(() => expect(shareLastFile).toHaveBeenCalled());
    expect(jest.mocked(shareLastFile).mock.calls).toEqual([[db, FILE]]);
  });

  it('is not offered any more after something changes', async () => {
    jest.mocked(downloadStatement).mockResolvedValue({ ok: true, fileName: FILE });
    await openPerson(RAVI_ID, designData, FOLDER);
    await fireEvent.press(screen.getByTestId('person-excel'));
    expect(await screen.findByTestId('person-excel-send')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('person-remind'));
    await waitFor(() => expect(screen.queryByTestId('person-excel-send')).toBeNull());
  });

  it('explains the folder before it is chosen for the first time', async () => {
    jest.mocked(downloadStatement).mockResolvedValue({ ok: true, fileName: FILE });
    await openPerson();
    await fireEvent.press(screen.getByTestId('person-excel'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    const { title, message, buttons } = lastAlert();
    expect(`${title} ${message}`).toBe(
      'Choose a folder for your Excel files. You can make a new folder named Vishwa.',
    );
    expect(buttons).toEqual(['Cancel', 'Choose folder']);
    await answerAlert('Cancel');
    await waitFor(() => expect(screen.getByTestId('person-excel')).toBeEnabled());
    expect(downloadStatement).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('person-excel'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(2));
    await answerAlert('Choose folder');
    expect(await screen.findByText(`Excel downloaded: ${FILE}`)).toBeOnTheScreen();
  });

  it.each([
    ['cancelled', 'You did not choose a folder. The file is not downloaded.'],
    ['failed', 'The file could not be downloaded. Try again.'],
  ] as const)('says so when the download is %s', async (reason, message) => {
    jest.mocked(downloadStatement).mockResolvedValue({ ok: false, reason });
    await openPerson(RAVI_ID, designData, FOLDER);
    await fireEvent.press(screen.getByTestId('person-excel'));
    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByTestId('person-excel-send')).toBeNull();
    expect(screen.getByTestId('person-excel')).toBeEnabled();
  });

  it('says so when the file cannot be sent', async () => {
    jest.mocked(downloadStatement).mockResolvedValue({ ok: true, fileName: FILE });
    jest.mocked(shareLastFile).mockResolvedValue(false);
    await openPerson(RAVI_ID, designData, FOLDER);
    await fireEvent.press(screen.getByTestId('person-excel'));
    await fireEvent.press(await screen.findByTestId('person-excel-send'));
    expect(
      await screen.findByText('The file could not be sent. Download it again, then send it.'),
    ).toBeOnTheScreen();
  });
});
