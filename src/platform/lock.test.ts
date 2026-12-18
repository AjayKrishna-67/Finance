import {
  authenticateAsync,
  cancelAuthenticate,
  getEnrolledLevelAsync,
  SecurityLevel,
} from 'expo-local-authentication';

import {
  authenticate,
  cancelPrompt,
  deviceCanLock,
  LOCK_GRACE_MS,
  shouldLock,
} from '@/platform/lock';
import { fakeAppState, moveApp } from '@/testing/appState';

jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  getEnrolledLevelAsync: jest.fn(),
  authenticateAsync: jest.fn(),
  cancelAuthenticate: jest.fn(async () => undefined),
}));

fakeAppState();

const mockLevel = jest.mocked(getEnrolledLevelAsync);
const mockAuthenticate = jest.mocked(authenticateAsync);

describe('shouldLock', () => {
  const now = Date.parse('2026-12-17T06:30:00.000Z');
  const returned = { enabled: true, coldStart: false, now };

  it('never locks when the lock is off', () => {
    expect(shouldLock({ enabled: false, coldStart: true, backgroundedAt: null, now })).toBe(false);
    expect(shouldLock({ ...returned, enabled: false, backgroundedAt: now - 61000 })).toBe(false);
  });

  it('locks when the app starts', () => {
    expect(shouldLock({ ...returned, coldStart: true, backgroundedAt: null })).toBe(true);
  });

  it('stays open after 59 seconds in the background', () => {
    expect(shouldLock({ ...returned, backgroundedAt: now - 59000 })).toBe(false);
  });

  it('stays open after exactly the grace time', () => {
    expect(shouldLock({ ...returned, backgroundedAt: now - LOCK_GRACE_MS })).toBe(false);
  });

  it('locks after 61 seconds in the background', () => {
    expect(shouldLock({ ...returned, backgroundedAt: now - 61000 })).toBe(true);
  });

  it('locks when the clock was set back while the app was in the background', () => {
    expect(shouldLock({ ...returned, backgroundedAt: now + 1 })).toBe(true);
    expect(shouldLock({ ...returned, enabled: false, backgroundedAt: now + 1 })).toBe(false);
  });

  it('stays open when the app never went to the background', () => {
    expect(shouldLock({ ...returned, backgroundedAt: null })).toBe(false);
  });
});

describe('deviceCanLock', () => {
  it('is false when the phone has no screen lock', async () => {
    mockLevel.mockResolvedValue(SecurityLevel.NONE);
    expect(await deviceCanLock()).toBe(false);
  });

  it('is true for a PIN alone and for a fingerprint', async () => {
    mockLevel.mockResolvedValue(SecurityLevel.SECRET);
    expect(await deviceCanLock()).toBe(true);
    mockLevel.mockResolvedValue(SecurityLevel.BIOMETRIC_STRONG);
    expect(await deviceCanLock()).toBe(true);
  });

  it('is false when the phone cannot say', async () => {
    mockLevel.mockRejectedValue(new Error('unavailable'));
    expect(await deviceCanLock()).toBe(false);
  });
});

describe('authenticate', () => {
  it('is true after a successful unlock, and allows the phone PIN', async () => {
    mockAuthenticate.mockResolvedValue({ success: true });
    expect(await authenticate()).toBe(true);
    expect(mockAuthenticate).toHaveBeenCalledWith({
      promptMessage: 'Unlock Vishwa',
      disableDeviceFallback: false,
    });
  });

  it('is false when the owner cancels', async () => {
    mockAuthenticate.mockResolvedValue({ success: false, error: 'user_cancel' });
    expect(await authenticate()).toBe(false);
  });

  it('asks again when the phone still waits for a prompt from before', async () => {
    mockAuthenticate
      .mockClear()
      .mockResolvedValueOnce({ success: false, error: 'app_cancel' })
      .mockResolvedValueOnce({ success: true });
    jest.mocked(cancelAuthenticate).mockClear();
    expect(await authenticate()).toBe(true);
    expect(cancelAuthenticate).toHaveBeenCalledTimes(1);
    expect(mockAuthenticate).toHaveBeenCalledTimes(2);
  });

  describe('a prompt that Android never shows', () => {
    // Android does not open a prompt for an app that is off the screen, and then
    // never answers.
    beforeEach(() => {
      jest.useFakeTimers();
      mockAuthenticate.mockReset().mockReturnValue(new Promise(() => undefined));
      jest.mocked(cancelAuthenticate).mockClear();
    });
    afterEach(() => jest.useRealTimers());

    it('ends with false soon after the app is back on the screen', async () => {
      const result = authenticate();
      await moveApp('background');
      await jest.advanceTimersByTimeAsync(60000);
      await moveApp('active');
      await jest.advanceTimersByTimeAsync(999);
      expect(cancelAuthenticate).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(await result).toBe(false);
      expect(cancelAuthenticate).toHaveBeenCalledTimes(1);
    });

    it('ends with false when it is given up', async () => {
      const result = authenticate();
      await cancelPrompt();
      expect(await result).toBe(false);
      expect(cancelAuthenticate).toHaveBeenCalledTimes(1);
    });

    it('waits while the app stays on the screen', async () => {
      let ended = false;
      void authenticate().then(() => (ended = true));
      await jest.advanceTimersByTimeAsync(10 * 60000);
      expect(ended).toBe(false);
    });
  });

  it('is false, not an error, when the prompt cannot open', async () => {
    mockAuthenticate.mockRejectedValue(new Error('no activity'));
    expect(await authenticate()).toBe(false);
  });
});
