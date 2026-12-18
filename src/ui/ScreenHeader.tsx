import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import Icon, { type IconName } from './Icon';
import { colors, fonts, space } from './theme';

interface HeaderButtonProps {
  icon: IconName;
  /** Spoken by a screen reader, because the button shows only an icon. */
  label: string;
  onPress: () => void;
  testID?: string;
}

export function HeaderButton({ icon, label, onPress, testID }: HeaderButtonProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon name={icon} size={24} />
    </Pressable>
  );
}

interface Props {
  title?: string;
  subtitle?: string;
  /** The button on the left, which leaves the screen. */
  left: ReactNode;
  right?: ReactNode;
}

/** The top of a screen that opens above the tabs. Put it in a Screen without padding. */
export default function ScreenHeader({ title, subtitle, left, right }: Props) {
  return (
    <View style={styles.header}>
      {left}
      <View style={styles.words}>
        {title !== undefined && (
          <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>
            {title}
          </Text>
        )}
        {Boolean(subtitle) && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    paddingTop: space(3),
    paddingHorizontal: space(2),
  },
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  pressed: { backgroundColor: colors.track },
  words: { flex: 1 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 26,
    color: colors.ink,
    includeFontPadding: false,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    includeFontPadding: false,
  },
});
