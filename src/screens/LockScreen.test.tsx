import { fireEvent, screen } from '@testing-library/react-native';

import LockScreen from '@/screens/LockScreen';
import { renderWithDb } from '@/testing/renderWithDb';

describe('LockScreen', () => {
  it('is the cover of an account book, with the words of the design', async () => {
    await renderWithDb(<LockScreen message={null} onUnlock={jest.fn()} />);
    expect(screen.getByLabelText('VS logo')).toBeOnTheScreen();
    for (const words of [
      'Vishwa',
      'Lending account book',
      'Touch to unlock',
      'Locked. Only you can open this app.',
      'Use phone PIN or pattern',
    ]) {
      expect(screen.getByText(words)).toBeOnTheScreen();
    }
  });

  it('unlocks from the fingerprint button and from the link', async () => {
    const onUnlock = jest.fn();
    await renderWithDb(<LockScreen message={null} onUnlock={onUnlock} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Touch to unlock' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Use phone PIN or pattern' }));
    expect(onUnlock).toHaveBeenCalledTimes(2);
  });

  it('shows a message in place of the line under the button', async () => {
    await renderWithDb(<LockScreen message="Could not unlock. Try again." onUnlock={jest.fn()} />);
    expect(screen.getByText('Could not unlock. Try again.')).toBeOnTheScreen();
    expect(screen.queryByText('Locked. Only you can open this app.')).toBeNull();
  });
});
