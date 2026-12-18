import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));

beforeEach(() => jest.clearAllMocks());

function Sample() {
  const [focused, setFocused] = useState(false);
  const hookRouter = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  useFocusEffect(useCallback(() => setFocused(true), []));
  return (
    <>
      <Text onPress={() => router.push('/person/new')}>push</Text>
      <Text onPress={() => hookRouter.back()}>back</Text>
      <Text>{`focused ${focused}, id ${id}`}</Text>
    </>
  );
}

describe('mockRouter', () => {
  it('records where a screen goes', async () => {
    await render(<Sample />);
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('push'));
    await fireEvent.press(screen.getByText('back'));
    expect(router.push).toHaveBeenCalledWith('/person/new');
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('runs focus effects and gives the params a test sets', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'p-ravi' });
    await render(<Sample />);
    expect(screen.getByText('focused true, id p-ravi')).toBeOnTheScreen();
  });

  it('can go back unless a test says otherwise', () => {
    expect(router.canGoBack()).toBe(true);
  });
});
