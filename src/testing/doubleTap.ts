import { act, type screen } from '@testing-library/react-native';

/**
 * Taps twice before the screen can draw again after the first tap, as a fast
 * finger does. Two `fireEvent.press` cannot: each one waits for the screen.
 */
export async function doubleTap(button: ReturnType<typeof screen.getByTestId>): Promise<void> {
  // The handler that Pressable gives to the phone.
  const tap: () => void = button.props.onClick;
  await act(async () => {
    tap();
    tap();
  });
}
