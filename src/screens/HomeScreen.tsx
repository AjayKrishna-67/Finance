import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { listPeople } from '@/db/repo';
import { formatDate, formatShortDate } from '@/domain/dates';
import { personStatus, sortPeople } from '@/domain/status';
import type { PersonSummary } from '@/domain/types';
import AmountText from '@/ui/AmountText';
import AppButton from '@/ui/AppButton';
import Chip from '@/ui/Chip';
import Field from '@/ui/Field';
import LogoMark from '@/ui/LogoMark';
import ProgressBar from '@/ui/ProgressBar';
import Screen from '@/ui/Screen';
import StatusBadge from '@/ui/StatusBadge';
import { colors, fonts, space } from '@/ui/theme';

import { openPerson } from './navigation';
import { useToday } from './useToday';

type Filter = 'all' | 'pending' | 'settled';

const FILTERS: Record<Filter, (person: PersonSummary) => boolean> = {
  all: () => true,
  pending: (person) => person.balance > 0,
  settled: (person) => person.entryCount > 0 && person.balance === 0,
};

const FILTER_NAMES: Record<Filter, string> = {
  all: 'All',
  pending: 'Pending',
  settled: 'Settled',
};

/** By name or phone. Spaces in a phone number do not matter. */
function matches(person: PersonSummary, search: string): boolean {
  const text = search.trim().toLowerCase();
  if (person.name.toLowerCase().includes(text)) return true;
  const digits = text.replace(/[\s()+-]/g, '');
  return /^\d+$/.test(digits) && person.phone.replace(/\D/g, '').includes(digits);
}

function lastPaidText(date: string | null, today: string): string {
  if (date === null) return 'No payment yet';
  if (date === today) return 'Last paid today';
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return `Last paid ${sameYear ? formatShortDate(date) : formatDate(date)}`;
}

export default function HomeScreen() {
  const { db, version } = useDb();
  const today = useToday();
  const [people, setPeople] = useState<PersonSummary[]>();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    let active = true;
    void listPeople(db).then((list) => {
      if (active) setPeople(list);
    });
    return () => {
      active = false;
    };
  }, [db, version]);

  const shown = sortPeople(people ?? [], today).filter(
    (person) => FILTERS[filter](person) && matches(person, search),
  );

  return (
    <Screen scroll edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <LogoMark size={36} />
          <Text accessibilityRole="header" style={styles.name}>
            Vishwa
          </Text>
        </View>
        <AppButton
          testID="home-add-person"
          kind="outline"
          size="pill"
          icon="plus"
          label="Add person"
          onPress={() => router.navigate('/person/new')}
        />
      </View>

      {people && <Totals people={people} />}

      {people?.length === 0 && (
        <View style={[styles.card, styles.note]}>
          <Text style={styles.noteText}>No people yet. Tap Add person to start.</Text>
        </View>
      )}

      {people && people.length > 0 && (
        <>
          <View style={styles.search}>
            <Field
              testID="home-search"
              variant="search"
              label="Search name or phone"
              placeholder="Search name or phone"
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
            />
          </View>
          <View style={styles.filters}>
            {(Object.keys(FILTERS) as Filter[]).map((each) => (
              <Chip
                key={each}
                testID={`home-filter-${each}`}
                label={`${FILTER_NAMES[each]} ${people.filter(FILTERS[each]).length}`}
                selected={each === filter}
                onPress={() => setFilter(each)}
              />
            ))}
          </View>
          <View style={styles.card}>
            {shown.length > 0 ? (
              <View style={styles.listHeader}>
                <Text style={styles.listHeaderText}>Person</Text>
                <Text style={styles.listHeaderText}>Balance to collect</Text>
              </View>
            ) : (
              <View style={styles.note}>
                <Text style={styles.noteText}>
                  {search.trim() ? 'No name or phone matches.' : 'No people in this list.'}
                </Text>
              </View>
            )}
            {shown.map((person, index) => (
              <PersonRow
                key={person.id}
                person={person}
                today={today}
                last={index === shown.length - 1}
              />
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

function Totals({ people }: { people: PersonSummary[] }) {
  const given = people.reduce((sum, person) => sum + person.given, 0);
  const paid = people.reduce((sum, person) => sum + person.paid, 0);
  return (
    <View style={styles.totals}>
      <Text style={styles.totalLabel}>Total balance to collect</Text>
      <View style={styles.total}>
        <AmountText testID="home-total" value={given - paid} size={46} color={colors.paper} />
      </View>
      <ProgressBar dark fraction={paid / given} />
      <View style={styles.parts}>
        <View style={styles.part}>
          <Text style={styles.partLabel}>Got back</Text>
          <AmountText testID="home-paid" value={paid} size={20} color={colors.teal} />
        </View>
        <View style={styles.part}>
          <Text style={styles.partLabel}>Total given</Text>
          <AmountText testID="home-given" value={given} size={20} color={colors.paper} />
        </View>
      </View>
    </View>
  );
}

function PersonRow({
  person,
  today,
  last,
}: {
  person: PersonSummary;
  today: string;
  last: boolean;
}) {
  return (
    <Pressable
      testID={`person-row-${person.name}`}
      accessibilityRole="button"
      onPress={() => openPerson(person.id)}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && styles.pressed]}
    >
      <View style={styles.rowLeft}>
        <Text numberOfLines={2} style={styles.person}>
          {person.name}
        </Text>
        <Text style={styles.lastPaid}>{lastPaidText(person.lastPaidDate, today)}</Text>
      </View>
      <View style={styles.rowRight}>
        <AmountText
          value={person.balance}
          size={19}
          color={person.balance === 0 ? colors.muted : colors.ink}
        />
        <StatusBadge status={personStatus(person, today)} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    // With large text on a narrow phone, Add person goes under the name
    // rather than the name breaking in the middle.
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
  },
  brand: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
    includeFontPadding: false,
  },

  totals: { marginTop: 14, padding: space(5), borderRadius: 20, backgroundColor: colors.ink },
  totalLabel: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors.onInk2,
    includeFontPadding: false,
  },
  total: { marginTop: 2, marginBottom: 14 },
  parts: { marginTop: 14, flexDirection: 'row', gap: space(3) },
  part: { flex: 1, gap: 2 },
  partLabel: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.onInk2,
    includeFontPadding: false,
  },

  search: { marginTop: space(4) },
  filters: { marginTop: space(3), flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },

  card: {
    marginTop: space(3),
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.paper,
  },
  note: { padding: space(4) },
  noteText: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text2,
    includeFontPadding: false,
  },
  listHeader: {
    minHeight: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(4),
    borderBottomWidth: 1,
    borderBottomColor: colors.lineRow,
  },
  listHeaderText: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
    includeFontPadding: false,
  },
  row: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingVertical: 6,
    paddingHorizontal: space(4),
  },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.lineRow },
  pressed: { backgroundColor: colors.track },
  rowLeft: { flex: 1, gap: 2 },
  rowRight: { alignItems: 'flex-end', gap: space(1) },
  person: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
    includeFontPadding: false,
  },
  lastPaid: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    includeFontPadding: false,
  },
});
