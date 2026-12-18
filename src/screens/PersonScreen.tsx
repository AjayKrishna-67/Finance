import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { deletePerson, getPersonSummary, listEntries, updatePerson } from '@/db/repo';
import { formatDate } from '@/domain/dates';
import type { Entry, EntryType, PersonSummary } from '@/domain/types';
import { syncPersonReminder } from '@/platform/notifications';
import AmountText from '@/ui/AmountText';
import AppButton from '@/ui/AppButton';
import Icon from '@/ui/Icon';
import ProgressBar from '@/ui/ProgressBar';
import Screen from '@/ui/Screen';
import ScreenHeader, { HeaderButton } from '@/ui/ScreenHeader';
import { colors, fonts, space } from '@/ui/theme';
import Toggle from '@/ui/Toggle';

import { chooseDueDate } from './dueDate';
import Ledger from './Ledger';
import MissingScreen from './MissingScreen';
import { goBack } from './navigation';
import PersonMenu from './PersonMenu';
import { showSaveFailed } from './saveFailed';
import { StatementButton, StatementNotice, useStatement } from './statement';

interface Loaded {
  person: PersonSummary;
  entries: Entry[];
}

/** One person: the balance, the due date and every entry. */
export default function PersonScreen({ id }: { id: string }) {
  const { db, version } = useDb();
  // Undefined while loading, null when there is no such person.
  const [loaded, setLoaded] = useState<Loaded | null>();
  // Set when this screen deletes the person, so it keeps its look while it closes.
  const deleted = useRef(false);

  useEffect(() => {
    let active = true;
    void Promise.all([getPersonSummary(db, id), listEntries(db, id)]).then(([person, entries]) => {
      if (active && !deleted.current) setLoaded(person && { person, entries });
    });
    return () => {
      active = false;
    };
  }, [db, id, version]);

  if (loaded === null) return <MissingScreen message="This person is not in the app any more." />;
  if (!loaded) return <Screen>{null}</Screen>;
  return (
    <PersonView
      {...loaded}
      onDeleting={() => {
        deleted.current = true;
      }}
    />
  );
}

function PersonView({ person, entries, onDeleting }: Loaded & { onDeleting: () => void }) {
  const { db, changed } = useDb();
  const [menuOpen, setMenuOpen] = useState(false);
  const statement = useStatement(person.id);

  const openForm = (type: EntryType) =>
    router.navigate({ pathname: '/entry/new', params: { personId: person.id, type } });

  const remind = async (reminderOn: boolean) => {
    try {
      await updatePerson(db, person.id, { reminderOn });
      changed();
      await syncPersonReminder(db, person.id);
    } catch (error) {
      showSaveFailed(error);
    }
  };

  const remove = async () => {
    try {
      await deletePerson(db, person.id);
    } catch (error) {
      showSaveFailed(error);
      return;
    }
    onDeleting();
    changed();
    // The person is gone, so this cancels their reminder.
    void syncPersonReminder(db, person.id);
    router.dismissTo('/(tabs)');
  };

  const askDelete = () => {
    const count = entries.length;
    const what = count === 0 ? '' : count === 1 ? ' and 1 entry' : ` and ${count} entries`;
    Alert.alert(
      `Delete ${person.name}${what}?`,
      undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void remove() },
      ],
      { cancelable: true },
    );
  };

  return (
    <Screen
      padded={false}
      footer={
        <View style={styles.actions}>
          <View style={styles.half}>
            <AppButton
              testID="person-give"
              kind="outline"
              label="Give money"
              onPress={() => openForm('given')}
            />
          </View>
          <View style={styles.half}>
            <AppButton testID="person-pay" label="Add payment" onPress={() => openForm('paid')} />
          </View>
        </View>
      }
    >
      <ScreenHeader
        title={person.name}
        subtitle={person.phone}
        left={<HeaderButton icon="back" label="Back to people" onPress={goBack} />}
        right={
          <HeaderButton
            testID="person-menu"
            icon="menu"
            label="Edit or delete this person"
            onPress={() => setMenuOpen(true)}
          />
        }
      />
      <PersonMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onEdit={() =>
          router.navigate({ pathname: '/person/[id]/edit', params: { id: person.id } })
        }
        onDelete={askDelete}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.totals}>
          <Text style={styles.totalLabel}>Balance to collect</Text>
          <AmountText
            testID="person-balance"
            value={person.balance}
            size={42}
            color={person.balance === 0 ? colors.muted : colors.toPay}
          />
          <View style={styles.bar}>
            <ProgressBar fraction={person.paid / person.given} />
          </View>
          <View style={styles.parts}>
            <View style={styles.half}>
              <Text style={styles.partLabel}>Paid back</Text>
              <AmountText
                testID="person-paid"
                value={person.paid}
                size={18}
                color={colors.paid}
              />
            </View>
            <View style={styles.half}>
              <Text style={styles.partLabel}>Total given</Text>
              <AmountText testID="person-given" value={person.given} size={18} />
            </View>
          </View>
        </View>

        <View style={styles.due}>
          <Pressable
            testID="person-due"
            accessibilityRole="button"
            onPress={() => chooseDueDate({ db, changed }, person.id, person.nextDueDate)}
            style={({ pressed }) => [styles.dueDate, pressed && styles.pressed]}
          >
            <Icon name="calendar" color={colors.muted} />
            <View style={styles.dueWords}>
              {person.nextDueDate === null ? (
                <Text style={styles.dueText}>No due date</Text>
              ) : (
                <Text style={styles.dueText}>
                  Next due <Text style={styles.dueDay}>{formatDate(person.nextDueDate)}</Text>
                </Text>
              )}
              <Text style={styles.link}>Change date</Text>
            </View>
          </Pressable>
          <Text style={styles.partLabel}>Remind me</Text>
          <Toggle
            testID="person-remind"
            label="Remind me on the due date"
            value={person.reminderOn}
            onChange={(on) => void remind(on)}
          />
        </View>

        <View style={styles.entriesHeader}>
          <Text accessibilityRole="header" style={styles.heading}>
            Entries
          </Text>
          <StatementButton statement={statement} />
        </View>
        <StatementNotice statement={statement} />

        {entries.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No entries yet. Tap Give money to start.</Text>
          </View>
        ) : (
          <Ledger entries={entries} />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space(3), paddingHorizontal: space(5), paddingBottom: space(2) },
  half: { flex: 1 },
  actions: { flexDirection: 'row', gap: space(3) },

  totals: {
    padding: 18,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    backgroundColor: colors.paper,
  },
  totalLabel: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    includeFontPadding: false,
  },
  bar: { marginTop: space(3) },
  parts: { marginTop: space(3), flexDirection: 'row', gap: space(3) },
  partLabel: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    includeFontPadding: false,
  },

  due: {
    minHeight: 64,
    marginTop: space(3),
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: space(2),
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.paper,
  },
  dueDate: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    paddingVertical: space(2),
    paddingLeft: 14,
    paddingRight: space(1),
  },
  pressed: { backgroundColor: colors.track },
  dueWords: { flex: 1 },
  dueText: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
    includeFontPadding: false,
  },
  dueDay: { fontFamily: fonts.bold },
  link: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.text2,
    textDecorationLine: 'underline',
    includeFontPadding: false,
  },

  entriesHeader: {
    marginTop: space(4),
    marginBottom: space(2),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
  },
  heading: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.ink,
    includeFontPadding: false,
  },
  empty: {
    padding: space(4),
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: colors.paper,
  },
  emptyText: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text2,
    includeFontPadding: false,
  },
});
