import { act } from '@testing-library/react-native';
import { Alert } from 'react-native';

// Reads and answers the phone's question box in a screen test. The test first
// runs `jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)`.

export function lastAlert(): { title: string; message?: string; buttons: (string | undefined)[] } {
  const [title, message, buttons = []] = jest.mocked(Alert.alert).mock.lastCall ?? [''];
  return {
    title: title ?? '',
    message: message ?? undefined,
    buttons: buttons.map((button) => button.text),
  };
}

export async function answerAlert(text: string): Promise<void> {
  const buttons = jest.mocked(Alert.alert).mock.lastCall?.[2];
  const button = buttons?.find((each) => each.text === text);
  if (!button) throw new Error(`The last question has no button "${text}"`);
  await act(async () => button.onPress?.());
}
