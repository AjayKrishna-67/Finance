import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { DbProvider } from '@/db/DbProvider';
import { openAppDb } from '@/db/expoDb';
import type { SqlDb } from '@/db/types';
import { LockGate, useUnlocked } from '@/platform/LockGate';
import { onReminderTap, resumeReminders, syncAllReminders } from '@/platform/notifications';
import { openPerson } from '@/screens/navigation';
import AppButton from '@/ui/AppButton';
import Screen from '@/ui/Screen';
import { colors, fonts, space, useAppFonts } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync();

/** Opens the person of a tapped reminder, after the unlock when the app is locked. */
function ReminderTaps() {
  const unlocked = useUnlocked();
  const canOpen = useRef(unlocked);
  const waiting = useRef<string | null>(null);

  useEffect(() => {
    canOpen.current = unlocked;
    if (!unlocked || waiting.current === null) return;
    openPerson(waiting.current);
    waiting.current = null;
  }, [unlocked]);

  useEffect(
    () =>
      onReminderTap((personId) => {
        if (canOpen.current) openPerson(personId);
        else waiting.current = personId;
      }),
    [],
  );
  return null;
}

export default function RootLayout() {
  const fontsReady = useAppFonts();
  const [db, setDb] = useState<SqlDb>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (failed) return;
    openAppDb().then(
      (opened) => {
        setDb(opened);
        void syncAllReminders(opened);
      },
      () => setFailed(true),
    );
  }, [failed]);

  useEffect(() => {
    if (!db) return;
    // Reminders may have been allowed in the phone's settings meanwhile.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void resumeReminders(db);
    });
    return () => subscription.remove();
  }, [db]);

  const ready = fontsReady && (db !== undefined || failed);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) {
    return (
      <View style={styles.splash}>
        <StatusBar style="light" />
      </View>
    );
  }
  if (!db) {
    return (
      <Screen>
        <View style={styles.failed}>
          <Text accessibilityRole="header" style={styles.failedTitle}>
            Vishwa could not open your data.
          </Text>
          <AppButton label="Try again" onPress={() => setFailed(false)} />
        </View>
      </Screen>
    );
  }
  return (
    <DbProvider db={db}>
      <LockGate>
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}
        />
        <ReminderTaps />
      </LockGate>
    </DbProvider>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.ink },
  failed: { flex: 1, justifyContent: 'center', gap: space(5) },
  failedTitle: {
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
