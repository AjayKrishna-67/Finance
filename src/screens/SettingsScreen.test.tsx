import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';

import { getSetting } from '@/db/repo';
import { authenticate, deviceCanLock } from '@/platform/lock';
import { getPermissionState, syncAllReminders, syncBackupReminder } from '@/platform/notifications';
import SettingsScreen from '@/screens/SettingsScreen';
import { lastAlert } from '@/testing/alerts';
import { fakeAppState, moveApp } from '@/testing/appState';
import { doubleTap } from '@/testing/doubleTap';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('@react-native-community/datetimepicker', () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('expo-constants', () => ({ expoConfig: { version: '1.0.0' } }));
jest.mock('@/platform/lock', () => ({ authenticate: jest.fn(), deviceCanLock: jest.fn() }));
jest.mock('@/platform/notifications', () => ({
  getPermissionState: jest.fn(),
  syncAllReminders: jest.fn(async () => undefined),
  syncBackupReminder: jest.fn(async () => undefined),
}));

const BLOCKED = 'Reminders are blocked in phone settings.';

fakeAppState();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(deviceCanLock).mockResolvedValue(true);
  jest.mocked(authenticate).mockResolvedValue(true);
  jest.mocked(getPermissionState).mockResolvedValue('granted');
});

async function render(settings = {}) {
  const view = await renderWithDb(<SettingsScreen />, undefined, settings);
  await screen.findByTestId('settings-lock');
  return view;
}

describe('Lock the app', () => {
  it('turns on after one unlock, also for two taps', async () => {
    const { db } = await render();
    expect(screen.getByTestId('settings-lock')).not.toBeChecked();
    await doubleTap(screen.getByTestId('settings-lock'));
    await waitFor(() => expect(screen.getByTestId('settings-lock')).toBeChecked());
    expect(await getSetting(db, 'lock_enabled')).toBe('1');
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('stays off and says why when the phone has no screen lock', async () => {
    jest.mocked(deviceCanLock).mockResolvedValue(false);
    const { db } = await render();
    await fireEvent.press(screen.getByTestId('settings-lock'));
    expect(
      await screen.findByText('Set a screen lock on your phone first, then turn this on.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('settings-lock')).not.toBeChecked();
    expect(authenticate).not.toHaveBeenCalled();
    expect(await getSetting(db, 'lock_enabled')).toBe('0');
  });

  it('stays off when the unlock fails', async () => {
    jest.mocked(authenticate).mockResolvedValue(false);
    const { db } = await render();
    await fireEvent.press(screen.getByTestId('settings-lock'));
    expect(await screen.findByText('Could not unlock. Try again.')).toBeOnTheScreen();
    expect(screen.getByTestId('settings-lock')).not.toBeChecked();
    expect(await getSetting(db, 'lock_enabled')).toBe('0');
  });

  it('turns off', async () => {
    const { db } = await render({ lock_enabled: '1' });
    expect(screen.getByTestId('settings-lock')).toBeChecked();
    await fireEvent.press(screen.getByTestId('settings-lock'));
    await waitFor(() => expect(screen.getByTestId('settings-lock')).not.toBeChecked());
    expect(await getSetting(db, 'lock_enabled')).toBe('0');
  });
});

describe('Reminders', () => {
  it('turns due date reminders off and updates what is planned', async () => {
    const { db } = await render();
    expect(screen.getByTestId('settings-due')).toBeChecked();
    await fireEvent.press(screen.getByTestId('settings-due'));
    await waitFor(() => expect(syncAllReminders).toHaveBeenCalledWith(db));
    expect(await getSetting(db, 'due_reminders_on')).toBe('0');
    expect(screen.getByTestId('settings-due')).not.toBeChecked();
  });

  it('turns the weekly reminder off and updates what is planned', async () => {
    const { db } = await render();
    expect(screen.getByTestId('settings-weekly')).toBeChecked();
    await fireEvent.press(screen.getByTestId('settings-weekly'));
    await waitFor(() => expect(syncBackupReminder).toHaveBeenCalledWith(db));
    expect(await getSetting(db, 'backup_reminder_on')).toBe('0');
    expect(screen.getByTestId('settings-weekly')).not.toBeChecked();
  });

  it('shows what is really saved when the phone cannot save', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { db } = await render();
    jest.spyOn(db, 'run').mockRejectedValueOnce(new Error('disk full'));
    await fireEvent.press(screen.getByTestId('settings-due'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(lastAlert().title).toBe('This could not be saved.');
    await waitFor(() => expect(screen.getByTestId('settings-due')).toBeChecked());
  });

  it.each([
    ['09:00', '9:00 AM'],
    ['00:05', '12:05 AM'],
    ['12:30', '12:30 PM'],
    ['18:45', '6:45 PM'],
  ])('shows the time %s as %s', async (saved, shown) => {
    await render({ reminder_time: saved });
    expect(screen.getByText(shown)).toBeOnTheScreen();
  });

  it('changes the time with the phone picker', async () => {
    const { db } = await render();
    await fireEvent.press(screen.getByTestId('settings-time'));
    const [options] = jest.mocked(DateTimePickerAndroid.open).mock.calls[0];
    expect(options.mode).toBe('time');
    expect([options.value.getHours(), options.value.getMinutes()]).toEqual([9, 0]);
    await act(async () =>
      options.onValueChange?.(
        { nativeEvent: { timestamp: 0, utcOffset: 0 } },
        new Date(2026, 11, 17, 19, 5),
      ),
    );
    expect(await screen.findByText('7:05 PM')).toBeOnTheScreen();
    await waitFor(() => expect(syncAllReminders).toHaveBeenCalledWith(db));
    expect(await getSetting(db, 'reminder_time')).toBe('19:05');
  });

  it('says when the phone blocks them, until they are allowed', async () => {
    jest.mocked(getPermissionState).mockResolvedValue('denied');
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await render();
    expect(await screen.findByText(BLOCKED)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Open phone settings'));
    expect(openSettings).toHaveBeenCalledTimes(1);

    await moveApp('background');
    jest.mocked(getPermissionState).mockResolvedValue('granted');
    await moveApp('active');
    await waitFor(() => expect(screen.queryByText(BLOCKED)).toBeNull());
  });

  it('says nothing about the phone when reminders are allowed', async () => {
    await render();
    await waitFor(() => expect(getPermissionState).toHaveBeenCalled());
    expect(screen.queryByText(BLOCKED)).toBeNull();
  });
});

it('ends with the app version', async () => {
  await render();
  expect(screen.getByText('Version 1.0.0')).toBeOnTheScreen();
});
