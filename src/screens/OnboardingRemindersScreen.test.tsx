import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { askPermission, syncAllReminders } from '@/platform/notifications';
import OnboardingRemindersScreen from '@/screens/OnboardingRemindersScreen';
import { doubleTap } from '@/testing/doubleTap';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
jest.mock('@/platform/notifications', () => ({
  askPermission: jest.fn(),
  syncAllReminders: jest.fn(async () => undefined),
}));
beforeEach(() => jest.clearAllMocks());

const nextStep = () =>
  waitFor(() => expect(router.navigate).toHaveBeenCalledWith('/onboarding/lock'));

describe('OnboardingRemindersScreen', () => {
  it('asks once for two taps, starts the reminders and goes on', async () => {
    jest.mocked(askPermission).mockResolvedValue(true);
    const { db } = await renderWithDb(<OnboardingRemindersScreen />);
    await doubleTap(screen.getByTestId('onb-allow'));
    await nextStep();
    expect(askPermission).toHaveBeenCalledTimes(1);
    expect(syncAllReminders).toHaveBeenCalledWith(db);
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  it('goes on without reminders when the owner says no to the phone', async () => {
    jest.mocked(askPermission).mockResolvedValue(false);
    await renderWithDb(<OnboardingRemindersScreen />);
    await fireEvent.press(screen.getByTestId('onb-allow'));
    await nextStep();
    expect(syncAllReminders).not.toHaveBeenCalled();
  });

  it('goes on also when the phone cannot ask', async () => {
    jest.mocked(askPermission).mockRejectedValue(new Error('no activity'));
    await renderWithDb(<OnboardingRemindersScreen />);
    await fireEvent.press(screen.getByTestId('onb-allow'));
    await nextStep();
  });

  it('can be skipped without a question', async () => {
    await renderWithDb(<OnboardingRemindersScreen />);
    await fireEvent.press(screen.getByTestId('onb-skip'));
    await nextStep();
    expect(askPermission).not.toHaveBeenCalled();
  });
});
