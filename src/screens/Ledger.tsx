import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { formatDate } from '@/domain/dates';
import { runningBalance } from '@/domain/ledger';
import { formatAmount, formatRupees } from '@/domain/money';
import type { Entry } from '@/domain/types';
import AmountText from '@/ui/AmountText';
import { colors, fonts, space } from '@/ui/theme';

import { MODE_NAMES } from './modes';

/** The side margins of the screen and the edges of the table. */
const OUTSIDE = 2 * space(5) + 2;

const FULL_SIZE = 16;

// The widest digit and the comma of the amount font, as parts of its size.
const DIGIT = 0.52;
const COMMA = 0.21;

// Room for an amount: the narrowest column, "Given", without its padding.
const COLUMN = 0.22;
const CELL_PADDING = { paddingLeft: 2, paddingRight: 8 };

const HEADING_SIZE = 13;

// The widest heading, "Balance", in the semibold font, as a part of its size,
// and the room for it: its column without the padding.
const BALANCE_HEADING = 3.39;
const BALANCE_COLUMN = 0.25;
const BALANCE_PADDING = { paddingLeft: 2, paddingRight: 14 };

/** The size of the headings, so that "Balance" stays on one line with large text. */
function headingSize(windowWidth: number, fontScale: number): number {
  const room =
    (windowWidth - OUTSIDE) * BALANCE_COLUMN -
    BALANCE_PADDING.paddingLeft -
    BALANCE_PADDING.paddingRight;
  return Math.max(1, Math.min(HEADING_SIZE, Math.floor(room / (BALANCE_HEADING * fontScale))));
}

/**
 * One size for all amounts of the table, so that the longest one stays on one
 * line: on a narrow phone, with crores, or with large text set on the phone.
 */
function amountSize(amounts: number[], windowWidth: number, fontScale: number): number {
  const widest = Math.max(
    ...amounts.map((amount) =>
      [...formatAmount(amount)].reduce((sum, char) => sum + (char === ',' ? COMMA : DIGIT), 0),
    ),
  );
  const room =
    (windowWidth - OUTSIDE) * COLUMN - CELL_PADDING.paddingLeft - CELL_PADDING.paddingRight;
  return Math.max(1, Math.min(FULL_SIZE, Math.floor(room / (widest * fontScale))));
}

/** A person's entries as a passbook, newest first. A tap on a row opens the entry. */
export default function Ledger({ entries }: { entries: Entry[] }) {
  const { width, fontScale } = useWindowDimensions();
  const rows = runningBalance(entries).reverse();
  const size = amountSize(
    rows.flatMap((row) => [row.entry.amount, row.balance]),
    width,
    fontScale,
  );
  const heading = [styles.heading, { fontSize: headingSize(width, fontScale) }];

  return (
    <View style={styles.table}>
      <View style={styles.header}>
        <View style={styles.date}>
          <Text style={heading}>Date</Text>
        </View>
        <View style={styles.amount}>
          <Text style={heading}>Given</Text>
        </View>
        <View style={styles.amount}>
          <Text style={heading}>Paid</Text>
        </View>
        <View style={styles.balance}>
          <Text style={heading}>Balance</Text>
        </View>
      </View>
      {rows.map(({ entry, balance }, index) => (
        <Pressable
          key={entry.id}
          testID={`entry-row-${index}`}
          accessibilityRole="button"
          accessibilityLabel={[
            formatDate(entry.date),
            MODE_NAMES[entry.mode],
            `${entry.type === 'given' ? 'Given' : 'Paid'} ${formatRupees(entry.amount)}`,
            `Balance ${formatRupees(balance)}`,
          ].join(', ')}
          accessibilityHint="Opens the entry to change or delete it"
          onPress={() => router.navigate({ pathname: '/entry/[id]', params: { id: entry.id } })}
          style={({ pressed }) => [
            styles.row,
            index < rows.length - 1 && styles.rowLine,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.date}>
            <Text style={styles.day}>{formatDate(entry.date)}</Text>
            <Text style={styles.mode}>{MODE_NAMES[entry.mode]}</Text>
          </View>
          <View style={styles.amount}>
            {entry.type === 'given' && (
              <AmountText testID="entry-given" symbol={false} value={entry.amount} size={size} />
            )}
          </View>
          <View style={styles.amount}>
            {entry.type === 'paid' && (
              <AmountText
                testID="entry-paid"
                symbol={false}
                value={entry.amount}
                size={size}
                color={colors.paid}
              />
            )}
          </View>
          <View style={styles.balance}>
            <AmountText testID="entry-balance" symbol={false} value={balance} size={size} />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: {
    borderWidth: 1,
    borderColor: colors.ledgerBlue,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.paper,
  },
  header: { flexDirection: 'row', borderBottomWidth: 1.5, borderBottomColor: colors.ink },
  heading: {
    paddingVertical: 9,
    fontFamily: fonts.semibold,
    lineHeight: 18,
    color: colors.text2,
    includeFontPadding: false,
  },
  row: { minHeight: 49, flexDirection: 'row' },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.ledgerBlue },
  pressed: { backgroundColor: colors.track },
  date: {
    width: '31%',
    justifyContent: 'center',
    paddingLeft: 14,
    borderRightWidth: 1,
    borderRightColor: colors.ledgerRed,
  },
  amount: {
    width: `${COLUMN * 100}%`,
    alignItems: 'flex-end',
    justifyContent: 'center',
    ...CELL_PADDING,
  },
  balance: {
    width: `${BALANCE_COLUMN * 100}%`,
    alignItems: 'flex-end',
    justifyContent: 'center',
    ...BALANCE_PADDING,
  },
  day: {
    paddingTop: 6,
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
    includeFontPadding: false,
  },
  mode: {
    paddingBottom: 6,
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
    includeFontPadding: false,
  },
});
