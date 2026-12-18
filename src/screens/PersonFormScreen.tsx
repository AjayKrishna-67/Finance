import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { createPerson, getPersonSummary, updatePerson } from '@/db/repo';
import type { Person } from '@/domain/types';
import { syncPersonReminder } from '@/platform/notifications';
import AppButton from '@/ui/AppButton';
import Field from '@/ui/Field';
import Screen from '@/ui/Screen';
import ScreenHeader, { HeaderButton } from '@/ui/ScreenHeader';
import { space } from '@/ui/theme';
import { useBusy } from '@/ui/useBusy';

import MissingScreen from './MissingScreen';
import { goBack } from './navigation';
import { showSaveFailed } from './saveFailed';

/** Adds a person, or edits the one with `id`. */
export default function PersonFormScreen({ id }: { id?: string }) {
  const { db } = useDb();
  // Undefined while loading, null when there is no such person. Loaded once, so
  // that nothing the owner has typed is replaced.
  const [person, setPerson] = useState<Person | null>();

  useEffect(() => {
    if (id === undefined) return;
    let active = true;
    void getPersonSummary(db, id).then((found) => {
      if (active) setPerson(found);
    });
    return () => {
      active = false;
    };
  }, [db, id]);

  if (id === undefined) return <PersonForm />;
  if (person === null) return <MissingScreen message="This person is not in the app any more." />;
  return person ? <PersonForm person={person} /> : <Screen>{null}</Screen>;
}

function PersonForm({ person }: { person?: Person }) {
  const { db, changed } = useDb();
  const { busy, run } = useBusy();
  const [name, setName] = useState(person?.name ?? '');
  const [phone, setPhone] = useState(person?.phone ?? '');
  const [nameError, setNameError] = useState(false);

  const save = () =>
    run(async () => {
      if (name.trim() === '') {
        setNameError(true);
        return;
      }
      const input = { name, phone: phone.trim() };
      try {
        if (person) {
          await updatePerson(db, person.id, input);
          changed();
          void syncPersonReminder(db, person.id);
          goBack();
        } else {
          const { id } = await createPerson(db, input);
          changed();
          router.replace({ pathname: '/person/[id]', params: { id } });
        }
      } catch (error) {
        showSaveFailed(error);
        return;
      }
      return 'closed';
    });

  return (
    <Screen
      padded={false}
      footer={
        <AppButton
          testID="personform-save"
          size="large"
          label={person ? 'Save changes' : 'Save person'}
          disabled={busy}
          onPress={() => void save()}
        />
      }
    >
      <ScreenHeader
        title={person ? 'Edit person' : 'Add person'}
        left={<HeaderButton icon="close" label="Close without saving" onPress={goBack} />}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field
          testID="personform-name"
          label="Name"
          value={name}
          onChangeText={(text) => {
            setName(text);
            setNameError(false);
          }}
          error={nameError ? 'Enter a name.' : null}
          errorTestID="personform-error"
          autoFocus={!person}
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={100}
        />
        <Field
          testID="personform-phone"
          label="Phone (optional)"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          maxLength={30}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space(4), paddingTop: space(4), paddingHorizontal: space(5) },
});
