import { StyleSheet, View } from 'react-native';

import { colors } from './theme';

interface Props {
  /** Part of the money given that has come back, 0 to 1. */
  fraction: number;
  /** For a bar on an ink ground. */
  dark?: boolean;
}

export default function ProgressBar({ fraction, dark = false }: Props) {
  const part = Number.isNaN(fraction) ? 0 : Math.min(1, Math.max(0, fraction));
  // Never says 100 percent while something is still to be paid.
  const percent = part === 1 ? 100 : Math.min(99, Math.round(part * 100));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${percent} percent of the money given has come back`}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={[styles.track, dark && styles.trackDark]}
    >
      <View style={[styles.fill, dark && styles.fillDark, { width: `${part * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.track },
  trackDark: { height: 10, borderRadius: 5, backgroundColor: colors.trackDark },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.paid },
  fillDark: { borderRadius: 5, backgroundColor: colors.teal },
});
