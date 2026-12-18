import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import WelcomeScreen from '@/screens/WelcomeScreen';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('expo-router', () => jest.requireActual('@/testing/mockRouter'));
beforeEach(() => jest.clearAllMocks());

describe('WelcomeScreen', () => {
  it('offers to restore or to start new', async () => {
    await renderWithDb(<WelcomeScreen />);
    expect(screen.getByText('Vishwa')).toBeOnTheScreen();
    expect(screen.getByText('Keep track of money you give and get back.')).toBeOnTheScreen();

    expect(screen.getByTestId('welcome-restore')).toHaveTextContent(/Restore from Excel file$/);
    await fireEvent.press(screen.getByTestId('welcome-restore'));
    expect(router.navigate).toHaveBeenLastCalledWith('/restore');

    expect(screen.getByTestId('welcome-start')).toHaveTextContent(/Start new$/);
    await fireEvent.press(screen.getByTestId('welcome-start'));
    expect(router.navigate).toHaveBeenLastCalledWith('/onboarding/reminders');
  });
});
