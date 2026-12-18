import { useLocalSearchParams } from 'expo-router';

import PersonFormScreen from '@/screens/PersonFormScreen';

export default function EditPerson() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PersonFormScreen key={id} id={id} />;
}
