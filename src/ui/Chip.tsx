import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space } from './theme';

interface Props {
  label: string;
  selected?: boolean;
  /** Without it the chip is a small note, not a button. */
  onPress?: () => void;
  /** Squarer, and shares the width of its row equally with its neighbours. */
  block?: boolean;
  testID?: string;
}

export default function Chip({ label, selected = false, onPress, block = false, testID }: Props) {
  if (!onPress) {
    return (
      <View style={styles.note}>
        <Text testID={testID} style={styles.noteLabel}>
          {label}
        </Text>
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        block && styles.block,
        pressed && styles.pressed,
        selected && styles.selected,
        selected && pressed && styles.selectedPressed,
      ]}
    >
      <Text style={[styles.label, block && styles.blockLabel, selected && styles.selectedLabel]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.lineChip,
    backgroundColor: colors.paper,
  },
  block: { flex: 1, minHeight: 48, paddingHorizontal: space(2), borderRadius: 12 },
  pressed: { backgroundColor: colors.track },
  selected: { backgroundColor: colors.ink, borderColor: colors.ink },
  selectedPressed: { backgroundColor: colors.inkPressed, borderColor: colors.inkPressed },
  label: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.ink,
    includeFontPadding: false,
  },
  blockLabel: { fontSize: 16 },
  selectedLabel: { fontFamily: fonts.semibold, color: colors.paper },
  note: {
    alignSelf: 'flex-start',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: colors.chipDueBg,
  },
  noteLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.chipDueText,
    includeFontPadding: false,
  },
});
