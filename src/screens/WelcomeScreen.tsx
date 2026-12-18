import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import OnboardingPage from '@/screens/OnboardingPage';
import AppButton from '@/ui/AppButton';
import LogoMark from '@/ui/LogoMark';
import { colors, fonts } from '@/ui/theme';

/** The first screen after the app is installed. */
export default function WelcomeScreen() {
  return (
    <OnboardingPage
      mark={<LogoMark size={96} />}
      title="Vishwa"
      text="Keep track of money you give and get back."
      footer={
        <>
          {/* `navigate` opens one screen only, also for two fast taps. */}
          <AppButton
            testID="welcome-start"
            size="large"
            label="Start new"
            onPress={() => router.navigate('/onboarding/reminders')}
          />
          <AppButton
            testID="welcome-restore"
            kind="outline"
            size="large"
            icon="upload"
            label="Restore from Excel file"
            onPress={() => router.navigate('/restore')}
          />
          <Text style={styles.hint}>
            Used Vishwa before? Choose your Excel file to get your data back.
          </Text>
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  hint: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text2,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
