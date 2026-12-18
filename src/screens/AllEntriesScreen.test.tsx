import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { entry, person } from '@/excel/testData';
import AllEntriesScreen, { MAX_ROWS } from '@/screens/AllEntriesScreen';
import { designData, freezeDesignDate } from '@/testing/designData';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
jest.mock('@react-native-community/datetimepicker', () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
beforeEach(() => jest.clearAllMocks());
freezeDesignDate();

const rowIds = () =>
  screen.queryAllByTestId(/^entries-row-/).map((row) => row.props.testID.slice('entries-row-'.length));
const picker = () => jest.mocked(DateTimePickerAndroid.open).mock.lastCall![0];

/** Picks `date` in the calendar that the last tap opened. */
async function pick(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  await act(async () => {
    picker().onValueChange!(
      { nativeEvent: { timestamp: 0, utcOffset: 0 } },
      new Date(year, month - 1, day, 12),
    );
  });
}

async function open(data = designData) {
  const result = await renderWithDb(<AllEntriesScreen />, data);
  await screen.findByTestId('entries-count');
  return result;
}

describe('AllEntriesScreen', () => {
  it("lists every person's entries newest first, with names and totals", async () => {
    await open();
    const all = designData.entries;
    expect(screen.getByTestId('entries-count')).toHaveTextContent(String(all.length));
    expect(rowIds()).toHaveLength(all.length);
    const dates = rowIds().map((id) => all.find((each) => each.id === id)!.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(screen.getByTestId('entries-given')).toHaveTextContent('₹4,50,000');
    expect(screen.getByTestId('entries-paid')).toHaveTextContent('₹2,65,500');
    expect(screen.getByTestId('entries-row-r6')).toHaveTextContent(/Ravi Kumar/);
    expect(screen.getByTestId('entries-row-r6')).toHaveTextContent(/14 Dec 2026, Cash/);
    expect(screen.getByTestId('entries-row-r6')).toHaveTextContent(/₹5,000Paid/);
    expect(screen.getByTestId('entries-row-r1')).toHaveTextContent(/₹30,000Given/);
    expect(screen.queryByTestId('entries-clear')).toBeNull();
  });

  it('filters by part of the name', async () => {
    await open();
    await fireEvent.changeText(screen.getByTestId('entries-search'), ' ravi ');
    expect(rowIds()).toEqual(['r6', 'r5', 'r4', 'r3', 'r2', 'r1']);
    expect(screen.getByTestId('entries-given')).toHaveTextContent('₹50,000');
    expect(screen.getByTestId('entries-paid')).toHaveTextContent('₹20,000');
    expect(screen.getByTestId('entries-count')).toHaveTextContent('6');
  });

  it('shows only money given, or only payments', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('entries-type-given'));
    expect(screen.getByTestId('entries-type-given')).toBeSelected();
    expect(screen.getByTestId('entries-paid')).toHaveTextContent('₹0');
    expect(screen.getByTestId('entries-given')).toHaveTextContent('₹4,50,000');
    await fireEvent.press(screen.getByTestId('entries-type-paid'));
    expect(screen.getByTestId('entries-given')).toHaveTextContent('₹0');
    expect(screen.getByTestId('entries-paid')).toHaveTextContent('₹2,65,500');
  });

  it('filters by a date range picked in the calendar, never later than today', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('entries-from'));
    expect(picker().maximumDate).toEqual(new Date(2026, 11, 17, 12));
    await pick('2026-12-01');
    await fireEvent.press(screen.getByTestId('entries-to'));
    await pick('2026-12-10');
    expect(screen.getByTestId('entries-from')).toHaveTextContent(/1 Dec 2026/);
    expect(screen.getByTestId('entries-to')).toHaveTextContent(/10 Dec 2026/);
    const all = designData.entries;
    const expected = all.filter((each) => each.date >= '2026-12-01' && each.date <= '2026-12-10');
    expect(rowIds().sort()).toEqual(expected.map((each) => each.id).sort());

    await act(async () => picker().onNeutralButtonPress!());
    expect(screen.getByTestId('entries-to')).toHaveTextContent(/Any date/);
  });

  it('combines the filters, says when nothing matches, and clears them all', async () => {
    await open();
    await fireEvent.changeText(screen.getByTestId('entries-search'), 'meena');
    await fireEvent.press(screen.getByTestId('entries-type-paid'));
    const meenaPaid = designData.entries.filter((e) => e.personId === 'p-meena' && e.type === 'paid');
    expect(rowIds().sort()).toEqual(meenaPaid.map((e) => e.id).sort());

    await fireEvent.changeText(screen.getByTestId('entries-search'), 'nobody');
    expect(screen.getByText('No entries match. Change or clear the filters.')).toBeOnTheScreen();
    expect(screen.getByTestId('entries-count')).toHaveTextContent('0');

    await fireEvent.press(screen.getByTestId('entries-clear'));
    expect(rowIds()).toHaveLength(designData.entries.length);
    expect(screen.getByTestId('entries-type-all')).toBeSelected();
    expect(screen.queryByTestId('entries-clear')).toBeNull();
  });

  it('opens the entry when a row is tapped', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('entries-row-r3'));
    expect(router.navigate).toHaveBeenCalledWith({ pathname: '/entry/[id]', params: { id: 'r3' } });
  });

  it('invites the owner to start when there are no entries', async () => {
    await renderWithDb(<AllEntriesScreen />, { people: [person('p1', 'New')], entries: [] });
    expect(
      await screen.findByText('No entries yet. Add a person and give money to start.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('entries-search')).toBeNull();
  });

  it(`shows at most ${MAX_ROWS} rows, and says how many there are`, async () => {
    const many = Array.from({ length: MAX_ROWS + 5 }, (_, i) =>
      entry(`g${i}`, 'p1', 'given', 100, '2026-12-01', {
        createdAt: new Date(Date.UTC(2026, 11, 1, 0, 0, i)).toISOString(),
      }),
    );
    await open({ people: [person('p1', 'Many')], entries: many });
    expect(rowIds()).toHaveLength(MAX_ROWS);
    expect(screen.getByTestId('entries-count')).toHaveTextContent(String(MAX_ROWS + 5));
    expect(
      screen.getByText(`Showing the newest ${MAX_ROWS} of ${MAX_ROWS + 5}. Use the filters to find older entries.`),
    ).toBeOnTheScreen();
  });
});
