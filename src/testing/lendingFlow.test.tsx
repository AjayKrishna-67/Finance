// The lending screens in the real router, through their route files. Not beside
// them: expo-router takes every file in `app` as a route.
import { Stack } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import { DbProvider } from '@/db/DbProvider';
import { migrate } from '@/db/migrate';
import { listEntries, listPeople, replaceAllData } from '@/db/repo';
import type { SqlDb } from '@/db/types';

import TabsLayout from '../../app/(tabs)/_layout';
import Home from '../../app/(tabs)/index';
import EditEntry from '../../app/entry/[id]';
import NewEntry from '../../app/entry/new';
import Person from '../../app/person/[id]';
import EditPerson from '../../app/person/[id]/edit';
import NewPerson from '../../app/person/new';

import { answerAlert } from './alerts';
import { RAVI_ID, designData, freezeDesignDate } from './designData';
import { doubleTap } from './doubleTap';
import { openTestDb } from './nodeDb';

jest.mock('@/platform/files', () => ({ downloadStatement: jest.fn(), shareLastFile: jest.fn() }));
jest.mock('@/platform/notifications', () => ({ syncPersonReminder: jest.fn(async () => {}) }));
freezeDesignDate();

let db: SqlDb;

beforeEach(async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  db = openTestDb();
  await migrate(db);
  await replaceAllData(db, designData);
  await renderRouter(
    {
      _layout: () => (
        <DbProvider db={db}>
          <Stack screenOptions={{ headerShown: false }} />
        </DbProvider>
      ),
      '(tabs)/_layout': TabsLayout,
      '(tabs)/index': Home,
      '(tabs)/backup': () => null,
      '(tabs)/settings': () => null,
      'person/new': NewPerson,
      'person/[id]/index': Person,
      'person/[id]/edit': EditPerson,
      'entry/new': NewEntry,
      'entry/[id]': EditEntry,
    },
    { initialUrl: '/(tabs)' },
  );
});

const path = (expected: string) => waitFor(() => expect(screen).toHavePathname(expected));
const press = async (testID: string) => fireEvent.press(await screen.findByTestId(testID));

it('adds a payment from Home and shows the new balance everywhere', async () => {
  await press('person-row-Ravi Kumar');
  await path('/person/p-ravi');
  await press('person-pay');
  await path('/entry/new');
  await fireEvent.changeText(await screen.findByTestId('entry-amount'), '5000');
  await press('entry-save');
  await path('/person/p-ravi');
  await waitFor(() =>
    expect(screen.getByTestId('person-balance')).toHaveTextContent('₹25,000'),
  );
  await fireEvent.press(screen.getByLabelText('Back to people'));
  await path('/');
  expect(screen.getByTestId('home-total')).toHaveTextContent('₹1,79,500');
});

it('opens one screen on a double tap', async () => {
  await doubleTap(await screen.findByTestId('person-row-Ravi Kumar'));
  await path('/person/p-ravi');
  await doubleTap(await screen.findByTestId('person-give'));
  await path('/entry/new');
  await screen.findByText('Amount given');
  await fireEvent.press(screen.getByLabelText('Close without saving'));
  await path('/person/p-ravi');
  await fireEvent.press(screen.getByLabelText('Back to people'));
  await path('/');
});

it('adds a person, gives them money, and goes back to Home', async () => {
  await press('home-add-person');
  await path('/person/new');
  await fireEvent.changeText(await screen.findByTestId('personform-name'), 'Devi');
  await press('personform-save');
  await screen.findByText('No entries yet. Tap Give money to start.');
  const devi = (await listPeople(db)).find((person) => person.name === 'Devi')!;
  await path(`/person/${devi.id}`);
  await press('person-give');
  await fireEvent.changeText(await screen.findByTestId('entry-amount'), '2000');
  await press('entry-save');
  await path(`/person/${devi.id}`);
  expect(await listEntries(db, devi.id)).toHaveLength(1);
  // The closed form does not come back.
  await fireEvent.press(screen.getByLabelText('Back to people'));
  await path('/');
  expect(await screen.findByTestId('person-row-Devi')).toBeOnTheScreen();
});

it('edits an entry and a person', async () => {
  await press('person-row-Ravi Kumar');
  await press('entry-row-1');
  await path('/entry/r5');
  await fireEvent.changeText(await screen.findByTestId('entry-amount'), '4000');
  await press('entry-save');
  await path('/person/p-ravi');
  await press('person-menu');
  await press('person-edit');
  await path('/person/p-ravi/edit');
  await fireEvent.changeText(await screen.findByTestId('personform-name'), 'Ravi K');
  await press('personform-save');
  await path('/person/p-ravi');
  expect(await screen.findByText('Ravi K')).toBeOnTheScreen();
  expect(screen.getByTestId('person-balance')).toHaveTextContent('₹31,000');
});

it('is back at Home after a person is deleted', async () => {
  await press('person-row-Ravi Kumar');
  await press('person-menu');
  await press('person-delete');
  await answerAlert('Delete');
  await path('/');
  await waitFor(() => expect(screen.queryByTestId('person-row-Ravi Kumar')).toBeNull());
  expect(await listEntries(db, RAVI_ID)).toEqual([]);
  expect(screen.getByTestId('home-total')).toHaveTextContent('₹1,54,500');
});
