import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, ToastAndroid, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { getSetting, listPeople, replaceAllData } from '@/db/repo';
import { formatDate, todayLocal } from '@/domain/dates';
import { parseBackup, type ParseResult, type Problem } from '@/excel/parse';
import { pickExcel } from '@/platform/files';
import { syncAllReminders } from '@/platform/notifications';
import AmountText from '@/ui/AmountText';
import AppButton from '@/ui/AppButton';
import Icon from '@/ui/Icon';
import Notice from '@/ui/Notice';
import Screen from '@/ui/Screen';
import { colors, fonts, space } from '@/ui/theme';
import { afterPaint, useBusy } from '@/ui/useBusy';

/** What is on the phone before the restore. */
interface Phone {
  firstRun: boolean;
  people: number;
  entries: number;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function problemText({ sheet, row, message }: Problem): string {
  if (sheet === 'File') return message;
  return row === null ? `Sheet ${sheet}: ${message}` : `Sheet ${sheet}, row ${row}: ${message}`;
}

const UNREADABLE: ParseResult = {
  ok: false,
  problems: [
    {
      sheet: 'File',
      row: null,
      message: 'The phone could not open this file. Save it on the phone first, then try again.',
    },
  ],
};

/** Opens the phone's file picker, shows what the file holds, then restores it. */
export default function RestoreScreen() {
  const { db, changed } = useDb();
  const { busy, run } = useBusy();
  const [phone, setPhone] = useState<Phone>();
  const [file, setFile] = useState<{ name: string | null; result: ParseResult }>();
  const [failed, setFailed] = useState(false);

  const choose = () =>
    run(async () => {
      setFailed(false);
      let picked: Awaited<ReturnType<typeof pickExcel>>;
      try {
        picked = await pickExcel();
      } catch {
        setFile({ name: null, result: UNREADABLE });
        return;
      }
      if (picked) {
        await afterPaint();
        setFile({ name: picked.name, result: parseBackup(picked.bytes, todayLocal()) });
      } else if (!file) {
        router.back();
      }
    });

  // The owner has already asked for a file on the screen before this one.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void choose();
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const people = await listPeople(db);
      const loaded = {
        firstRun: (await getSetting(db, 'first_run_done')) !== '1',
        people: people.length,
        entries: people.reduce((sum, person) => sum + person.entryCount, 0),
      };
      if (active) setPhone(loaded);
    };
    void load();
    return () => {
      active = false;
    };
  }, [db]);

  const result = file?.result;

  const restore = () =>
    run(async () => {
      if (!result?.ok || !phone) return;
      setFailed(false);
      await afterPaint();
      try {
        await replaceAllData(db, result.data);
      } catch {
        setFailed(true);
        return;
      }
      changed();
      await syncAllReminders(db);
      if (phone.firstRun) {
        router.dismissAll();
        router.replace('/onboarding/reminders');
      } else {
        ToastAndroid.show('Data restored.', ToastAndroid.LONG);
        router.dismissTo('/(tabs)');
      }
      return 'closed';
    });

  const startNew = () => {
    router.dismissAll();
    router.navigate('/onboarding/reminders');
  };

  // The app keeps its place while the phone's picker is on top of it.
  if (!file || !phone) {
    return (
      <Screen>
        <View style={styles.waiting}>
          <ActivityIndicator size="large" color={colors.ink} />
          <Text style={styles.small}>Opening your Excel file…</Text>
        </View>
      </Screen>
    );
  }

  const savedOn = result?.ok ? formatDate(todayLocal(new Date(result.info.savedAt))) : '';
  return (
    <Screen
      scroll
      padded={false}
      footer={
        <View style={styles.buttons}>
          {/* Beside the button, so that it is seen without scrolling. */}
          {result?.ok && phone.people > 0 && (
            <Notice
              testID="restore-warning"
              tone="warning"
              text={`This replaces what is on the phone now: ${count(phone.people, 'person', 'people')}, ${count(phone.entries, 'entry', 'entries')}.`}
            />
          )}
          {failed && (
            <Notice
              tone="warning"
              text="The data could not be restored. Nothing on the phone was changed."
            />
          )}
          {result?.ok && (
            <AppButton
              testID="restore-confirm"
              size="large"
              label={busy ? 'Please wait…' : 'Restore this data'}
              disabled={busy}
              onPress={() => void restore()}
            />
          )}
          <AppButton
            testID="restore-choose"
            kind={result?.ok ? 'outline' : 'primary'}
            size={result?.ok ? 'compact' : 'large'}
            label={busy && !result?.ok ? 'Please wait…' : 'Choose another file'}
            disabled={busy}
            onPress={() => void choose()}
          />
          {phone.firstRun ? (
            <AppButton
              testID="restore-start-new"
              kind="text"
              label="Start new"
              disabled={busy}
              onPress={startNew}
            />
          ) : (
            <AppButton
              testID="restore-cancel"
              kind="text"
              label="Cancel"
              disabled={busy}
              onPress={() => router.back()}
            />
          )}
        </View>
      }
    >
      <View style={styles.content}>
        <Text style={styles.app}>Vishwa</Text>
        <Text accessibilityRole="header" style={styles.title}>
          Get your data back
        </Text>
        <Text style={styles.intro}>
          {result?.ok
            ? 'We checked your Excel file. This is what is inside.'
            : 'Nothing on the phone was changed.'}
        </Text>

        <View style={styles.card}>
          {file.name !== null && (
            <View style={styles.file}>
              <View style={[styles.fileIcon, !result?.ok && styles.fileIconBad]}>
                <Icon
                  name="file"
                  size={24}
                  color={result?.ok ? colors.paid : colors.chipLateText}
                />
              </View>
              <View style={styles.fileWords}>
                <Text style={styles.fileName}>{file.name}</Text>
                {result?.ok && <Text style={styles.small}>Saved on {savedOn}</Text>}
              </View>
            </View>
          )}
          {result?.ok ? (
            <>
              <View style={styles.row}>
                <Text style={styles.rowLabel}>People</Text>
                <AmountText
                  testID="restore-people"
                  size={18}
                  symbol={false}
                  value={result.info.peopleCount}
                />
              </View>
              <View style={[styles.row, styles.ruled]}>
                <Text style={styles.rowLabel}>Entries</Text>
                <AmountText
                  testID="restore-entries"
                  size={18}
                  symbol={false}
                  value={result.info.entryCount}
                />
              </View>
              <View style={[styles.row, styles.ruled]}>
                <Text style={styles.rowLabel}>Balance to collect</Text>
                <AmountText
                  testID="restore-balance"
                  size={18}
                  color={colors.toPay}
                  value={result.info.balance}
                />
              </View>
              <View style={styles.good}>
                <Icon name="check" size={20} color={colors.paid} />
                <Text style={styles.goodText}>File is good. The app can read it.</Text>
              </View>
            </>
          ) : (
            <View style={styles.problems}>
              <Text accessibilityLiveRegion="polite" style={styles.badTitle}>
                This file cannot be used.
              </Text>
              {result?.problems.map((problem, index) => (
                <Text
                  key={index}
                  testID={index === 0 ? 'restore-problem' : undefined}
                  style={styles.problem}
                >
                  {problemText(problem)}
                </Text>
              ))}
            </View>
          )}
        </View>

        {result?.ok && (
          <Text style={styles.note}>
            This file has your data up to {savedOn}. Entries you added after that date are not in it.
            You must add them again.
          </Text>
        )}
      </View>
    </Screen>
  );
}

