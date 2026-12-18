import { screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/db/DbProvider';
import { getSetting, listPeople } from '@/db/repo';

import { designData, freezeDesignDate } from './designData';
import { renderWithDb } from './renderWithDb';

function Names() {
  const { db, version } = useDb();
  const { top } = useSafeAreaInsets();
  const [names, setNames] = useState<string>();

  useEffect(() => {
    void listPeople(db).then((people) => setNames(people.map((p) => p.name).join(', ')));
  }, [db, version]);

  return names === undefined ? null : <Text testID="names">{`${top}: ${names || 'Nobody'}`}</Text>;
}

describe('renderWithDb', () => {
  // Screen tests use both together, so `findBy...` must still wait with the clock fixed.
  freezeDesignDate();

  it('gives an empty database with its tables ready', async () => {
    await renderWithDb(<Names />);
    expect(await screen.findByText('0: Nobody')).toBeOnTheScreen();
  });

  it('puts the seed in first and returns the same database', async () => {
    const { db, findByTestId } = await renderWithDb(<Names />, designData);
    expect(await findByTestId('names')).toHaveTextContent(/Ravi Kumar/);
    expect(await listPeople(db)).toHaveLength(5);
  });

  it('saves the given settings before the first render', async () => {
    const { db } = await renderWithDb(<Names />, undefined, { last_backup_file: 'a.xlsx' });
    expect(await getSetting(db, 'last_backup_file')).toBe('a.xlsx');
    expect(await getSetting(db, 'reminder_time')).toBe('09:00');
  });

  it('keeps the database when rendered again', async () => {
    const { rerender } = await renderWithDb(<Names />, designData);
    await rerender(<Names key="again" />);
    expect(await screen.findByTestId('names')).toHaveTextContent(/Ravi Kumar/);
  });
});
