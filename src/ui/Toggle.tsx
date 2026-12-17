import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from './theme';

interface Props {
  /** Spoken by a screen reader. The words on screen stand beside the toggle. */
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

/** A switch on its own. Use SwitchRow when the whole row belongs to it. */
export default function Toggle({ label, value, onChange, disabled = false, testID }: Props) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={({ pressed }) => [styles.target, (pressed || disabled) && styles.faded]}
    >
      <ToggleTrack value={value} />
    </Pressable>
  );
}

/** Only the drawing, for a parent that handles the press. */
export function ToggleTrack({ value }: { value: boolean }) {
  return (
    <View style={[styles.track, value && styles.trackOn]}>
      <View style={styles.thumb} />
    </View>
  );
}

const styles = StyleSheet.create({
  target: { width: 54, height: 44, alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.6 },
  track: {
    width: 46,
    height: 26,
    padding: 3,
    borderRadius: 13,
    alignItems: 'flex-start',
    backgroundColor: colors.switchOff,
  },
  trackOn: { alignItems: 'flex-end', backgroundColor: colors.paid },
  thumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.paper },
});
