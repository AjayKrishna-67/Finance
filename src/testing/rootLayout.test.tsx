// Not beside the layout: expo-router takes every file in `app` as a route.
import { router, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { openAppDb } from '@/db/expoDb';
import { migrate } from '@/db/migrate';
import { getAllData, getSetting, replaceAllData, setSetting } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import { buildBackup } from '@/excel/backup';
import { pickExcel } from '@/platform/files';
import { authenticate } from '@/platform/lock';
import { onReminderTap, resumeReminders, syncAllReminders } from '@/platform/notifications';

import TabsLayout from '../../app/(tabs)/_layout';
import RootLayout from '../../app/_layout';
import Index from '../../app/index';
import OnboardingLock from '../../app/onboarding/lock';
import OnboardingReminders from '../../app/onboarding/reminders';
import Restore from '../../app/restore';
import Welcome from '../../app/welcome';

import { fakeAppState, moveApp } from './appState';
import { designBackup, designData } from './designData';
import { openTestDb } from './nodeDb';

jest.mock('@/db/expoDb', () => ({ openAppDb: jest.fn() }));
jest.mock('@/platform/files', () => ({ pickExcel: jest.fn() }));
jest.mock('@/platform/lock', () => ({
  ...jest.requireActual('@/platform/lock'),
  authenticate: jest.fn(),
  deviceCanLock: jest.fn(async () => true),
}));
jest.mock('@/platform/notifications', () => ({
  askPermission: jest.fn(async () => true),
  onReminderTap: jest.fn(),
  resumeReminders: jest.fn(async () => undefined),
  syncAllReminders: jest.fn(async () => undefined),
}));

const Home = () => <Text>home</Text>;

function Person() {
  return <Text>{`person ${useLocalSearchParams().id}`}</Text>;
}

const renderApp = () =>
  renderRouter({
    _layout: RootLayout,
    index: Index,
    welcome: Welcome,
    restore: Restore,
    'onboarding/reminders': OnboardingReminders,
    'onboarding/lock': OnboardingLock,
    '(tabs)/_layout': TabsLayout,
    '(tabs)/index': Home,
    '(tabs)/backup': () => <Text>backup screen</Text>,
    '(tabs)/settings': () => <Text>settings screen</Text>,
    'person/[id]/index': Person,
  });

let db: SqlDb;
let tap: (personId: string) => void;

fakeAppState();

beforeEach(async () => {
  jest.clearAllMocks();
  db = openTestDb();
  await migrate(db);
  jest.mocked(openAppDb).mockReset().mockImplementation(async () => db);
  jest.mocked(authenticate).mockReset().mockResolvedValue(false);
  jest.mocked(onReminderTap).mockImplementation((handler) => {
    tap = handler;
    return () => undefined;
  });
});

/** `renderRouter` runs on a test clock, which this moves. */
const wait = (ms: number) => jest.setSystemTime(Date.now() + ms);

const path = (expected: string) => waitFor(() => expect(screen).toHavePathname(expected));

describe('the first run', () => {
  it('starts with Welcome and ends at Home, with no way back into it', async () => {
    await renderApp();
    expect(await screen.findByTestId('welcome-start')).toBeOnTheScreen();
    expect(syncAllReminders).toHaveBeenCalledTimes(1);
    expect(syncAllReminders).toHaveBeenCalledWith(db);

    await fireEvent.press(screen.getByTestId('welcome-start'));
    await path('/onboarding/reminders');
    await fireEvent.press(screen.getByTestId('onb-skip'));
    await path('/onboarding/lock');
    await fireEvent.press(screen.getByTestId('onb-lock-skip'));
    await path('/');
    expect(await screen.findByText('home')).toBeOnTheScreen();
    expect(await getSetting(db, 'first_run_done')).toBe('1');
    expect(router.canGoBack()).toBe(false);
  });

  it('opens one restore screen for two taps, and goes on after the restore', async () => {
    jest.mocked(pickExcel).mockResolvedValue({
      name: 'Vishwa-backup-2026-12-11.xlsx',
      bytes: buildBackup(designBackup, new Date(2026, 11, 11, 20)),
    });
    await renderApp();
    const restore = await screen.findByTestId('welcome-restore');
    await fireEvent.press(restore);
    await fireEvent.press(restore);
    await fireEvent.press(await screen.findByTestId('restore-confirm'));
    await path('/onboarding/reminders');
    expect(pickExcel).toHaveBeenCalledTimes(1);
    expect((await getAllData(db)).entries).toHaveLength(22);
    // The restored data is in, so there is no way back to the file.
    expect(router.canGoBack()).toBe(false);

    await fireEvent.press(await screen.findByTestId('onb-allow'));
    await path('/onboarding/lock');
    await fireEvent.press(await screen.findByTestId('onb-lock-skip'));
    await path('/');
    expect(router.canGoBack()).toBe(false);
  });
});

describe('later starts', () => {
  beforeEach(async () => {
    await replaceAllData(db, designData);
    await setSetting(db, 'first_run_done', '1');
  });

  it('open Home', async () => {
    await renderApp();
    expect(await screen.findByText('home')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    expect(router.canGoBack()).toBe(false);
  });

  it('plan the reminders that were missed, when the app comes back', async () => {
    // Reminders may have been allowed in the phone's settings meanwhile.
    await renderApp();
    await screen.findByText('home');
    expect(resumeReminders).not.toHaveBeenCalled();
    await moveApp('background');
    await moveApp('active');
    expect(resumeReminders).toHaveBeenCalledWith(db);
  });

  it('say when the data cannot be opened, and try again', async () => {
    jest.mocked(openAppDb).mockRejectedValueOnce(new Error('disk'));
    await renderApp();
    expect(await screen.findByText('Vishwa could not open your data.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('home')).toBeOnTheScreen();
  });

});

describe('a tap on a due reminder', () => {
  beforeEach(async () => {
    await replaceAllData(db, designData);
    await setSetting(db, 'first_run_done', '1');
  });

  it('opens the person, and back goes Home', async () => {
    await renderApp();
    await screen.findByText('home');
    await act(async () => tap('p-ravi'));
    await path('/person/p-ravi');
    await act(async () => router.back());
    await path('/');
  });

  it('opens a second person above the first, and the same person once', async () => {
    await renderApp();
    await screen.findByText('home');
    await act(async () => tap('p-ravi'));
    await path('/person/p-ravi');
    await act(async () => tap('p-ravi'));
    await act(async () => tap('p-meena'));
    await path('/person/p-meena');
    await act(async () => router.back());
    await path('/person/p-ravi');
    await act(async () => router.back());
    await path('/');
  });

  it('that starts the app opens the person above Home', async () => {
    // The real one calls the handler at once when a tap has opened the app.
    jest.mocked(onReminderTap).mockImplementation((handler) => {
      handler('p-ravi');
      return () => undefined;
    });
    await renderApp();
    expect(await screen.findByText('person p-ravi')).toBeOnTheScreen();
    await act(async () => router.back());
    expect(await screen.findByText('home')).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(false);
  });

  it('that starts a locked app waits for the unlock', async () => {
    await setSetting(db, 'lock_enabled', '1');
    jest.mocked(onReminderTap).mockImplementation((handler) => {
      handler('p-ravi');
      return () => undefined;
    });
    await renderApp();
    await fireEvent(await screen.findByTestId('lock-window'), 'show');
    await screen.findByText('Could not unlock. Try again.');
    expect(screen.queryByText('person p-ravi', { includeHiddenElements: true })).toBeNull();

    jest.mocked(authenticate).mockResolvedValue(true);
    await fireEvent.press(screen.getByTestId('lock-unlock'));
    expect(await screen.findByText('person p-ravi')).toBeOnTheScreen();
  });

  it('that brings a locked app back waits for the unlock', async () => {
    await setSetting(db, 'lock_enabled', '1');
    jest.mocked(authenticate).mockResolvedValueOnce(true);
    await renderApp();
    await screen.findByText('home');

    await moveApp('background');
    wait(61 * 1000);
    // Android may report the tap before it reports that the app is back.
    await act(async () => tap('p-ravi'));
    expect(screen).toHavePathname('/');
    await moveApp('active');
    await fireEvent(await screen.findByTestId('lock-window'), 'show');
    await screen.findByText('Could not unlock. Try again.');
    expect(screen).toHavePathname('/');
    expect(screen.queryByText('person p-ravi', { includeHiddenElements: true })).toBeNull();

    jest.mocked(authenticate).mockResolvedValue(true);
    await fireEvent.press(screen.getByTestId('lock-unlock'));
    expect(await screen.findByText('person p-ravi')).toBeOnTheScreen();
  });
});
