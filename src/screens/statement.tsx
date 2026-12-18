import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { getSetting } from '@/db/repo';
import { downloadStatement, shareLastFile } from '@/platform/files';
import AppButton from '@/ui/AppButton';
import Notice from '@/ui/Notice';
import { space } from '@/ui/theme';
import { afterPaint, useBusy } from '@/ui/useBusy';

type Outcome = { fileName: string } | { problem: string };

const PROBLEMS = {
  cancelled: 'You did not choose a folder. The file is not downloaded.',
  failed: 'The file could not be downloaded. Try again.',
  send: 'The file could not be sent. Download it again, then send it.',
};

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

/** Downloading one person's Excel file and sending it. */
export function useStatement(personId: string) {
  const { db, version } = useDb();
  const { busy, run } = useBusy();
  const [last, setLast] = useState<{ outcome: Outcome; version: number } | null>(null);

  const show = (outcome: Outcome) => setLast({ outcome, version });

  return {
    busy,
    // After a change the file is out of date, so it is not offered any more.
    outcome: last?.version === version ? last.outcome : null,
    download: () =>
      run(async () => {
        setLast(null);
        const folder = await getSetting(db, 'backup_folder_uri');
        if (folder === null && !(await askForFolder())) return;
        await afterPaint();
        const result = await downloadStatement(db, personId, new Date());
        show(result.ok ? { fileName: result.fileName } : { problem: PROBLEMS[result.reason] });
      }),
    send: (fileName: string) =>
      run(async () => {
        // Always by name: without it the full file with everybody would be sent.
        const sent = await shareLastFile(db, fileName);
        if (!sent) show({ problem: PROBLEMS.send });
      }),
  };
}

type Statement = ReturnType<typeof useStatement>;

export function StatementButton({ statement }: { statement: Statement }) {
  return (
    <View style={styles.button}>
      <AppButton
        testID="person-excel"
        kind="outline"
        quiet
        size="pill"
        icon="download"
        label={statement.busy ? 'Please wait…' : 'This person’s Excel'}
        disabled={statement.busy}
        onPress={() => void statement.download()}
      />
    </View>
  );
}

/** What became of the file, with a button to send it. */
export function StatementNotice({ statement }: { statement: Statement }) {
  const { outcome, busy, send } = statement;
  if (!outcome) return null;
  return (
    <View style={styles.notice}>
      {'problem' in outcome ? (
        <Notice testID="person-excel-message" tone="warning" text={outcome.problem} />
      ) : (
        <Notice
          testID="person-excel-message"
          tone="good"
          text={`Excel downloaded: ${outcome.fileName}`}
        >
          <AppButton
            testID="person-excel-send"
            kind="outline"
            size="small"
            quiet
            icon="share"
            label="Send file"
            disabled={busy}
            onPress={() => void send(outcome.fileName)}
          />
        </Notice>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { flexShrink: 1 },
  notice: { marginBottom: space(3) },
});
