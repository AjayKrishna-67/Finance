import { Tabs, type BottomTabBarButtonProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Icon, { type IconName } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';

const BAR_HEIGHT = 64;

/** Fills its part of the bar, with an ink line on top while its tab is open. */
function TabButton({
  children,
  onPress,
  onLongPress,
  testID,
  'aria-selected': selected,
}: BottomTabBarButtonProps) {
  return (
    <Pressable
      testID={testID}
      role="tab"
      aria-selected={selected}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.button,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

function tab(title: string, icon: IconName, testID: string) {
  return {
    title,
    tabBarButtonTestID: testID,
    tabBarIcon: ({ focused }: { focused: boolean }) => (
      <Icon name={icon} size={22} color={focused ? colors.ink : colors.muted} />
    ),
    tabBarLabel: ({ focused }: { focused: boolean }) => (
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={[styles.label, focused && styles.selectedLabel]}
      >
        {title}
      </Text>
    ),
  };
}

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: styles.scene,
        // The navigator adds the space for the phone's own bar inside this height.
        tabBarStyle: [styles.bar, { height: BAR_HEIGHT + bottom }],
        tabBarIconStyle: styles.icon,
        tabBarLabelPosition: 'below-icon',
        tabBarButton: (props) => <TabButton {...props} />,
      }}
    >
      <Tabs.Screen name="index" options={tab('People', 'people', 'tab-people')} />
      <Tabs.Screen name="entries" options={tab('Entries', 'list', 'tab-entries')} />
      <Tabs.Screen name="backup" options={tab('Excel', 'file', 'tab-backup')} />
      <Tabs.Screen name="settings" options={tab('Settings', 'settings', 'tab-settings')} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  scene: { backgroundColor: colors.ground },
  bar: {
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    elevation: 0,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderTopWidth: 3,
    borderTopColor: 'transparent',
  },
  selected: { borderTopColor: colors.ink },
  pressed: { backgroundColor: colors.track },
  icon: { height: 22 },
  label: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
    includeFontPadding: false,
  },
  selectedLabel: { fontFamily: fonts.bold, color: colors.ink },
});
