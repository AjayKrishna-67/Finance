import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { getSetting, setSetting, type SettingKey } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import { getPermissionState, syncAllReminders, syncBackupReminder } from '@/platform/notifications';
import { turnOnLock } from '@/platform/turnOnLock';
import { showSaveFailed } from '@/screens/saveFailed';
import AppButton from '@/ui/AppButton';
import Icon from '@/ui/Icon';
import Notice from '@/ui/Notice';
import Screen from '@/ui/Screen';
import SwitchRow from '@/ui/SwitchRow';
import { colors, fonts, space } from '@/ui/theme';
import { useBusy } from '@/ui/useBusy';

interface Settings {
  lock: boolean;
  due: boolean;
  weekly: boolean;
  /** `HH:MM`, 24 hours. */
  time: string;
}

/** "18:45" becomes "6:45 PM". */
function formatTime(time: string): string {
  const [hours, minutes] = time.split(':');
  const hour = Number(hours);
  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'AM' : 'PM'}`;
}

export default function SettingsScreen() {
  const { db, version, changed } = useDb();
  const { run } = useBusy();
  const [settings, setSettings] = useState<Settings>();
  const [lockProblem, setLockProblem] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const loaded = {
        lock: (await getSetting(db, 'lock_enabled')) === '1',
        due: (await getSetting(db, 'due_reminders_on')) === '1',
        weekly: (await getSetting(db, 'backup_reminder_on')) === '1',
        time: (await getSetting(db, 'reminder_time')) ?? '09:00',
      };
      if (active) setSettings(loaded);
    };
    void load();
    return () => {
      active = false;
    };
  }, [db, version]);

  useEffect(() => {
    // What was missed while they were blocked is planned by the app's layout.
    const check = () =>
      void getPermissionState().then((state) => setBlocked(state !== 'granted'));
    check();
    // The owner may come back from the phone's settings.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, []);

  if (!settings) return <Screen edges={['top', 'left', 'right']}>{null}</Screen>;

  const show = (change: Partial<Settings>) =>
    setSettings((current) => current && { ...current, ...change });

  const save = async (
    change: Partial<Settings>,
    key: SettingKey,
    value: string,
    updateReminders: (db: SqlDb) => Promise<void>,
  ) => {
    show(change);
    await setSetting(db, key, value).catch(showSaveFailed);
    // Also after a failure, so that the screen shows what is really saved.
    changed();
    await updateReminders(db);
  };

  const setDue = (on: boolean) =>
    save({ due: on }, 'due_reminders_on', on ? '1' : '0', syncAllReminders);

  const setWeekly = (on: boolean) =>
    save({ weekly: on }, 'backup_reminder_on', on ? '1' : '0', syncBackupReminder);

  const setTime = (picked: Date) => {
    const time = [picked.getHours(), picked.getMinutes()]
      .map((part) => String(part).padStart(2, '0'))
      .join(':');
    return save({ time }, 'reminder_time', time, syncAllReminders);
  };

  const setLock = (on: boolean) =>
    run(async () => {
      setLockProblem(null);
      try {
        const refused = on ? await turnOnLock(db) : await setSetting(db, 'lock_enabled', '0');
        if (refused) {
          setLockProblem(refused);
          return;
        }
        show({ lock: on });
        changed();
      } catch (error) {
        showSaveFailed(error);
      }
    });

  const pickTime = () => {
    const [hours, minutes] = settings.time.split(':').map(Number);
    const value = new Date();
    value.setHours(hours, minutes, 0, 0);
    DateTimePickerAndroid.open({
      mode: 'time',
      is24Hour: false,
      value,
      onValueChange: (_event, picked) => void setTime(picked),
      onDismiss: () => undefined,
    });
  };

  return (
    <Screen scroll padded={false} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          Settings
        </Text>

        <Text accessibilityRole="header" style={styles.section}>
          App lock
        </Text>
        <SwitchRow
          testID="settings-lock"
          label="Lock the app"
          hint="Fingerprint, or your phone’s PIN or pattern"
          value={settings.lock}
          onChange={(on) => void setLock(on)}
        />
        {lockProblem !== null && (
          <View style={styles.notice}>
            <Notice tone="warning" text={lockProblem} />
          </View>
        )}

        <Text accessibilityRole="header" style={styles.section}>
          Reminders
        </Text>
        <View style={styles.card}>
          <SwitchRow
            grouped
            testID="settings-due"
            label="Remind me on due dates"
            value={settings.due}
            onChange={(on) => void setDue(on)}
          />
          <Pressable
            testID="settings-time"
            accessibilityRole="button"
            accessibilityLabel={`Reminder time, ${formatTime(settings.time)}`}
            onPress={pickTime}
            style={({ pressed }) => [styles.timeRow, pressed && styles.pressed]}
          >
            <Text style={styles.timeLabel}>Reminder time</Text>
            <Text style={styles.time}>{formatTime(settings.time)}</Text>
            <Icon name="forward" size={18} color={colors.muted} />
          </Pressable>
          <SwitchRow
            grouped
            testID="settings-weekly"
            label="Remind me every week to download Excel"
            value={settings.weekly}
            onChange={(on) => void setWeekly(on)}
          />
        </View>
        {blocked && (
          <View style={styles.notice}>
            <Notice tone="warning" text="Reminders are blocked in phone settings.">
              <AppButton
                testID="settings-open-phone"
                kind="outline"
                size="small"
                label="Open phone settings"
                onPress={() => void Linking.openSettings()}
              />
            </Notice>
          </View>
        )}

        <Text style={styles.version}>Version {Constants.expoConfig?.version}</Text>
      </View>
    </Screen>
  );
}

const text = { fontFamily: fonts.regular, includeFontPadding: false } as const;

const styles = StyleSheet.create({
  content: { paddingTop: space(7), paddingHorizontal: space(5), paddingBottom: space(5) },
  title: { ...text, fontFamily: fonts.bold, fontSize: 26, lineHeight: 32, color: colors.ink },
  section: {
    ...text,
    marginTop: 18,
    marginBottom: space(2),
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.text2,
  },
  card: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: colors.paper,
  },
  timeRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space(4),
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.lineRow,
  },
  pressed: { backgroundColor: colors.track },
  timeLabel: { ...text, flex: 1, fontSize: 16, lineHeight: 20, color: colors.ink },
  time: { ...text, fontFamily: fonts.amount, fontSize: 17, lineHeight: 22, color: colors.ink },
  notice: { marginTop: space(2) },
  version: { ...text, marginTop: 18, fontSize: 13, lineHeight: 18, color: colors.muted },
});
