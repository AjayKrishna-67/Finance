import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { getPersonSummary, listEntries } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import { syncPersonReminder } from '@/platform/notifications';
import EntryFormScreen from '@/screens/EntryFormScreen';
import { answerAlert, lastAlert } from '@/testing/alerts';
import { RAVI_ID, designData, freezeDesignDate } from '@/testing/designData';
import { doubleTap } from '@/testing/doubleTap';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
jest.mock('@/platform/notifications', () => ({ syncPersonReminder: jest.fn(async () => {}) }));
jest.mock('@react-native-community/datetimepicker', () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
freezeDesignDate();

async function openNew(type: 'paid' | 'given', personId = RAVI_ID, data = designData) {
  const result = await renderWithDb(<EntryFormScreen personId={personId} type={type} />, data);
  await screen.findByTestId('entry-amount');
  return result;
}

async function openEntry(entryId: string) {
  const result = await renderWithDb(<EntryFormScreen entryId={entryId} />, designData);
  await screen.findByTestId('entry-amount');
  return result;
}

const typeAmount = (text: string) => fireEvent.changeText(screen.getByTestId('entry-amount'), text);
const save = () => fireEvent.press(screen.getByTestId('entry-save'));
const closed = () => waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
const error = () => screen.findByTestId('entry-error');

const pickerOptions = () => jest.mocked(DateTimePickerAndroid.open).mock.lastCall![0];

const answerPicker = (date: Date) =>
  act(async () =>
    pickerOptions().onValueChange!({ nativeEvent: { timestamp: 0, utcOffset: 0 } }, date),
  );

async function chooseDate(year: number, month: number, day: number) {
  await fireEvent.press(screen.getByTestId('entry-date'));
  await answerPicker(new Date(year, month - 1, day, 12));
}

async function raviEntry(db: SqlDb, id: string) {
  return (await listEntries(db, RAVI_ID)).find((entry) => entry.id === id);
}

describe('Add payment', () => {
  it('opens as on the design sheet', async () => {
    await openNew('paid');
    for (const text of [
      'Add payment',
      'Ravi Kumar',
      'Balance now',
      'Amount paid',
      '₹5,000',
      '₹10,000',
      'Full ₹30,000',
      'Today, 17 Dec 2026',
      'Paid by',
      'Note (optional)',
      'Balance after this payment',
      'Save payment',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByRole('button', { name: 'Cash' })).toBeSelected();
    expect(screen.queryByTestId('entry-delete')).toBeNull();
  });

  it('names the date button by its label and its value, for a screen reader', async () => {
    await openNew('paid');
    expect(screen.getByTestId('entry-date')).toHaveAccessibleName('Date, Today, 17 Dec 2026');
  });

  it('shows the new balance while the amount is typed', async () => {
    await openNew('paid');
    expect(screen.getByTestId('entry-after')).toHaveTextContent('₹30,000');
    await typeAmount('5000');
    expect(screen.getByTestId('entry-amount')).toHaveDisplayValue('5,000');
    expect(screen.getByTestId('entry-after')).toHaveTextContent('₹25,000');
    await typeAmount('30001');
    expect(screen.getByTestId('entry-after')).toHaveTextContent('–');
  });

  it('saves the payment and closes', async () => {
    const { db } = await openNew('paid');
    await typeAmount('5000');
    await fireEvent.press(screen.getByRole('button', { name: 'UPI' }));
    await fireEvent.changeText(screen.getByTestId('entry-note'), ' at the shop ');
    await save();
    await closed();
    expect((await listEntries(db, RAVI_ID)).at(-1)).toMatchObject({
      type: 'paid',
      amount: 5000,
      date: '2026-12-17',
      mode: 'upi',
      note: 'at the shop',
    });
    expect((await getPersonSummary(db, RAVI_ID))?.balance).toBe(25000);
    expect(syncPersonReminder).toHaveBeenCalledWith(db, RAVI_ID);
    // His next due date is still ahead, so there is nothing to ask.
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('saves one entry on a double tap', async () => {
    const { db } = await openNew('paid');
    await typeAmount('5000');
    await doubleTap(screen.getByTestId('entry-save'));
    await closed();
    // Also while the form is still closing.
    await save();
    expect(await listEntries(db, RAVI_ID)).toHaveLength(7);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('fills the amount from a quick button', async () => {
    await openNew('paid');
    await fireEvent.press(screen.getByText('Full ₹30,000'));
    expect(screen.getByTestId('entry-amount')).toHaveDisplayValue('30,000');
    expect(screen.getByRole('button', { name: 'Full ₹30,000' })).toBeSelected();
    expect(screen.getByTestId('entry-after')).toHaveTextContent('₹0');
  });

  it('offers no quick amount above the balance', async () => {
    const entries = designData.entries
      .filter((e) => e.id === 'r1')
      .map((e) => ({ ...e, amount: 7000 }));
    await openNew('paid', RAVI_ID, { people: designData.people, entries });
    expect(screen.getByText('₹5,000')).toBeOnTheScreen();
    expect(screen.queryByText('₹10,000')).toBeNull();
    expect(screen.getByText('Full ₹7,000')).toBeOnTheScreen();
  });

  it.each(['', '0', '500.50', '12a'])('refuses the amount "%s"', async (text) => {
    const { db } = await openNew('paid');
    await typeAmount(text);
    await save();
    expect(await error()).toHaveTextContent('Enter a whole amount more than 0.');
    expect(await listEntries(db, RAVI_ID)).toHaveLength(6);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('refuses more than the balance, then accepts a smaller amount', async () => {
    const { db } = await openNew('paid');
    await typeAmount('30001');
    await save();
    expect(await error()).toHaveTextContent(
      'Payment is more than the balance. Balance is ₹30,000.',
    );
    expect(await listEntries(db, RAVI_ID)).toHaveLength(6);

    await typeAmount('30000');
    expect(screen.queryByTestId('entry-error')).toBeNull();
    await save();
    await closed();
    expect((await getPersonSummary(db, RAVI_ID))?.balance).toBe(0);
    // Nothing is left to collect, so there is no due date to ask for.
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('blames the date when the amount fits the balance today', async () => {
    const { db } = await openNew('paid');
    await typeAmount('1000');
    await chooseDate(2026, 10, 31);
    expect(screen.getByText('31 Oct 2026')).toBeOnTheScreen();
    await save();
    expect(await error()).toHaveTextContent(
      'On this date the balance was less than this payment. Check the date.',
    );
    expect(await listEntries(db, RAVI_ID)).toHaveLength(6);

    await chooseDate(2026, 12, 10);
    expect(screen.queryByTestId('entry-error')).toBeNull();
    await save();
    await closed();
    expect(await listEntries(db, RAVI_ID)).toHaveLength(7);
  });

  it('does not let a day after today be chosen', async () => {
    await openNew('paid');
    await fireEvent.press(screen.getByTestId('entry-date'));
    expect(pickerOptions().maximumDate).toEqual(new Date(2026, 11, 17, 12));
  });

  it('asks for the next due date when the old one is answered', async () => {
    const { db } = await openNew('paid', 'p-abdul');
    await typeAmount('500');
    await save();
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(lastAlert()).toMatchObject({
      title: 'Set the next due date?',
      buttons: ['Not now', 'Set date'],
    });
    expect((await getPersonSummary(db, 'p-abdul'))?.nextDueDate).toBeNull();

    await answerAlert('Set date');
    expect(pickerOptions().maximumDate).toBeUndefined();
    await answerPicker(new Date(2027, 0, 12, 12));
    await waitFor(async () =>
      expect((await getPersonSummary(db, 'p-abdul'))?.nextDueDate).toBe('2027-01-12'),
    );
    expect(syncPersonReminder).toHaveBeenCalledTimes(2);
  });
});

describe('Give money', () => {
  it('has its own words and no quick amounts', async () => {
    const { db } = await openNew('given');
    for (const text of ['Give money', 'Amount given', 'Balance after this', 'Save']) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.queryByText('₹5,000')).toBeNull();
    await typeAmount('100000');
    expect(screen.getByTestId('entry-after')).toHaveTextContent('₹1,30,000');
    await save();
    await closed();
    expect((await getPersonSummary(db, RAVI_ID))?.balance).toBe(130000);
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});

describe('editing an entry', () => {
  it('opens with what was saved and changes it', async () => {
    const { db } = await openEntry('r5');
    expect(screen.getByText('Edit payment')).toBeOnTheScreen();
    expect(screen.getByTestId('entry-amount')).toHaveDisplayValue('5,000');
    expect(screen.getByText('10 Dec 2026')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'UPI' })).toBeSelected();
    await typeAmount('6000');
    expect(screen.getByTestId('entry-after')).toHaveTextContent('₹29,000');
    await fireEvent.press(screen.getByText('Save changes'));
    await closed();
    expect(await raviEntry(db, 'r5')).toMatchObject({ amount: 6000, mode: 'upi' });
    expect(await listEntries(db, RAVI_ID)).toHaveLength(6);
    expect(syncPersonReminder).toHaveBeenCalledWith(db, RAVI_ID);
  });

  it('names the balance with the old amount added back', async () => {
    const { db } = await openEntry('r6');
    await typeAmount('35001');
    await save();
    expect(await error()).toHaveTextContent(
      'Payment is more than the balance. The most you can enter is ₹35,000.',
    );
    await typeAmount('35000');
    await save();
    await closed();
    expect((await raviEntry(db, 'r6'))?.amount).toBe(35000);
  });

  it('refuses to make money given less than what came back', async () => {
    const { db } = await openEntry('r1');
    expect(screen.getByText('Edit money given')).toBeOnTheScreen();
    await typeAmount('4000');
    await save();
    expect(await error()).toHaveTextContent('This change would make the balance go below zero.');
    expect((await raviEntry(db, 'r1'))?.amount).toBe(30000);
  });

  it('deletes the entry after a question', async () => {
    const { db } = await openEntry('r6');
    await fireEvent.press(screen.getByTestId('entry-delete'));
    expect(lastAlert()).toMatchObject({
      title: 'Delete this entry?',
      buttons: ['Cancel', 'Delete'],
    });
    await answerAlert('Cancel');
    expect(await listEntries(db, RAVI_ID)).toHaveLength(6);

    await fireEvent.press(screen.getByTestId('entry-delete'));
    await answerAlert('Delete');
    await closed();
    expect(await raviEntry(db, 'r6')).toBeUndefined();
    expect((await getPersonSummary(db, RAVI_ID))?.balance).toBe(35000);
    expect(syncPersonReminder).toHaveBeenCalledWith(db, RAVI_ID);
  });

  it('keeps an entry that the payments after it need', async () => {
    const { db } = await openEntry('r1');
    await fireEvent.press(screen.getByTestId('entry-delete'));
    await answerAlert('Delete');
    expect(await error()).toHaveTextContent('This change would make the balance go below zero.');
    expect(await listEntries(db, RAVI_ID)).toHaveLength(6);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('says so when the entry is gone', async () => {
    await renderWithDb(<EntryFormScreen entryId="nothing" />, designData);
    expect(await screen.findByText('This entry is not in the app any more.')).toBeOnTheScreen();
  });
});
