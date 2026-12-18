import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { setSetting } from '@/db/repo';
import { turnOnLock } from '@/platform/turnOnLock';
import OnboardingPage, { StepIcon } from '@/screens/OnboardingPage';
import { showSaveFailed } from '@/screens/saveFailed';
import AppButton from '@/ui/AppButton';
import Icon from '@/ui/Icon';
import Notice from '@/ui/Notice';
import { space } from '@/ui/theme';
import { useBusy } from '@/ui/useBusy';

/** First run, last step: the offer to lock the app. Then Home opens. */
export default function OnboardingLockScreen() {
  const { db, changed } = useDb();
  const { busy, run } = useBusy();
  const [problem, setProblem] = useState<string | null>(null);

  const finish = (withLock: boolean) =>
    run(async () => {
      setProblem(null);
      try {
        const refused = withLock ? await turnOnLock(db) : null;
        if (refused !== null) {
          setProblem(refused);
          return;
        }
        await setSetting(db, 'first_run_done', '1');
      } catch (error) {
        showSaveFailed(error);
        return;
      }
      changed();
      // Home becomes the only screen, so that the back button leaves the app.
      router.dismissAll();
      router.replace('/(tabs)');
      return 'closed';
    });

  return (
    <OnboardingPage
      mark={
        <StepIcon>
          <Icon name="fingerprint" size={46} />
        </StepIcon>
      }
      title="App lock"
      text="Only you can open Vishwa, with your fingerprint or your phone’s PIN or pattern. You can change this later in Settings."
      footer={
        <>
          <AppButton
            testID="onb-lock-on"
            size="large"
            label="Turn on app lock"
            disabled={busy}
            onPress={() => void finish(true)}
          />
          <AppButton
            testID="onb-lock-skip"
            kind="text"
            label="Not now"
            disabled={busy}
            onPress={() => void finish(false)}
          />
        </>
      }
    >
      {problem !== null && (
        <View style={styles.problem}>
          <Notice tone="warning" text={problem} />
        </View>
      )}
    </OnboardingPage>
  );
}

const styles = StyleSheet.create({
  problem: { alignSelf: 'stretch', marginTop: space(6) },
});
