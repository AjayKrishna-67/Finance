import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { AppState, BackHandler, Text } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { setSetting } from '@/db/repo';
import { authenticate, cancelPrompt, deviceCanLock } from '@/platform/lock';
import { LockGate, useUnlocked } from '@/platform/LockGate';
import { fakeAppState, moveApp } from '@/testing/appState';
import { renderWithDb } from '@/testing/renderWithDb';

jest.mock('@/platform/lock', () => ({
  ...jest.requireActual('@/platform/lock'),
  authenticate: jest.fn(),
  deviceCanLock: jest.fn(),
  cancelPrompt: jest.fn(),
}));

const mockAuthenticate = jest.mocked(authenticate);

const LOCKED = { lock_enabled: '1' };
const SECOND = 1000;

let now = 0;
let mounts = 0;

/** Stands for the whole app behind the lock. */
function Secret() {
  const { db, changed } = useDb();
  const unlocked = useUnlocked();
  const [taps, setTaps] = useState(0);
  useEffect(() => {
    mounts += 1;
  }, []);
  return (
    <>
      <Text onPress={() => setTaps(taps + 1)}>Ravi owes 30,000</Text>
      <Text>{`taps ${taps}`}</Text>
      <Text>{unlocked ? 'told open' : 'told locked'}</Text>
      <Text onPress={() => void setSetting(db, 'lock_enabled', '1').then(changed)}>turn on</Text>
    </>
  );
}

/** Android tells when the lock's window is on the screen. */
const lockShown = async () => fireEvent(await screen.findByTestId('lock-window'), 'show');

async function renderGate(settings: Record<string, string> = {}, { shown = true } = {}) {
  const view = await renderWithDb(
    <LockGate>
      <Secret />
    </LockGate>,
    undefined,
    settings,
  );
  if (settings.lock_enabled === '1' && shown) await lockShown();
  return view;
}

/** Found also when a screen reader cannot reach it. */
const HIDDEN = { includeHiddenElements: true };
const secret = () => screen.queryByText('Ravi owes 30,000');
const secretAnywhere = () => screen.queryByText('Ravi owes 30,000', HIDDEN);

/** The next unlock prompt stays open until the test answers it. */
function openPrompt(): (success: boolean) => Promise<void> {
  let answer: (success: boolean) => void = () => undefined;
  mockAuthenticate.mockImplementationOnce(
    () => new Promise<boolean>((resolve) => (answer = resolve)),
  );
  answerLast = async (success) => answer(success);
  return (success) => act(async () => answer(success));
}

/** Answers the prompt opened last by `openPrompt`. */
let answerLast: (success: boolean) => Promise<void> = async () => undefined;

fakeAppState();

beforeEach(() => {
  jest.clearAllMocks();
  mockAuthenticate.mockReset().mockResolvedValue(false);
  jest.mocked(deviceCanLock).mockResolvedValue(true);
  jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => undefined);
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  now = Date.parse('2026-12-17T06:30:00.000Z');
  mounts = 0;
});

afterEach(() => jest.mocked(Date.now).mockRestore());

