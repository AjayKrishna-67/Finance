import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import Icon from './Icon';
import { colors, fonts, space } from './theme';

interface Props
  extends Omit<TextInputProps, 'style' | 'value' | 'onChangeText' | 'placeholderTextColor'> {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  /**
   * `amount` is the large rupee input. `search` has a magnifier and no visible
   * label; the label is still spoken by a screen reader.
   */
  variant?: 'text' | 'amount' | 'search';
  error?: string | null;
  errorTestID?: string;
}

/**
 * An Excel cell holds at most 32,767 characters. One longer name or note would
 * make every later download fail, so typing stops well before that.
 */
const MAX_LENGTH = 10000;

/** A labelled input. Takes every other TextInput prop too. */
export default function Field({
  label,
  variant = 'text',
  error,
  errorTestID,
  onFocus,
  onBlur,
  ...input
}: Props) {
  const [focused, setFocused] = useState(false);
  const isAmount = variant === 'amount';
  return (
    <View style={styles.field}>
      {variant !== 'search' && <Text style={styles.label}>{label}</Text>}
      <View
        style={[
          styles.box,
          styles[variant],
          focused && styles.focused,
          Boolean(error) && styles.wrong,
        ]}
      >
        {variant === 'search' && <Icon name="search" color={colors.muted} />}
        {isAmount && <Text style={styles.rupee}>₹</Text>}
        <TextInput
          accessibilityLabel={label}
          keyboardType={isAmount ? 'number-pad' : 'default'}
          returnKeyType={variant === 'search' ? 'search' : undefined}
          maxFontSizeMultiplier={isAmount ? 1.2 : undefined}
          selectionColor={colors.paid}
          maxLength={MAX_LENGTH}
          {...input}
          placeholderTextColor={colors.muted}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[styles.input, isAmount && styles.amountInput]}
        />
      </View>
      {Boolean(error) && (
        <Text testID={errorTestID} accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text2,
    includeFontPadding: false,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.lineField,
    borderRadius: 12,
    backgroundColor: colors.paper,
  },
  text: { minHeight: 52 },
  search: { minHeight: 48 },
  amount: {
    minHeight: 72,
    gap: space(2),
    paddingHorizontal: 18,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: 16,
  },
  focused: { borderColor: colors.ink },
  wrong: { borderColor: colors.toPay },
  rupee: {
    fontFamily: fonts.amount,
    fontSize: 34,
    color: colors.muted,
    includeFontPadding: false,
  },
  input: {
    flex: 1,
    alignSelf: 'stretch',
    padding: 0,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
    includeFontPadding: false,
  },
  amountInput: { fontFamily: fonts.amount, fontSize: 40, fontVariant: ['tabular-nums'] },
  error: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.toPay,
    includeFontPadding: false,
  },
});
