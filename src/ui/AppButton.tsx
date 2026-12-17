import { Pressable, StyleSheet, Text } from 'react-native';

import Icon, { type IconName } from './Icon';
import { colors, fonts, space } from './theme';

interface Props {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'outline' | 'text';
  /**
   * `large` is the one main button at the bottom of a screen. `small` sits
   * under a medium button. `pill` sits beside a heading.
   */
  size?: 'large' | 'medium' | 'compact' | 'small' | 'pill';
  /** An outline button with a pale edge, for a second choice. */
  quiet?: boolean;
  /** For an outline or text button on an ink ground. */
  dark?: boolean;
  icon?: IconName;
  disabled?: boolean;
  testID?: string;
}

export default function AppButton({
  label,
  onPress,
  kind = 'primary',
  size = 'medium',
  quiet = false,
  dark = false,
  icon,
  disabled = false,
  testID,
}: Props) {
  const isText = kind === 'text';
  const color =
    kind === 'primary' || dark ? colors.paper : isText ? colors.text2 : colors.ink;
  const fontSize = isText ? (dark ? 16 : 15) : FONT_SIZE[size];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        isText ? styles.text : styles[size],
        kind === 'primary' && styles.primary,
        kind === 'primary' && pressed && styles.primaryPressed,
        kind === 'outline' && { borderColor: color },
        kind === 'outline' && quiet && styles.quiet,
        kind === 'outline' && pressed && (dark ? styles.pressedDark : styles.pressed),
        isText && pressed && styles.textPressed,
        disabled && styles.disabled,
      ]}
    >
      {icon && <Icon name={icon} size={fontSize >= 16 ? 20 : 18} color={color} />}
      <Text style={[styles.label, { fontSize, color }, isText && styles.underline]}>{label}</Text>
    </Pressable>
  );
}

const FONT_SIZE = { large: 17, medium: 16, compact: 16, small: 15, pill: 15 };

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
    paddingHorizontal: space(4),
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  large: { minHeight: 56, borderRadius: 14 },
  medium: { minHeight: 52, borderRadius: 14 },
  compact: { minHeight: 48, borderRadius: 14 },
  small: { minHeight: 44, borderRadius: 12 },
  pill: { minHeight: 44, borderRadius: 22 },
  text: { minHeight: 44 },
  primary: { backgroundColor: colors.ink, borderColor: colors.ink },
  primaryPressed: { backgroundColor: colors.inkPressed, borderColor: colors.inkPressed },
  quiet: { backgroundColor: colors.paper, borderColor: colors.lineChip },
  pressed: { backgroundColor: colors.track },
  pressedDark: { backgroundColor: colors.inkPressed },
  textPressed: { opacity: 0.6 },
  disabled: { opacity: 0.45 },
  label: {
    flexShrink: 1,
    fontFamily: fonts.semibold,
    textAlign: 'center',
    includeFontPadding: false,
  },
  underline: { textDecorationLine: 'underline' },
});
