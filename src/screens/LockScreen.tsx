import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppButton from '@/ui/AppButton';
import Icon from '@/ui/Icon';
import LogoMark from '@/ui/LogoMark';
import { colors, fonts, space } from '@/ui/theme';

interface Props {
  /** Why the last try did not work. */
  message: string | null;
  onUnlock: () => void;
}

const SPINE_WIDTH = 26;

/** The closed cover of an account book: spine, stitches and a paper label. */
export default function LockScreen({ message, onUnlock }: Props) {
  const insets = useSafeAreaInsets();
  // On a short phone everything moves closer together, so that it fits.
  const short = useWindowDimensions().height < 720;
  return (
    <View style={styles.cover}>
      <View style={styles.spine} />
      <View
        style={[
          styles.stitches,
          { top: Math.max(space(4), insets.top + 4), bottom: Math.max(space(4), insets.bottom + 4) },
        ]}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top, paddingBottom: insets.bottom + (short ? 32 : 46) },
        ]}
      >
        <View style={[styles.label, { marginTop: short ? 56 : 138 }]}>
          <View style={styles.outerRule}>
            <View style={styles.innerRule}>
              <LogoMark size={68} />
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={styles.name}>
                Vishwa
              </Text>
              <Text style={styles.kind}>Lending account book</Text>
            </View>
          </View>
        </View>

        <View style={styles.unlock}>
          <Pressable
            testID="lock-unlock"
            accessibilityRole="button"
            accessibilityLabel="Touch to unlock"
            onPress={onUnlock}
            style={styles.touch}
          >
            {({ pressed }) => (
              <>
                <View style={styles.ring}>
                  <View style={[styles.disc, pressed && styles.discPressed]}>
                    <Icon name="fingerprint" size={50} />
                  </View>
                </View>
                <Text style={styles.action}>Touch to unlock</Text>
              </>
            )}
          </Pressable>
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.state, message !== null && styles.message]}
          >
            {message ?? 'Locked. Only you can open this app.'}
          </Text>
          <AppButton kind="text" dark label="Use phone PIN or pattern" onPress={onUnlock} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { flex: 1, backgroundColor: colors.ink },
  spine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: SPINE_WIDTH,
    backgroundColor: colors.spine,
    borderRightWidth: 2,
    borderRightColor: colors.spineEdge,
  },
  stitches: {
    position: 'absolute',
    left: SPINE_WIDTH + space(4),
    right: space(4),
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.stitch,
    borderRadius: 14,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginLeft: SPINE_WIDTH,
    paddingHorizontal: space(7),
  },

  label: {
    width: '100%',
    maxWidth: 268,
    padding: 7,
    borderRadius: 6,
    backgroundColor: colors.paper,
  },
  outerRule: { padding: 3, borderWidth: 1.5, borderColor: colors.toPay, borderRadius: 3 },
  innerRule: {
    alignItems: 'center',
    paddingTop: space(6),
    paddingHorizontal: space(4),
    paddingBottom: 22,
    borderWidth: 1,
    borderColor: colors.toPay,
    borderRadius: 2,
  },
  name: {
    marginTop: 14,
    fontFamily: fonts.bold,
    fontSize: 34,
    lineHeight: 38,
    color: colors.ink,
    includeFontPadding: false,
  },
  kind: {
    marginTop: space(1),
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors.text2,
    textAlign: 'center',
    includeFontPadding: false,
  },

  unlock: { alignItems: 'center', marginTop: space(8) },
  touch: { alignItems: 'center' },
  ring: { padding: 7, borderWidth: 2, borderColor: colors.teal, borderRadius: 53 },
  disc: {
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 44,
    backgroundColor: colors.paper,
  },
  discPressed: { backgroundColor: colors.teal },
  action: {
    marginTop: 17,
    fontFamily: fonts.bold,
    fontSize: 21,
    lineHeight: 26,
    color: colors.paper,
    includeFontPadding: false,
  },
  state: {
    marginTop: space(1),
    marginBottom: 14,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors.onInk2,
    textAlign: 'center',
    includeFontPadding: false,
  },
  message: { fontFamily: fonts.semibold, color: colors.chipDueBg },
});
