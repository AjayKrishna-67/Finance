import { StyleSheet, Text } from 'react-native';

import { formatAmount, formatRupees } from '@/domain/money';

import { colors, fonts } from './theme';

interface Props {
  value: number;
  size?: number;
  color?: string;
  /** Show the rupee sign. */
  symbol?: boolean;
  testID?: string;
}

/** The longest text that fits the summary card at full size: "₹99,99,99,999". */
const FULL_SIZE_LENGTH = 13;

export default function AmountText({
  value,
  size = 19,
  color = colors.ink,
  symbol = true,
  testID,
}: Props) {
  const text = symbol ? formatRupees(value) : formatAmount(value);
  const fontSize = Math.floor(size * Math.min(1, FULL_SIZE_LENGTH / text.length));
  return (
    <Text
      testID={testID}
      // Headline amounts are large already and would leave the card.
      maxFontSizeMultiplier={size >= 30 ? 1.2 : undefined}
      style={[styles.amount, { fontSize, lineHeight: Math.round(size * 1.1) + 1, color }]}
    >
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  amount: {
    fontFamily: fonts.amount,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
});
