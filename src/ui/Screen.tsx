import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, space } from './theme';

interface Props {
  children: ReactNode;
  /** The 20 px side margins and the space above and below the content. */
  padded?: boolean;
  scroll?: boolean;
  /** Ink ground. */
  dark?: boolean;
  /** Stays at the bottom, above the keyboard, while the content scrolls. */
  footer?: ReactNode;
  /** A screen above the tab bar leaves out `bottom`: the bar covers that edge. */
  edges?: readonly Edge[];
}

const ALL_EDGES: readonly Edge[] = ['top', 'right', 'bottom', 'left'];

export default function Screen({
  children,
  padded = true,
  scroll = false,
  dark = false,
  footer,
  edges = ALL_EDGES,
}: Props) {
  return (
    // The app draws edge to edge, so the window does not shrink for the keyboard.
    <KeyboardAvoidingView behavior="padding" style={[styles.fill, dark ? styles.dark : styles.light]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <SafeAreaView edges={edges} style={styles.fill}>
        {scroll ? (
          <ScrollView
            style={styles.fill}
            contentContainerStyle={[styles.grow, padded && styles.padded]}
            // A tap on a button works at once while the keyboard is open.
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.fill, padded && styles.padded]}>{children}</View>
        )}
        {footer !== undefined && <View style={styles.footer}>{footer}</View>}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  light: { backgroundColor: colors.ground },
  dark: { backgroundColor: colors.ink },
  padded: { paddingTop: space(3), paddingHorizontal: space(5), paddingBottom: space(5) },
  footer: { paddingTop: space(3), paddingHorizontal: space(5), paddingBottom: space(5) },
});