const text = {
  fontFamily: fonts.regular,
  color: colors.ink,
  includeFontPadding: false,
} as const;

const styles = StyleSheet.create({
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space(3) },
  content: { gap: 14, paddingTop: space(7), paddingHorizontal: space(5), paddingBottom: space(3) },
  app: { ...text, fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.text2 },
  title: { ...text, marginTop: -4, fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  intro: { ...text, marginTop: -8, fontSize: 15, lineHeight: 22, color: colors.text2 },

  card: {
    overflow: 'hidden',
    marginTop: space(1),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderBottomWidth: 1,
    borderBottomColor: colors.lineRow,
  },
  fileIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.paidTint,
  },
  fileIconBad: { backgroundColor: colors.chipLateBg },
  fileWords: { flex: 1, gap: 2 },
  fileName: { ...text, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  small: { ...text, fontSize: 13, lineHeight: 18, color: colors.muted },
  row: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingHorizontal: space(4),
  },
  ruled: { borderTopWidth: 1, borderTopColor: colors.lineRow },
  rowLabel: { ...text, flexShrink: 1, fontSize: 15, lineHeight: 20 },
  good: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: space(3),
    paddingHorizontal: space(4),
    backgroundColor: colors.paidTint,
  },
  goodText: { ...text, flex: 1, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  problems: { gap: space(2), padding: space(4) },
  badTitle: {
    ...text,
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.chipLateText,
  },
  problem: { ...text, fontSize: 15, lineHeight: 22 },

  note: { ...text, fontSize: 14, lineHeight: 20, color: colors.text2 },
  buttons: { gap: 10 },
});
