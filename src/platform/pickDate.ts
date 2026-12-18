import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { todayLocal } from '@/domain/dates';

/** Noon, so that no clock change can move it to another day. */
function toLocalNoon(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

/**
 * Opens the phone's calendar on `date`. Dates are local calendar dates,
 * `YYYY-MM-DD`. Closing the calendar without choosing calls nothing.
 */
export function pickDate(options: {
  date: string;
  onPick: (date: string) => void;
  /** The last day that can be chosen. */
  max?: string;
  /** Adds a "Clear date" button. */
  onClear?: () => void;
}): void {
  const { date, onPick, max, onClear } = options;
  DateTimePickerAndroid.open({
    mode: 'date',
    value: toLocalNoon(date),
    maximumDate: max === undefined ? undefined : toLocalNoon(max),
    neutralButton: onClear && { label: 'Clear date' },
    onValueChange: (_event, picked) => onPick(todayLocal(picked)),
    onNeutralButtonPress: onClear,
    // Without these two the library falls back to its old, deprecated callback.
    onDismiss: () => undefined,
    onError: (error) => console.warn('The calendar could not be opened.', error),
  });
}
