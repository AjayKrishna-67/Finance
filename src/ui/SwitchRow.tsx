import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from './theme';
import { ToggleTrack } from './Toggle';

interface Props {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  /** Leave out the card around the row, for a row inside a card. */
  grouped?: boolean;
  disabled?: boolean;
  testID?: string;
}

/** A setting with its switch. A tap anywhere on the row changes it. */
export default function SwitchRow({
  label,
  hint,
  value,
  onChange,
  grouped = false,
  disabled = false,
  testID,
}: Props) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={({ pressed }) => [
        styles.row,
        !grouped && styles.card,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.words}>
        <Text style={[styles.label, hint !== undefined && styles.labelWithHint]}>{label}</Text>
        {hint !== undefined && <Text style={styles.hint}>{hint}</Text>}
      </View>
      <ToggleTrack value={value} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(2),
    paddingLeft: space(4),
    paddingRight: space(3),
    backgroundColor: colors.paper,
  },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
  pressed: { backgroundColor: colors.track },
  disabled: { opacity: 0.45 },
  words: { flex: 1 },
  label: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 20,
    color: colors.ink,
    includeFontPadding: false,
  },
  labelWithHint: { fontFamily: fonts.semibold },
  hint: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    includeFontPadding: false,
  },
});
