import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { listAllEntries } from '@/db/repo';
import { formatDate } from '@/domain/dates';
import {
  NO_FILTER,
  entryTotals,
  filterEntries,
  type EntryFilter,
  type EntryWithPerson,
} from '@/domain/entryFilter';
import { pickDate } from '@/platform/pickDate';
import AmountText from '@/ui/AmountText';
import AppButton from '@/ui/AppButton';
import Chip from '@/ui/Chip';
import Field from '@/ui/Field';
import Icon from '@/ui/Icon';
import Screen from '@/ui/Screen';
import { colors, fonts, space } from '@/ui/theme';

import { MODE_NAMES } from './modes';
import { useToday } from './useToday';

/** More rows than this make the screen slow; the filters find the rest. */
export const MAX_ROWS = 300;

const TYPES: { type: EntryFilter['type']; label: string }[] = [
  { type: 'all', label: 'All' },
  { type: 'given', label: 'Given' },
  { type: 'paid', label: 'Paid' },
];

export default function AllEntriesScreen() {
  const { db, version } = useDb();
  const today = useToday();
  const [entries, setEntries] = useState<EntryWithPerson[]>();
  const [filter, setFilter] = useState<EntryFilter>(NO_FILTER);

  useEffect(() => {
    let active = true;
    void listAllEntries(db).then((list) => {
      if (active) setEntries(list);
    });
    return () => {
      active = false;
    };
  }, [db, version]);

  const change = (patch: Partial<EntryFilter>) => setFilter((old) => ({ ...old, ...patch }));
  const shown = filterEntries(entries ?? [], filter);
  const { given, paid } = entryTotals(shown);
  const filtered =
    filter.name.trim() !== '' || filter.type !== 'all' || filter.from !== null || filter.to !== null;

  return (
    <Screen scroll padded={false} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.title}>
            All entries
          </Text>
          <Text style={styles.intro}>Money given and payments of all people, newest first.</Text>
        </View>

        {entries?.length === 0 && (
          <View style={[styles.card, styles.note]}>
            <Text style={styles.noteText}>No entries yet. Add a person and give money to start.</Text>
          </View>
        )}

        {entries && entries.length > 0 && (
          <>
            <Field
              testID="entries-search"
              variant="search"
              label="Search person name"
              placeholder="Search person name"
              value={filter.name}
              onChangeText={(name) => change({ name })}
              autoCorrect={false}
            />

            <View style={styles.chips}>
              {TYPES.map(({ type, label }) => (
                <Chip
                  key={type}
                  testID={`entries-type-${type}`}
                  label={label}
                  selected={filter.type === type}
                  onPress={() => change({ type })}
                />
              ))}
            </View>

            <View style={styles.dates}>
              <DateButton
                testID="entries-from"
                label="From"
                date={filter.from}
                onPress={() =>
                  pickDate({
                    date: filter.from ?? filter.to ?? today,
                    max: today,
                    onPick: (from) => change({ from }),
                    onClear: () => change({ from: null }),
                  })
                }
              />
              <DateButton
                testID="entries-to"
                label="To"
                date={filter.to}
                onPress={() =>
                  pickDate({
                    date: filter.to ?? today,
                    max: today,
                    onPick: (to) => change({ to }),
                    onClear: () => change({ to: null }),
                  })
                }
              />
            </View>

            {filtered && (
              <AppButton
                testID="entries-clear"
                kind="text"
                size="small"
                label="Clear filters"
                onPress={() => setFilter(NO_FILTER)}
              />
            )}

            <View style={styles.totals}>
              <View style={styles.part}>
                <Text style={styles.partLabel}>Given</Text>
                <AmountText testID="entries-given" value={given} size={20} color={colors.paper} />
              </View>
              <View style={styles.part}>
                <Text style={styles.partLabel}>Paid</Text>
                <AmountText testID="entries-paid" value={paid} size={20} color={colors.teal} />
              </View>
              <View style={styles.part}>
                <Text style={styles.partLabel}>Entries</Text>
                <Text testID="entries-count" style={styles.count}>
                  {shown.length}
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              {shown.length === 0 && (
                <View style={styles.note}>
                  <Text style={styles.noteText}>No entries match. Change or clear the filters.</Text>
                </View>
              )}
              {shown.slice(0, MAX_ROWS).map((entry, index, list) => (
                <EntryRow key={entry.id} entry={entry} last={index === list.length - 1} />
              ))}
            </View>
            {shown.length > MAX_ROWS && (
              <Text style={styles.more}>
                Showing the newest {MAX_ROWS} of {shown.length}. Use the filters to find older
                entries.
              </Text>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}

function DateButton({
  label,
  date,
  onPress,
  testID,
}: {
  label: string;
  date: string | null;
  onPress: () => void;
  testID: string;
}) {
  const value = date === null ? 'Any date' : formatDate(date);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      onPress={onPress}
      style={({ pressed }) => [styles.dateButton, pressed && styles.pressed]}
    >
      <Icon name="calendar" size={18} color={colors.muted} />
      <View style={styles.dateText}>
        <Text style={styles.dateLabel}>{label}</Text>
        <Text numberOfLines={1} style={[styles.dateValue, date === null && styles.dateEmpty]}>
          {value}
        </Text>
      </View>
    </Pressable>
  );
}

function EntryRow({ entry, last }: { entry: EntryWithPerson; last: boolean }) {
  const isPaid = entry.type === 'paid';
  return (
    <Pressable
      testID={`entries-row-${entry.id}`}
      accessibilityRole="button"
      onPress={() => router.navigate({ pathname: '/entry/[id]', params: { id: entry.id } })}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && styles.pressed]}
    >
      <View style={styles.rowLeft}>
        <Text numberOfLines={2} style={styles.person}>
          {entry.personName}
        </Text>
        <Text style={styles.rowDetail}>
          {formatDate(entry.date)}, {MODE_NAMES[entry.mode]}
        </Text>
        {entry.note !== '' && (
          <Text numberOfLines={1} style={styles.rowDetail}>
            {entry.note}
          </Text>
        )}
      </View>
      <View style={styles.rowRight}>
        <AmountText value={entry.amount} size={18} color={isPaid ? colors.paid : colors.ink} />
        <Text style={[styles.kind, isPaid && styles.kindPaid]}>{isPaid ? 'Paid' : 'Given'}</Text>
      </View>
    </Pressable>
  );
}

const text = { fontFamily: fonts.regular, includeFontPadding: false } as const;

const styles = StyleSheet.create({
  content: {
    gap: space(3),
    paddingTop: space(7),
    paddingHorizontal: space(5),
    paddingBottom: space(5),
  },
  head: { gap: 6 },
  title: { ...text, fontFamily: fonts.bold, fontSize: 26, lineHeight: 32, color: colors.ink },
  intro: { ...text, fontSize: 15, lineHeight: 22, color: colors.text2 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  dates: { flexDirection: 'row', gap: space(2) },
  dateButton: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.lineField,
    borderRadius: 12,
    backgroundColor: colors.paper,
  },
  dateText: { flex: 1 },
  dateLabel: { ...text, fontSize: 12, lineHeight: 16, color: colors.muted },
  dateValue: { ...text, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.ink },
  dateEmpty: { fontFamily: fonts.regular, color: colors.text2 },

  totals: {
    flexDirection: 'row',
    gap: space(3),
    padding: space(4),
    borderRadius: 16,
    backgroundColor: colors.ink,
  },
  part: { flex: 1, gap: 2 },
  partLabel: { ...text, fontSize: 13, lineHeight: 18, color: colors.onInk2 },
  count: { ...text, fontFamily: fonts.amount, fontSize: 20, lineHeight: 26, color: colors.paper },

  card: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.paper,
  },
  note: { padding: space(4) },
  noteText: { ...text, fontSize: 16, lineHeight: 22, color: colors.text2 },
  more: { ...text, fontSize: 14, lineHeight: 20, color: colors.muted },

  row: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingVertical: 8,
    paddingHorizontal: space(4),
  },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.lineRow },
  pressed: { backgroundColor: colors.track },
  rowLeft: { flex: 1, gap: 2 },
  rowRight: { alignItems: 'flex-end', gap: 2 },
  person: { ...text, fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: colors.ink },
  rowDetail: { ...text, fontSize: 13, lineHeight: 18, color: colors.muted },
  kind: { ...text, fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, color: colors.muted },
  kindPaid: { color: colors.paid },
});
