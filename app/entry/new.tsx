import { useLocalSearchParams } from 'expo-router';

import EntryFormScreen from '@/screens/EntryFormScreen';

export default function NewEntry() {
  const { personId, type } = useLocalSearchParams<{ personId: string; type: string }>();
  return <EntryFormScreen personId={personId} type={type === 'given' ? 'given' : 'paid'} />;
}
