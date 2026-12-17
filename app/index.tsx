import { StyleSheet, Text, View } from 'react-native';

// Placeholder so the project runs. Task 8 replaces it with the first-run redirect.
export default function Index() {
  return (
    <View style={styles.screen}>
      <Text style={styles.name}>Vishwa</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF3EC',
  },
  name: {
    fontSize: 32,
    fontWeight: '700',
    color: '#1A2250',
  },
});
