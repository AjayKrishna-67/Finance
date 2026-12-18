import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { getSetting, setSetting } from '@/db/repo';
import { daysBetween, formatDate, formatShortDate, todayLocal } from '@/domain/dates';
import { downloadBackup, shareLastFile } from '@/platform/files';
import { syncBackupReminder } from '@/platform/notifications';
import { showSaveFailed } from '@/screens/saveFailed';
import { useToday } from '@/screens/useToday';
import AppButton from '@/ui/AppButton';
import Chip from '@/ui/Chip';
import Notice from '@/ui/Notice';
import Screen from '@/ui/Screen';
import SwitchRow from '@/ui/SwitchRow';
import { colors, fonts, space } from '@/ui/theme';
import { afterPaint, useBusy } from '@/ui/useBusy';

interface Backup {
  /** The local date of the last download. */
  lastDate: string | null;
  weekly: boolean;
}

function lastDownload(lastDate: string | null, today: string): string {
  if (lastDate === null) return 'Not downloaded yet';
  const days = daysBetween(lastDate, today);
  const age = days <= 0 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`;
  return `Last download: ${formatDate(lastDate)} (${age})`;
}

/** Explains the phone's folder picker. True when the owner wants to go on. */
function askForFolder(): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      'Choose a folder for your Excel files.',
      'You can make a new folder named Vishwa.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Choose folder', onPress: () => resolve(true) },
      ],
    ),
  );
}

export default function BackupScreen() {
  const { db, version, changed } = useDb();
  const today = useToday();
  const { busy, run } = useBusy();
  const [making, setMaking] = useState(false);
  const [backup, setBackup] = useState<Backup>();
  const [message, setMessage] = useState<{ good: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const lastAt = await getSetting(db, 'last_backup_at');
      const loaded = {
        lastDate: lastAt === null ? null : todayLocal(new Date(lastAt)),
        weekly: (await getSetting(db, 'backup_reminder_on')) === '1',
      };
      if (active) setBackup(loaded);
    };
    void load();
    return () => {
      active = false;
    };
  }, [db, version]);

  // A message belongs to what was just done, so it goes when the tab is left.
  useFocusEffect(useCallback(() => () => setMessage(null), []));

  const download = () =>
    run(async () => {
      setMessage(null);
      const folder = await getSetting(db, 'backup_folder_uri');
      if (folder === null && !(await askForFolder())) return;
      setMaking(true);
      await afterPaint();
      const result = await downloadBackup(db, new Date());
      setMaking(false);
      if (result.ok) {
        setMessage({ good: true, text: `Excel downloaded: ${result.fileName}` });
      } else {
        setMessage({
          good: false,
          text:
            result.reason === 'cancelled'
              ? 'You did not choose a folder. The file is not downloaded.'
              : 'The file could not be downloaded. Try again.',
        });
      }
      changed();
    });

  const send = () =>
    run(async () => {
      setMessage(null);
      if (!(await shareLastFile(db))) {
        setMessage({
          good: false,
          text: 'The file could not be sent. Download it again, then send it.',
        });
      }
    });

  const setWeekly = async (on: boolean) => {
    setBackup((current) => current && { ...current, weekly: on });
    await setSetting(db, 'backup_reminder_on', on ? '1' : '0').catch(showSaveFailed);
    // Also after a failure, so that the screen shows what is really saved.
    changed();
    await syncBackupReminder(db);
  };

  const lastDate = backup?.lastDate ?? null;
  return (
    <Screen scroll padded={false} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.title}>
            Excel and backup
          </Text>
          <Text style={styles.intro}>
            Your data is only on this phone. The Excel file is your copy of it.
          </Text>
        </View>

        <View style={[styles.card, styles.firstCard]}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            Download Excel
          </Text>
          <Text style={styles.cardText}>
            One file with all people and all entries. Keep it to get your data back later.
          </Text>
          <AppButton
            testID="backup-download"
            icon="download"
            label={making ? 'Please wait…' : 'Download Excel'}
            disabled={busy || !backup}
            onPress={() => void download()}
          />
          {message && (
            <View style={styles.message}>
              <Notice
                testID="backup-message"
                tone={message.good ? 'good' : 'warning'}
                text={message.text}
              />
            </View>
          )}
          {backup && (
            <View style={styles.last}>
              <Chip testID="backup-last" label={lastDownload(backup.lastDate, today)} />
            </View>
          )}
          <AppButton
            testID="backup-share"
            kind="outline"
            size="small"
            quiet
            icon="share"
            label={lastDate === null ? 'Send file' : `Send file of ${formatShortDate(lastDate)}`}
            disabled={busy || lastDate === null}
            onPress={() => void send()}
          />
        </View>

        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            Get your data back
          </Text>
          <Text style={styles.cardText}>
            After you install the app again, or on a new phone, choose your Excel file.
          </Text>
          <AppButton
            testID="backup-restore"
            kind="outline"
            icon="upload"
            label="Choose Excel file"
            disabled={busy}
            onPress={() => router.navigate('/restore')}
          />
        </View>

        {backup && (
          <SwitchRow
            testID="backup-weekly"
            label="Remind me every week to download Excel"
            value={backup.weekly}
            onChange={(on) => void setWeekly(on)}
          />
        )}

        <Text style={styles.note}>
          Tap “Send file” to send it to yourself on WhatsApp or Google Drive. Then it is safe even if
          the phone is lost.
        </Text>
      </View>
    </Screen>
  );
}

const text = { fontFamily: fonts.regular, includeFontPadding: false } as const;

const styles = StyleSheet.create({
  content: { gap: space(3), paddingTop: space(7), paddingHorizontal: space(5), paddingBottom: space(5) },
  head: { gap: 6 },
  title: { ...text, fontFamily: fonts.bold, fontSize: 26, lineHeight: 32, color: colors.ink },
  intro: { ...text, fontSize: 15, lineHeight: 22, color: colors.text2 },
  card: {
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  firstCard: { marginTop: space(1) },
  cardTitle: { ...text, fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.ink },
  cardText: { ...text, marginTop: 6, marginBottom: 14, fontSize: 14, lineHeight: 20, color: colors.text2 },
  message: { marginTop: space(3) },
  last: { marginTop: space(3), marginBottom: space(2) },
  note: { ...text, marginTop: 2, fontSize: 14, lineHeight: 20, color: colors.text2 },
});
