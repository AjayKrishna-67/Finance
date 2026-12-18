import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { getPersonSummary, listPeople } from '@/db/repo';
import { syncPersonReminder } from '@/platform/notifications';
import PersonFormScreen from '@/screens/PersonFormScreen';
import { RAVI_ID, designData } from '@/testing/designData';
import { doubleTap } from '@/testing/doubleTap';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
jest.mock('@/platform/notifications', () => ({ syncPersonReminder: jest.fn(async () => {}) }));
beforeEach(() => jest.clearAllMocks());

const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const save = () => fireEvent.press(screen.getByTestId('personform-save'));

describe('a new person', () => {
  it('needs a name', async () => {
    const { db } = await renderWithDb(<PersonFormScreen />);
    await type('personform-name', '   ');
    await save();
    expect(await screen.findByText('Enter a name.')).toBeOnTheScreen();
    expect(await listPeople(db)).toEqual([]);
    expect(router.replace).not.toHaveBeenCalled();

    // The message goes away while the name is being typed.
    await type('personform-name', 'D');
    expect(screen.queryByText('Enter a name.')).toBeNull();
  });

  it('is saved, then opens', async () => {
    const { db } = await renderWithDb(<PersonFormScreen />);
    await type('personform-name', ' Devi ');
    await type('personform-phone', ' 98400 12345 ');
    await save();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    const [devi] = await listPeople(db);
    expect(devi).toMatchObject({ name: 'Devi', phone: '98400 12345', balance: 0 });
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/person/[id]',
      params: { id: devi.id },
    });
  });

  it('is saved once on a double tap', async () => {
    const { db } = await renderWithDb(<PersonFormScreen />);
    await type('personform-name', 'Devi');
    await doubleTap(screen.getByTestId('personform-save'));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    // Also while the form is still closing.
    await save();
    expect(await listPeople(db)).toHaveLength(1);
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it('closes without saving', async () => {
    const { db } = await renderWithDb(<PersonFormScreen />);
    await type('personform-name', 'Devi');
    await fireEvent.press(screen.getByLabelText('Close without saving'));
    expect(router.back).toHaveBeenCalled();
    expect(await listPeople(db)).toEqual([]);
  });
});

describe('editing a person', () => {
  it('changes the name and phone and keeps the rest', async () => {
    const { db } = await renderWithDb(<PersonFormScreen id={RAVI_ID} />, designData);
    expect(await screen.findByDisplayValue('Ravi Kumar')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('98765 43210')).toBeOnTheScreen();
    await type('personform-name', 'Ravi K');
    await type('personform-phone', '');
    await save();
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(await getPersonSummary(db, RAVI_ID)).toMatchObject({
      name: 'Ravi K',
      phone: '',
      nextDueDate: '2026-12-20',
      balance: 30000,
    });
    // The reminder carries the name.
    expect(syncPersonReminder).toHaveBeenCalledWith(db, RAVI_ID);
  });

  it('says so when the person is gone', async () => {
    await renderWithDb(<PersonFormScreen id="nobody" />, designData);
    expect(await screen.findByText('This person is not in the app any more.')).toBeOnTheScreen();
  });
});
