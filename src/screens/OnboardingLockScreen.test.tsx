import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { getSetting } from '@/db/repo';
import { authenticate, deviceCanLock } from '@/platform/lock';
import OnboardingLockScreen from '@/screens/OnboardingLockScreen';
import { doubleTap } from '@/testing/doubleTap';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
jest.mock('@/platform/lock', () => ({ authenticate: jest.fn(), deviceCanLock: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(deviceCanLock).mockResolvedValue(true);
  jest.mocked(authenticate).mockResolvedValue(true);
});

const finished = () => waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(tabs)'));

describe('OnboardingLockScreen', () => {
  it('turns the lock on after one unlock and finishes the first run', async () => {
    const { db } = await renderWithDb(<OnboardingLockScreen />);
    await doubleTap(screen.getByTestId('onb-lock-on'));
    await finished();
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(await getSetting(db, 'lock_enabled')).toBe('1');
    expect(await getSetting(db, 'first_run_done')).toBe('1');
    // Back from Home must leave the app, not show these screens again.
    expect(router.dismissAll).toHaveBeenCalledTimes(1);
  });

  it('can be skipped, and the lock stays off', async () => {
    const { db } = await renderWithDb(<OnboardingLockScreen />);
    await fireEvent.press(screen.getByTestId('onb-lock-skip'));
    await finished();
    expect(await getSetting(db, 'lock_enabled')).toBe('0');
    expect(await getSetting(db, 'first_run_done')).toBe('1');
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('says why when the phone has no screen lock', async () => {
    jest.mocked(deviceCanLock).mockResolvedValue(false);
    const { db } = await renderWithDb(<OnboardingLockScreen />);
    await fireEvent.press(screen.getByTestId('onb-lock-on'));
    expect(
      await screen.findByText('Set a screen lock on your phone first, then turn this on.'),
    ).toBeOnTheScreen();
    expect(authenticate).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
    expect(await getSetting(db, 'lock_enabled')).toBe('0');
  });

  it('stays here with the lock off when the unlock is cancelled', async () => {
    jest.mocked(authenticate).mockResolvedValue(false);
    const { db } = await renderWithDb(<OnboardingLockScreen />);
    await fireEvent.press(screen.getByTestId('onb-lock-on'));
    expect(await screen.findByText('Could not unlock. Try again.')).toBeOnTheScreen();
    expect(router.replace).not.toHaveBeenCalled();
    expect(await getSetting(db, 'lock_enabled')).toBe('0');
    expect(await getSetting(db, 'first_run_done')).toBeNull();
  });
});
