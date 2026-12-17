import { StyleSheet, Text, View } from 'react-native';

import { statusLabel, type DueStatus } from '@/domain/status';

import { colors, fonts } from './theme';

/** When a person's money is due. Shows nothing for a person with no due date. */
export default function StatusBadge({ status }: { status: DueStatus }) {
  const label = statusLabel(status);
  switch (status.kind) {
    case 'none':
      return null;
    case 'upcoming':
      return <Text style={styles.plain}>{label}</Text>;
    case 'late':
      return (
        <View style={[styles.pill, styles.late]}>
          <Text style={[styles.label, styles.lateLabel]}>{label}</Text>
        </View>
      );
    case 'today':
      return (
        <View style={[styles.pill, styles.today]}>
          <Text style={[styles.label, styles.todayLabel]}>{label}</Text>
        </View>
      );
    case 'settled':
      return (
        <View style={styles.stamp}>
          <Text style={[styles.label, styles.stampLabel]}>{label}</Text>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  plain: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    includeFontPadding: false,
  },
  pill: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  late: { backgroundColor: colors.chipLateBg },
  today: { backgroundColor: colors.chipDueBg },
  stamp: {
    paddingVertical: 1,
    paddingHorizontal: 8,
    borderWidth: 1.5,
    borderColor: colors.paid,
    borderRadius: 4,
    transform: [{ rotate: '-4deg' }],
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
  },
  lateLabel: { color: colors.chipLateText },
  todayLabel: { color: colors.chipDueText },
  stampLabel: { fontFamily: fonts.bold, letterSpacing: 0.5, color: colors.paid },
});