describe('when the app starts', () => {
  it('shows the app at once when the lock is off', async () => {
    await renderGate();
    expect(await screen.findByText('Ravi owes 30,000')).toBeOnTheScreen();
    expect(screen.queryByTestId('lock-unlock')).toBeNull();
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('shows the lock and does not even load the app behind it', async () => {
    const answer = openPrompt();
    await renderGate(LOCKED);
    expect(secretAnywhere()).toBeNull();
    expect(await screen.findByTestId('lock-unlock')).toBeOnTheScreen();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(secretAnywhere()).toBeNull();

    await answer(true);
    expect(await screen.findByText('Ravi owes 30,000')).toBeOnTheScreen();
    expect(screen.queryByTestId('lock-unlock')).toBeNull();
  });

  it('stays locked when the unlock fails, and can be tried again', async () => {
    await renderGate(LOCKED);
    expect(await screen.findByText('Could not unlock. Try again.')).toBeOnTheScreen();
    expect(secretAnywhere()).toBeNull();

    mockAuthenticate.mockResolvedValue(true);
    await fireEvent.press(screen.getByTestId('lock-unlock'));
    expect(await screen.findByText('Ravi owes 30,000')).toBeOnTheScreen();
  });

  it('also unlocks with the PIN link', async () => {
    await renderGate(LOCKED);
    await screen.findByText('Could not unlock. Try again.');
    mockAuthenticate.mockResolvedValue(true);
    await fireEvent.press(screen.getByText('Use phone PIN or pattern'));
    expect(await screen.findByText('Ravi owes 30,000')).toBeOnTheScreen();
  });

  it('says what to do when the phone has no screen lock any more', async () => {
    jest.mocked(deviceCanLock).mockResolvedValue(false);
    await renderGate(LOCKED);
    expect(
      await screen.findByText('Set a screen lock on your phone first, then try again.'),
    ).toBeOnTheScreen();
    expect(secretAnywhere()).toBeNull();
  });

  it('opens the prompt only once the lock is on the screen, so that it is not hidden', async () => {
    await renderGate(LOCKED, { shown: false });
    expect(await screen.findByTestId('lock-unlock')).toBeOnTheScreen();
    expect(mockAuthenticate).not.toHaveBeenCalled();
    await lockShown();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  });

  it('opens the prompt all the same when Android does not tell that the lock is shown', async () => {
    await renderGate(LOCKED, { shown: false });
    await waitFor(() => expect(mockAuthenticate).toHaveBeenCalledTimes(1), { timeout: 2000 });
  });

  it('waits with the prompt while the app is off the screen', async () => {
    (AppState as { currentState: string }).currentState = 'background';
    await renderGate(LOCKED);
    expect(mockAuthenticate).not.toHaveBeenCalled();
    mockAuthenticate.mockResolvedValue(true);
    await moveApp('active');
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Ravi owes 30,000')).toBeOnTheScreen();
  });

  it('can always be tapped again when a prompt never comes', async () => {
    openPrompt();
    await renderGate(LOCKED);
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    // A tap that comes this late cannot be meant for a prompt on the screen.
    now += 3 * SECOND;
    jest.mocked(cancelPrompt).mockImplementation(async () => {
      await answerLast(false);
    });
    await fireEvent.press(screen.getByTestId('lock-unlock'));
    expect(cancelPrompt).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Could not unlock. Try again.')).toBeOnTheScreen();
    mockAuthenticate.mockResolvedValue(true);
    await fireEvent.press(screen.getByText('Use phone PIN or pattern'));
    expect(await screen.findByText('Ravi owes 30,000')).toBeOnTheScreen();
  });

  it('opens one prompt only, also when the buttons are tapped while it is open', async () => {
    const answer = openPrompt();
    await renderGate(LOCKED);
    await fireEvent.press(await screen.findByTestId('lock-unlock'));
    await fireEvent.press(screen.getByText('Use phone PIN or pattern'));
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Could not unlock. Try again.')).toBeNull();
    await answer(true);
    expect(secret()).toBeOnTheScreen();
  });
});

describe('when the app comes back', () => {
  const open = async () => {
    mockAuthenticate.mockResolvedValueOnce(true);
    await renderGate(LOCKED);
    await screen.findByText('Ravi owes 30,000');
    mockAuthenticate.mockClear();
  };
  const away = async (ms: number) => {
    await moveApp('background');
    now += ms;
    await moveApp('active');
  };

  it('stays open after a short time, such as in the file picker', async () => {
    await open();
    await away(59 * SECOND);
    expect(secret()).toBeOnTheScreen();
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('is covered while it is in the background', async () => {
    await open();
    await moveApp('background');
    expect(secret()).toBeNull();
    expect(screen.getByText('told locked', HIDDEN)).toBeTruthy();
    await moveApp('active');
    expect(secret()).toBeOnTheScreen();
    expect(screen.getByText('told open')).toBeOnTheScreen();
  });

  it('locks after a minute: nothing can be read or touched, and nothing typed is lost', async () => {
    await open();
    await fireEvent.press(screen.getByText('Ravi owes 30,000'));
    const answer = openPrompt();
    await away(61 * SECOND);
    await lockShown();

    expect(screen.getByTestId('lock-unlock')).toBeOnTheScreen();
    expect(secret()).toBeNull();
    expect(screen.getByText('told locked', HIDDEN)).toBeTruthy();
    // The Android and the iPhone way to keep it from a screen reader.
    expect(screen.getByTestId('behind-lock', HIDDEN).props).toMatchObject({
      importantForAccessibility: 'no-hide-descendants',
      accessibilityElementsHidden: true,
    });
    await fireEvent.press(screen.getByText('Ravi owes 30,000', HIDDEN));
    expect(screen.getByText('taps 1', HIDDEN)).toBeTruthy();

    await answer(true);
    expect(secret()).toBeOnTheScreen();
    expect(screen.getByText('taps 1')).toBeOnTheScreen();
    expect(mounts).toBe(1);
  });

  it('locks when the clock was set back while the app was away', async () => {
    await open();
    await away(-60 * 60 * SECOND);
    expect(secret()).toBeNull();
    expect(screen.getByTestId('lock-unlock')).toBeOnTheScreen();
  });

  it('never locks while the lock is off', async () => {
    await renderGate();
    await screen.findByText('Ravi owes 30,000');
    await away(3600 * SECOND);
    expect(secret()).toBeOnTheScreen();
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('does not lock when the owner turns the lock on, but does the next time', async () => {
    await renderGate();
    await fireEvent.press(await screen.findByText('turn on'));
    await waitFor(() => expect(secret()).toBeOnTheScreen());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(secret()).toBeOnTheScreen();
    expect(mockAuthenticate).not.toHaveBeenCalled();
    await away(61 * SECOND);
    expect(secret()).toBeNull();
  });
});

describe('a phone that shows its PIN screen over the app', () => {
  it.each([
    ['the answer comes before the app is back', true],
    ['the app is back before the answer comes', false],
  ])('does not lock again after a slow unlock when %s', async (_name, answerFirst) => {
    const answer = openPrompt();
    await renderGate(LOCKED);
    await screen.findByTestId('lock-unlock');
    await moveApp('background');
    now += 5 * 60 * SECOND;
    if (answerFirst) {
      await answer(true);
      await moveApp('active');
    } else {
      await moveApp('active');
      await answer(true);
    }
    expect(secret()).toBeOnTheScreen();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  });

  it('does not open the prompt again by itself after the owner cancels', async () => {
    const answer = openPrompt();
    await renderGate(LOCKED);
    await screen.findByTestId('lock-unlock');
    await moveApp('background');
    now += 5 * 60 * SECOND;
    await answer(false);
    await moveApp('active');
    expect(await screen.findByText('Could not unlock. Try again.')).toBeOnTheScreen();
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  });
});

describe('the phone back button', () => {
  it('leaves the app and keeps the lock', async () => {
    await renderGate(LOCKED);
    await screen.findByText('Could not unlock. Try again.');
    // The lock is its own window, and Android sends the back button there.
    await fireEvent(screen.getByTestId('lock-window'), 'requestClose');
    expect(BackHandler.exitApp).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('lock-unlock')).toBeOnTheScreen();
    expect(secretAnywhere()).toBeNull();
  });
});
