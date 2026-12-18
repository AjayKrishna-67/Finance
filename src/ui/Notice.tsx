import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from './theme';

interface Props {
  text: string;
  /** `good` for something that worked, `warning` for something to know or to fix. */
  tone: 'good' | 'warning';
  /** A button that helps, under the text. */
  children?: ReactNode;
  testID?: string;
}

/** A short message on the screen. A screen reader speaks it when it appears. */
export default function Notice({ text, tone, children, testID }: Props) {
  return (
    <View style={[styles.box, tone === 'good' ? styles.good : styles.warning]}>
      <Text
        testID={testID}
        accessibilityLiveRegion="polite"
        style={[styles.text, tone === 'warning' && styles.warningText]}
      >
        {text}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space(2), paddingVertical: space(3), paddingHorizontal: space(4), borderRadius: 12 },
  good: { backgroundColor: colors.paidTint },
  warning: { backgroundColor: colors.chipLateBg },
  text: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
    includeFontPadding: false,
  },
  warningText: { color: colors.chipLateText },
});
