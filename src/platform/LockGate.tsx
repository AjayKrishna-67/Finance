import { StatusBar } from 'expo-status-bar';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, BackHandler, Keyboard, Modal, StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { getSetting } from '@/db/repo';
import LockScreen from '@/screens/LockScreen';
import { colors } from '@/ui/theme';

import { authenticate, cancelPrompt, deviceCanLock, shouldLock } from './lock';

const UnlockedContext = createContext(false);

/**
 * When the lock's window does not tell that it is shown, the prompt is opened
 * after this time all the same.
 */
const SHOWN_WITHOUT_WORD_MS = 1000;

/**
 * A prompt covers the lock, so a tap on the lock this long after the prompt was
 * asked for means that it never came.
 */
const PROMPT_NEVER_CAME_MS = 2000;

/**
 * True while the owner can see the app: not locked, and not in the background.
 * Wait for it before opening a screen that the owner did not ask for inside the
 * app, such as the person of a tapped reminder.
 */
export function useUnlocked(): boolean {
  return useContext(UnlockedContext);
}

/**
 * Shows the lock over everything when the app starts and when it comes back
 * after a while. Nothing behind it can be seen, touched or read aloud.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const { db, version } = useDb();
  const [door, setDoor] = useState<'starting' | 'locked' | 'open'>('starting');
  /** The app is loaded at the first unlock, and then kept while it is locked. */
  const [loaded, setLoaded] = useState(false);
  const [away, setAway] = useState(false);
  const [covered, setCovered] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const enabled = useRef(false);
  const locked = useRef<boolean | null>(null);
  const backgroundedAt = useRef<number | null>(null);
  /** When the prompt that is waiting for an answer was asked for. */
  const askedAt = useRef<number | null>(null);
  /** The prompt opens by itself once the lock and the app are on the screen. */
  const promptDue = useRef(false);
  const lockShown = useRef(false);

  const open = useCallback(() => {
    locked.current = false;
    promptDue.current = false;
    setLoaded(true);
    setDoor('open');
  }, []);

  const ask = useCallback(async () => {
    // The phone shows one prompt at a time, and refuses a second one.
    if (askedAt.current !== null) return;
    askedAt.current = Date.now();
    promptDue.current = false;
    setMessage(null);
    const unlocked = await authenticate();
    if (unlocked) {
      // The phone's PIN screen also puts the app in the background. Typing the
      // PIN slowly must not lock the app again.
      backgroundedAt.current = null;
      open();
    } else {
      setMessage(
        (await deviceCanLock())
          ? 'Could not unlock. Try again.'
          : 'Set a screen lock on your phone first, then try again.',
      );
    }
    askedAt.current = null;
  }, [open]);

  /**
   * Opens the prompt that is due, once the lock and the app are on the screen.
   * Asked earlier, the prompt would open under the lock on Android 7 and 8, and
   * not at all while the app is off the screen.
   */
  const askWhenSeen = useCallback(() => {
    if (promptDue.current && lockShown.current && AppState.currentState !== 'background') {
      void ask();
    }
  }, [ask]);

  const onLockShown = useCallback(() => {
    lockShown.current = true;
    askWhenSeen();
  }, [askWhenSeen]);

  const onTap = () => {
    const asked = askedAt.current;
    if (asked === null) {
      void ask();
      return;
    }
    // Below zero the phone's clock was set back.
    const waited = Date.now() - asked;
    if (waited < 0 || waited > PROMPT_NEVER_CAME_MS) void cancelPrompt();
  };

  const lock = useCallback(() => {
    locked.current = true;
    lockShown.current = false;
    // Asked only when the lock is new, never when the app comes back to a lock
    // that is already shown: cancelling the prompt would then open it again for ever.
    promptDue.current = true;
    setDoor('locked');
    Keyboard.dismiss();
  }, []);

  useEffect(() => {
    if (door !== 'locked') return;
    const timer = setTimeout(onLockShown, SHOWN_WITHOUT_WORD_MS);
    return () => clearTimeout(timer);
  }, [door, onLockShown]);

  useEffect(() => {
    let active = true;
    getSetting(db, 'lock_enabled')
      .then((value) => value === '1')
      // Not knowing is no reason to leave the app open.
      .catch(() => true)
      .then((on) => {
        if (!active) return;
        enabled.current = on;
        if (locked.current !== null) return;
        const coldStart = { coldStart: true, backgroundedAt: null, now: Date.now() };
        if (shouldLock({ enabled: on, ...coldStart })) lock();
        else open();
      });
    return () => {
      active = false;
    };
  }, [db, version, lock, open]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundedAt.current = Date.now();
        setAway(true);
        // Drawn before the phone shows the app again, so that nothing is seen
        // in the moment before the lock appears.
        setCovered(enabled.current);
      } else if (state === 'active') {
        const returned = { coldStart: false, backgroundedAt: backgroundedAt.current };
        backgroundedAt.current = null;
        setAway(false);
        setCovered(false);
        if (
          locked.current === false &&
          shouldLock({ enabled: enabled.current, ...returned, now: Date.now() })
        ) {
          lock();
        } else {
          askWhenSeen();
        }
      }
    });
    return () => subscription.remove();
  }, [lock, askWhenSeen]);

  const hidden = door !== 'open' || covered;
  return (
    <UnlockedContext.Provider value={door === 'open' && !away}>
      <View
        testID="behind-lock"
        style={styles.fill}
        pointerEvents={hidden ? 'none' : 'auto'}
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      >
        {loaded && children}
      </View>
      {hidden && (
        <View style={styles.cover}>
          <StatusBar style="light" />
        </View>
      )}
      {/* Its own window, so it also covers a menu or a question that was open.
          Android sends the back button to it and never to the app behind. */}
      <Modal
        testID="lock-window"
        visible={door === 'locked'}
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onShow={onLockShown}
        onRequestClose={() => BackHandler.exitApp()}
      >
        <LockScreen message={message} onUnlock={onTap} />
      </Modal>
    </UnlockedContext.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.ink },
});
