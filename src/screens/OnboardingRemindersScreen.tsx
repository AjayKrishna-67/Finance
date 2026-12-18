import { router } from 'expo-router';

import { useDb } from '@/db/DbProvider';
import { askPermission, syncAllReminders } from '@/platform/notifications';
import OnboardingPage, { StepIcon } from '@/screens/OnboardingPage';
import AppButton from '@/ui/AppButton';
import Icon from '@/ui/Icon';
import { useBusy } from '@/ui/useBusy';

/** First run: why the app wants to send reminders, then the phone's own question. */
export default function OnboardingRemindersScreen() {
  const { db } = useDb();
  const { busy, run } = useBusy();

  const next = () => router.navigate('/onboarding/lock');

  const allow = () =>
    run(async () => {
      // Reminders can also be allowed later, so nothing here may stop the first run.
      const allowed = await askPermission().catch(() => false);
      if (allowed) await syncAllReminders(db);
      next();
    });

  return (
    <OnboardingPage
      mark={
        <StepIcon>
          <Icon name="calendar" size={36} />
        </StepIcon>
      }
      title="Reminders"
      text="Vishwa can remind you on the day money is due, and every week to download your Excel file. Your phone will ask if you allow it."
      footer={
        <>
          <AppButton
            testID="onb-allow"
            size="large"
            label="Allow reminders"
            disabled={busy}
            onPress={() => void allow()}
          />
          <AppButton
            testID="onb-skip"
            kind="text"
            label="Not now"
            disabled={busy}
            onPress={next}
          />
        </>
      }
    />
  );
}
