import { StyleSheet, Text } from 'react-native';

import Screen from '@/ui/Screen';
import ScreenHeader, { HeaderButton } from '@/ui/ScreenHeader';
import { colors, fonts, space } from '@/ui/theme';

import { goBack } from './navigation';

/** Shown for a person or an entry that was deleted, for example from an old reminder. */
export default function MissingScreen({ message }: { message: string }) {
  return (
    <Screen padded={false}>
      <ScreenHeader left={<HeaderButton icon="back" label="Back" onPress={goBack} />} />
      <Text style={styles.message}>{message}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  message: {
    padding: space(5),
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text2,
    includeFontPadding: false,
  },
});
