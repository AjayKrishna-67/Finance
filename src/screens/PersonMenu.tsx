import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, space } from '@/ui/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** The menu under the three dots of a person's screen. */
export default function PersonMenu({ visible, onClose, onEdit, onDelete }: Props) {
  const { top } = useSafeAreaInsets();
  const items = [
    { label: 'Edit person', testID: 'person-edit', onPress: onEdit, color: colors.ink },
    { label: 'Delete person', testID: 'person-delete', onPress: onDelete, color: colors.toPay },
  ];
  return (
    <Modal
      visible={visible}
      transparent
      // The menu is placed from the top of the phone's screen, not of the window.
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable accessibilityLabel="Close menu" style={styles.outside} onPress={onClose} />
      <View style={[styles.menu, { top: top + space(14) }]}>
        {items.map(({ label, testID, onPress, color }) => (
          <Pressable
            key={label}
            testID={testID}
            accessibilityRole="menuitem"
            onPress={() => {
              onClose();
              onPress();
            }}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <Text style={[styles.label, { color }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  outside: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(26, 34, 80, 0.25)' },
  menu: {
    position: 'absolute',
    right: space(3),
    minWidth: 200,
    paddingVertical: space(1),
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.paper,
  },
  item: { minHeight: 52, justifyContent: 'center', paddingHorizontal: space(5) },
  pressed: { backgroundColor: colors.track },
  label: { fontFamily: fonts.medium, fontSize: 16, includeFontPadding: false },
});
