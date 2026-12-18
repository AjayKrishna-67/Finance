import { Alert } from 'react-native';

/** For an error that no rule explains, such as a phone with no free space. */
export function showSaveFailed(error: unknown): void {
  console.warn('Saving failed.', error);
  Alert.alert('This could not be saved.', 'Nothing was changed. Try again.');
}
