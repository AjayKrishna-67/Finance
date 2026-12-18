import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { getSetting } from '@/db/repo';
import { colors } from '@/ui/theme';

/** Opens Home, or Welcome until the first run is finished. */
export default function Index() {
  const { db } = useDb();
  const [firstRunDone, setFirstRunDone] = useState<boolean>();

  useEffect(() => {
    void getSetting(db, 'first_run_done').then((value) => setFirstRunDone(value === '1'));
  }, [db]);

  if (firstRunDone === undefined) return <View style={styles.ground} />;
  // Not "/": that is this file again.
  return <Redirect href={firstRunDone ? '/(tabs)' : '/welcome'} />;
}

const styles = StyleSheet.create({ ground: { flex: 1, backgroundColor: colors.ground } });
