import {
  authenticateAsync,
  cancelAuthenticate,
  getEnrolledLevelAsync,
  SecurityLevel,
} from 'expo-local-authentication';
import { AppState } from 'react-native';

/**
 * How long the app may be in the background before it locks again. The file
 * picker and the share sheet also put the app in the background, and they must
 * not cause a lock.
 */
export const LOCK_GRACE_MS = 60000;

/**
 * How long after the app is back on the screen a prompt may still be without
 * an answer. An answer that waited for the app comes at once.
 */
export const ANSWER_AFTER_RETURN_MS = 1000;

export function shouldLock(s: {
  enabled: boolean;
  coldStart: boolean;
  backgroundedAt: number | null;
  now: number;
}): boolean {
  if (!s.enabled) return false;
  if (s.coldStart) return true;
  if (s.backgroundedAt === null) return false;
  const away = s.now - s.backgroundedAt;
  // Below zero the phone's clock was set back, and the real time is not known.
  return away < 0 || away > LOCK_GRACE_MS;
}

/** True when a screen lock (PIN, pattern, password, fingerprint or face) is set on the phone. */
export async function deviceCanLock(): Promise<boolean> {
  try {
    return (await getEnrolledLevelAsync()) !== SecurityLevel.NONE;
  } catch {
    return false;
  }
}

async function prompt(): Promise<boolean> {
  const ask = () =>
    authenticateAsync({
      promptMessage: 'Unlock Vishwa',
      // Keeps the phone's PIN or pattern as a second way in.
      disableDeviceFallback: false,
    });
  let result = await ask();
  if (!result.success && result.error === 'app_cancel') {
    // The phone still waits for an earlier prompt that nobody can see, for
    // example from before the app's screen was closed and opened again. It
    // refuses every new prompt until that one is given up.
    await cancelAuthenticate();
    result = await ask();
  }
  return result.success;
}

/** Ends the prompt that is waiting, if any, with false. */
let giveUp: (() => void) | null = null;

/**
 * Closes the unlock prompt, or gives up one that Android never showed. The
 * waiting `authenticate()` then ends with false.
 */
export async function cancelPrompt(): Promise<void> {
  giveUp?.();
  try {
    await cancelAuthenticate();
  } catch {
    // Nothing was open.
  }
}

/**
 * Shows the phone's own unlock prompt. False when it is cancelled, fails or
 * cannot open. It always ends: Android does not show a prompt that is asked for
 * while the app is off the screen, and then never answers. Such a prompt is
 * given up soon after the app is back.
 */
export async function authenticate(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let end: () => void = () => undefined;
  const unanswered = new Promise<boolean>((resolve) => {
    end = () => resolve(false);
  });
  giveUp = end;
  const subscription = AppState.addEventListener('change', (state) => {
    clearTimeout(timer);
    if (state === 'active') timer = setTimeout(() => void cancelPrompt(), ANSWER_AFTER_RETURN_MS);
  });
  try {
    return await Promise.race([prompt(), unanswered]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    subscription.remove();
    if (giveUp === end) giveUp = null;
  }
}
