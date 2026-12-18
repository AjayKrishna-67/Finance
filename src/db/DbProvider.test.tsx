import { fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { openTestDb } from '@/testing/nodeDb';

import { DbProvider, useDb } from './DbProvider';
import { migrate } from './migrate';
import { createPerson, listPeople } from './repo';

function Count() {
  const { db, version } = useDb();
  const [count, setCount] = useState<number>();

  useEffect(() => {
    void listPeople(db).then((people) => setCount(people.length));
  }, [db, version]);

  return <Text testID="count">{count}</Text>;
}

function AddButton({ tell }: { tell: boolean }) {
  const { db, changed } = useDb();
  return (
    <Pressable
      testID="add"
      onPress={async () => {
        await createPerson(db, { name: 'Ravi Kumar' });
        if (tell) changed();
      }}
    />
  );
}

async function renderCount(tell: boolean) {
  const db = openTestDb();
  await migrate(db);
  await render(
    <DbProvider db={db}>
      <Count />
      <AddButton tell={tell} />
    </DbProvider>,
  );
  expect(await screen.findByText('0')).toBeOnTheScreen();
  return db;
}

describe('DbProvider', () => {
  it('makes lists reload after changed()', async () => {
    await renderCount(true);
    await fireEvent.press(screen.getByTestId('add'));
    expect(await screen.findByText('1')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('add'));
    expect(await screen.findByText('2')).toBeOnTheScreen();
  });

  it('leaves lists alone without changed()', async () => {
    const db = await renderCount(false);
    await fireEvent.press(screen.getByTestId('add'));
    expect(await listPeople(db)).toHaveLength(1);
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });

  it('keeps `changed` the same function, so it is safe in effect dependencies', async () => {
    const seen = new Set<() => void>();
    function Probe() {
      const { changed, version } = useDb();
      useEffect(() => {
        seen.add(changed);
      });
      return (
        <Text testID="bump" onPress={changed}>
          {version}
        </Text>
      );
    }
    await render(
      <DbProvider db={openTestDb()}>
        <Probe />
      </DbProvider>,
    );
    const before = screen.getByTestId('bump').props.children;
    await fireEvent.press(screen.getByTestId('bump'));
    expect(screen.getByTestId('bump').props.children).not.toBe(before);
    expect(seen.size).toBe(1);
  });

  it('says what is wrong when useDb has no provider', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Count />)).rejects.toThrow('useDb needs a DbProvider above it');
    error.mockRestore();
  });
});
