import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Screen from '@/ui/Screen';
import { colors, fonts, space } from '@/ui/theme';

interface Props {
  /** The logo, or the icon of this step. */
  mark: ReactNode;
  title: string;
  text: string;
  /** Messages under the text. */
  children?: ReactNode;
  /** The buttons. */
  footer: ReactNode;
}

/** One step of the first run: a mark, a few words, and the buttons below. */
export default function OnboardingPage({ mark, title, text, children, footer }: Props) {
  return (
    <Screen scroll footer={<View style={styles.footer}>{footer}</View>}>
      <View style={styles.content}>
        {mark}
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.text}>{text}</Text>
        {children}
      </View>
    </Screen>
  );
}

/** The icon of a step, on a paper disc like the one of the lock. */
export function StepIcon({ children }: { children: ReactNode }) {
  return <View style={styles.disc}>{children}</View>;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  disc: {
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 44,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  title: {
    marginTop: space(5),
    fontFamily: fonts.bold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.ink,
    textAlign: 'center',
    includeFontPadding: false,
  },
  text: {
    maxWidth: 320,
    marginTop: space(2),
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 24,
    color: colors.text2,
    textAlign: 'center',
    includeFontPadding: false,
  },
  footer: { gap: 10 },
});
