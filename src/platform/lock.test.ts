import { authenticateAsync, getEnrolledLevelAsync, SecurityLevel } from 'expo-local-authentication';

import { authenticate, deviceCanLock, LOCK_GRACE_MS, shouldLock } from '@/platform/lock';

jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  getEnrolledLevelAsync: jest.fn(),
  authenticateAsync: jest.fn(),
}));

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

  it('is false, not an error, when the prompt cannot open', async () => {
    mockAuthenticate.mockRejectedValue(new Error('no activity'));
    expect(await authenticate()).toBe(false);
  });
});
