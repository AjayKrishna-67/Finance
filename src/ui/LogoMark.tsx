import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from './theme';

// Measured on assets/icon.png, as parts of its width.
const FONT_SIZE = 0.516;
const BASELINE = 0.592;
const RULE_LEFT = 0.2;
const RULE_HEIGHT = 0.0283;
const RULE_TOPS = [0.662, 0.7207];

// From the font: the part of the size above the baseline, and the line height.
const ASCENT = 0.9;
const LINE_HEIGHT = 1.1;

/** The app's logo: VS over a double rule, on an ink square with round corners. */
export default function LogoMark({ size }: { size: number }) {
  const fontSize = size * FONT_SIZE;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="VS logo"
      style={[styles.square, { width: size, height: size, borderRadius: size * 0.27 }]}
    >
      <Text
        allowFontScaling={false}
        style={[
          styles.letters,
          {
            top: size * BASELINE - fontSize * ASCENT,
            // The S has more empty space on its right than the V on its left.
            left: size * 0.015,
            fontSize,
            lineHeight: fontSize * LINE_HEIGHT,
            letterSpacing: fontSize * 0.01,
          },
        ]}
      >
        VS
      </Text>
      {RULE_TOPS.map((top) => (
        <View
          key={top}
          style={[
            styles.rule,
            { top: size * top, left: size * RULE_LEFT, right: size * RULE_LEFT, height: size * RULE_HEIGHT },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  square: { overflow: 'hidden', backgroundColor: colors.ink },
  letters: {
    position: 'absolute',
    right: 0,
    fontFamily: fonts.extrabold,
    color: colors.paper,
    textAlign: 'center',
    includeFontPadding: false,
  },
  rule: { position: 'absolute', backgroundColor: colors.teal },
});
