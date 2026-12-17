import { authenticateAsync, getEnrolledLevelAsync, SecurityLevel } from 'expo-local-authentication';

/**
 * How long the app may be in the background before it locks again. The file
 * picker and the share sheet also put the app in the background, and they must
 * not cause a lock.
 */
export const LOCK_GRACE_MS = 60000;

export function shouldLock(s: {
  enabled: boolean;
  coldStart: boolean;
  backgroundedAt: number | null;
  now: number;
}): boolean {
  if (!s.enabled) return false;
  if (s.coldStart) return true;
  return s.backgroundedAt !== null && s.now - s.backgroundedAt > LOCK_GRACE_MS;
}

/** True when a screen lock (PIN, pattern, password, fingerprint or face) is set on the phone. */
export async function deviceCanLock(): Promise<boolean> {
  try {
    return (await getEnrolledLevelAsync()) !== SecurityLevel.NONE;
  } catch {
    return false;
  }
}

/** Shows the phone's own unlock prompt. False when it is cancelled, fails or cannot open. */
export async function authenticate(): Promise<boolean> {
  try {
    const result = await authenticateAsync({
      promptMessage: 'Unlock Vishwa',
      // Keeps the phone's PIN or pattern as a second way in.
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}
