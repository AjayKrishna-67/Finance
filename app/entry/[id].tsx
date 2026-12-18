import { useLocalSearchParams } from 'expo-router';

import EntryFormScreen from '@/screens/EntryFormScreen';

export default function EditEntry() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EntryFormScreen key={id} entryId={id} />;
}
