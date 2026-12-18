import { fireEvent, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';

import { entry, person } from '@/excel/testData';
import HomeScreen from '@/screens/HomeScreen';
import { designData, freezeDesignDate } from '@/testing/designData';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
beforeEach(() => jest.clearAllMocks());
freezeDesignDate();

const ALL = [
  'person-row-Abdul Rahim',
  'person-row-Meena S.',
  'person-row-Ravi Kumar',
  'person-row-Lakshmi Stores',
  'person-row-Joseph',
];

const rowIds = () => screen.queryAllByTestId(/^person-row-/).map((row) => row.props.testID);
const row = (name: string) => within(screen.getByTestId(`person-row-${name}`));

async function openHome(data = designData) {
  const result = await renderWithDb(<HomeScreen />, data);
  await screen.findByTestId('home-total');
  return result;
}

describe('HomeScreen', () => {
  it('shows the totals and the people, late people first', async () => {
    await openHome();
    expect(screen.getByText('Total balance to collect')).toBeOnTheScreen();
    expect(screen.getByTestId('home-total')).toHaveTextContent('₹1,84,500');
    expect(screen.getByText('₹2,65,500')).toBeOnTheScreen();
    expect(screen.getByText('₹4,50,000')).toBeOnTheScreen();
    expect(rowIds()).toEqual(ALL);
  });

  it.each([
    ['Abdul Rahim', 'Last paid 28 Nov', '₹44,500', '5 days late'],
    ['Meena S.', 'Last paid 17 Nov', '₹60,000', 'Due today'],
    ['Ravi Kumar', 'Last paid 14 Dec', '₹30,000', 'Due 20 Dec'],
    ['Lakshmi Stores', 'Last paid 2 Dec', '₹50,000', 'Due 2 Jan'],
    ['Joseph', 'Last paid 30 Nov', '₹0', 'Settled'],
  ])('shows the row of %s', async (name, lastPaid, balance, status) => {
    await openHome();
    for (const text of [name, lastPaid, balance, status]) {
      expect(row(name).getByText(text)).toBeOnTheScreen();
    }
  });

  it('says when somebody paid today, last year or never', async () => {
    await openHome({
      people: [person('a', 'Asha'), person('b', 'Babu'), person('c', 'Chitra')],
      entries: [
        entry('a1', 'a', 'given', 900, '2026-12-01'),
        entry('a2', 'a', 'paid', 100, '2026-12-17'),
        entry('b1', 'b', 'given', 900, '2025-01-01'),
        entry('b2', 'b', 'paid', 100, '2025-12-17'),
      ],
    });
    expect(row('Asha').getByText('Last paid today')).toBeOnTheScreen();
    expect(row('Babu').getByText('Last paid 17 Dec 2025')).toBeOnTheScreen();
    expect(row('Chitra').getByText('No payment yet')).toBeOnTheScreen();
  });

  it.each([
    ['mee', ['person-row-Meena S.']],
    [' RAVI ', ['person-row-Ravi Kumar']],
    ['9876543', ['person-row-Ravi Kumar']],
    ['98765 4', ['person-row-Ravi Kumar']],
  ])('finds people by name or phone: "%s"', async (text, rows) => {
    await openHome();
    await fireEvent.changeText(screen.getByTestId('home-search'), text);
    expect(rowIds()).toEqual(rows);
  });

  it('moves Add person under the app name when large text leaves no room beside it', async () => {
    await openHome();
    const name = screen.getByRole('header', { name: 'Vishwa' });
    const header = name.parent!.parent!;
    expect(StyleSheet.flatten(header.props.style)).toMatchObject({ flexWrap: 'wrap' });
    expect(within(header).getByTestId('home-add-person')).toBeOnTheScreen();
  });

  it('says so when the search finds nobody', async () => {
    await openHome();
    await fireEvent.changeText(screen.getByTestId('home-search'), 'nobody');
    expect(rowIds()).toEqual([]);
    expect(screen.getByText('No name or phone matches.')).toBeOnTheScreen();
  });

  it('filters by pending and settled', async () => {
    await openHome();
    await fireEvent.press(screen.getByText('Settled 1'));
    expect(rowIds()).toEqual(['person-row-Joseph']);
    await fireEvent.press(screen.getByText('Pending 4'));
    expect(rowIds()).toEqual(ALL.slice(0, 4));
    await fireEvent.press(screen.getByText('All 5'));
    expect(rowIds()).toEqual(ALL);
  });

  it('shows what to do when there are no people', async () => {
    await openHome({ people: [], entries: [] });
    expect(screen.getByText('No people yet. Tap Add person to start.')).toBeOnTheScreen();
    expect(screen.getByTestId('home-total')).toHaveTextContent('₹0');
    expect(screen.queryByTestId('home-search')).toBeNull();
  });

  it('opens a person and the form for a new person', async () => {
    await openHome();
    await fireEvent.press(screen.getByTestId('person-row-Ravi Kumar'));
    expect(router.navigate).toHaveBeenLastCalledWith({
      pathname: '/person/[id]',
      params: { id: 'p-ravi' },
    });
    await fireEvent.press(screen.getByTestId('home-add-person'));
    expect(router.navigate).toHaveBeenLastCalledWith('/person/new');
  });
});
