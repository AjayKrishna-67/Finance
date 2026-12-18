import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DbProvider';
import {
  addEntry,
  deleteEntry,
  EntryRuleError,
  getEntry,
  getPersonSummary,
  listEntries,
  updateEntry,
} from '@/db/repo';
import { formatDate, todayLocal } from '@/domain/dates';
import { entryErrorMessage, totals } from '@/domain/ledger';
import { formatAmount, formatRupees, parseAmount } from '@/domain/money';
import { paymentRefusal } from '@/domain/refusal';
import type { Entry, EntryType, Mode, PersonSummary } from '@/domain/types';
import { syncPersonReminder } from '@/platform/notifications';
import { pickDate } from '@/platform/pickDate';
import AmountText from '@/ui/AmountText';
import AppButton from '@/ui/AppButton';
import Chip from '@/ui/Chip';
import Field from '@/ui/Field';
import Icon from '@/ui/Icon';
import Screen from '@/ui/Screen';
import ScreenHeader, { HeaderButton } from '@/ui/ScreenHeader';
import { colors, fonts, space } from '@/ui/theme';
import { useBusy } from '@/ui/useBusy';

import { chooseDueDate } from './dueDate';
import MissingScreen from './MissingScreen';
import { MODES, MODE_NAMES } from './modes';
import { goBack } from './navigation';
import { showSaveFailed } from './saveFailed';
import { useToday } from './useToday';

const WORDS = {
  paid: {
    add: 'Add payment',
    edit: 'Edit payment',
    amount: 'Amount paid',
    mode: 'Paid by',
    after: 'Balance after this payment',
    note: 'Example: paid at the shop',
    save: 'Save payment',
  },
  given: {
    add: 'Give money',
    edit: 'Edit money given',
    amount: 'Amount given',
    mode: 'Given by',
    after: 'Balance after this',
    note: 'Example: for school fees',
    save: 'Save',
  },
};

const QUICK_AMOUNTS = [5000, 10000];

/** "99,99,99,999", the largest amount. */
const AMOUNT_LENGTH = 12;

/** Adds the commas while an amount is typed. Text that is no number stays as it is. */
function withCommas(text: string): string {
  const digits = text.replace(/[,\s]/g, '');
  return /^\d+$/.test(digits) ? formatAmount(Number(digits)) : text;
}

type Props = { personId: string; type: EntryType } | { entryId: string };

interface Loaded {
  person: PersonSummary;
  entries: Entry[];
  entry?: Entry;
}

/** Adds a payment or money given for a person, or edits the entry with `entryId`. */
export default function EntryFormScreen(props: Props) {
  const { db } = useDb();
  const entryId = 'entryId' in props ? props.entryId : undefined;
  const newFor = 'personId' in props ? props.personId : undefined;
  // Undefined while loading, null when the record is gone. Loaded once, so that
  // nothing the owner has typed is replaced.
  const [loaded, setLoaded] = useState<Loaded | null>();

  useEffect(() => {
    let active = true;
    const load = async (): Promise<Loaded | null> => {
      const entry = entryId === undefined ? undefined : await getEntry(db, entryId);
      const personId = entry ? entry.personId : newFor;
      if (entry === null || personId === undefined) return null;
      const [person, entries] = await Promise.all([
        getPersonSummary(db, personId),
        listEntries(db, personId),
      ]);
      return person && { person, entries, entry };
    };
    void load().then((found) => {
      if (active) setLoaded(found);
    });
    return () => {
      active = false;
    };
  }, [db, entryId, newFor]);

  if (loaded === null) {
    return (
      <MissingScreen
        message={`This ${entryId === undefined ? 'person' : 'entry'} is not in the app any more.`}
      />
    );
  }
  if (!loaded) return <Screen>{null}</Screen>;
  const type = loaded.entry?.type ?? ('type' in props ? props.type : 'paid');
  return <EntryForm {...loaded} type={type} />;
}

interface FormError {
  field: 'amount' | 'date' | 'delete';
  message: string;
}

function EntryForm({ person, entries, entry, type }: Loaded & { type: EntryType }) {
  const { db, changed } = useDb();
  const { busy, run } = useBusy();
  const today = useToday();
  const [amountText, setAmountText] = useState(entry ? formatAmount(entry.amount) : '');
  const [date, setDate] = useState(entry?.date ?? today);
  const [mode, setMode] = useState<Mode>(entry?.mode ?? 'cash');
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState<FormError | null>(null);

  const words = WORDS[type];
  const amount = parseAmount(amountText);
  // The balance without this entry, so an old amount is not counted twice.
  const before = totals(entries.filter((each) => each.id !== entry?.id)).balance;
  const after = before + (type === 'given' ? 1 : -1) * (amount ?? 0);

  const quickAmounts =
    type === 'paid' && before > 0
      ? [
          ...QUICK_AMOUNTS.filter((value) => value <= before).map((value) => ({
            value,
            label: formatRupees(value),
          })),
          { value: before, label: `Full ${formatRupees(before)}` },
        ]
      : [];

  const changeAmount = (text: string) => {
    setAmountText(withCommas(text));
    setError(null);
  };

  const refusal = async ({ code, balance }: EntryRuleError): Promise<FormError> => {
    if (code === 'balance_negative' && type === 'paid') {
      const saved = await listEntries(db, person.id);
      return paymentRefusal(saved, { id: entry?.id, amount: amount ?? 0, date });
    }
    const onlyDateChanged = entry?.amount === amount && entry?.date !== date;
    const aboutDate = code === 'balance_negative' ? onlyDateChanged : code !== 'amount_invalid';
    return {
      field: aboutDate ? 'date' : 'amount',
      message: entryErrorMessage(code, type, balance),
    };
  };

  /** After a change is in the database: shows it everywhere and leaves the form. */
  const finish = () => {
    changed();
    void syncPersonReminder(db, person.id);
    goBack();
  };

  const offerDueDate = async () => {
    const saved = await getPersonSummary(db, person.id);
    if (!saved || saved.balance <= 0 || saved.nextDueDate !== null) return;
    Alert.alert('Set the next due date?', undefined, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Set date', onPress: () => chooseDueDate({ db, changed }, person.id, null) },
    ]);
  };

  const save = () =>
    run(async () => {
      // Zero for text that is not a whole amount: the rules refuse it.
      const input = { amount: amount ?? 0, date, mode, note: note.trim() };
      try {
        if (entry) await updateEntry(db, entry.id, input, todayLocal());
        else await addEntry(db, { personId: person.id, type, ...input }, todayLocal());
      } catch (reason) {
        if (reason instanceof EntryRuleError) setError(await refusal(reason));
        else showSaveFailed(reason);
        return;
      }
      finish();
      if (!entry && type === 'paid') void offerDueDate();
      return 'closed';
    });

  const remove = (id: string) =>
    run(async () => {
      try {
        await deleteEntry(db, id, todayLocal());
      } catch (reason) {
        if (reason instanceof EntryRuleError) {
          setError({
            field: 'delete',
            message: entryErrorMessage(reason.code, 'given', reason.balance),
          });
        } else {
          showSaveFailed(reason);
        }
        return;
      }
      finish();
      return 'closed';
    });

  const askDelete = (id: string) =>
    Alert.alert(
      'Delete this entry?',
      undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void remove(id) },
      ],
      { cancelable: true },
    );

  const dateText = date === today ? `Today, ${formatDate(date)}` : formatDate(date);

  const messageFor = (field: FormError['field']) =>
    error?.field === field ? error.message : null;

  return (
    <Screen
      padded={false}
      footer={
        <AppButton
          testID="entry-save"
          size="large"
          label={entry ? 'Save changes' : words.save}
          disabled={busy}
          onPress={() => void save()}
        />
      }
    >
      <ScreenHeader
        title={entry ? words.edit : words.add}
        left={<HeaderButton icon="close" label="Close without saving" onPress={goBack} />}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.person}>
          <Text numberOfLines={2} style={styles.personName}>
            {person.name}
          </Text>
          <Text style={styles.balanceLabel}>Balance now</Text>
          <AmountText value={person.balance} size={17} color={colors.toPay} />
        </View>

        <View style={styles.amount}>
          <Field
            testID="entry-amount"
            variant="amount"
            label={words.amount}
            value={amountText}
            onChangeText={changeAmount}
            maxLength={AMOUNT_LENGTH}
            error={messageFor('amount')}
            errorTestID="entry-error"
          />
          {quickAmounts.length > 0 && (
            <View style={styles.quick}>
              {quickAmounts.map(({ value, label }) => (
                <Chip
                  key={label}
                  label={label}
                  selected={value === amount}
                  onPress={() => changeAmount(String(value))}
                />
              ))}
            </View>
          )}
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>Date</Text>
          <Pressable
            testID="entry-date"
            accessibilityRole="button"
            accessibilityLabel={`Date, ${dateText}`}
            onPress={() =>
              pickDate({
                date,
                max: todayLocal(),
                onPick: (picked) => {
                  setDate(picked);
                  setError(null);
                },
              })
            }
            style={({ pressed }) => [
              styles.date,
              messageFor('date') !== null && styles.wrong,
              pressed && styles.pressed,
            ]}
          >
            <Icon name="calendar" color={colors.muted} />
            <Text style={styles.dateText}>{dateText}</Text>
            <Text style={styles.change}>Change</Text>
          </Pressable>
          <ErrorText message={messageFor('date')} />
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>{words.mode}</Text>
          <View style={styles.modes}>
            {MODES.map((each) => (
              <Chip
                key={each}
                block
                testID={`entry-mode-${each}`}
                label={MODE_NAMES[each]}
                selected={each === mode}
                onPress={() => setMode(each)}
              />
            ))}
          </View>
        </View>

        <Field
          testID="entry-note"
          label="Note (optional)"
          placeholder={words.note}
          value={note}
          onChangeText={setNote}
        />

        <View style={styles.after}>
          <Text style={styles.afterLabel}>{words.after}</Text>
          {after >= 0 ? (
            <AmountText testID="entry-after" value={after} size={22} />
          ) : (
            <Text testID="entry-after" accessibilityLabel="Not possible" style={styles.noAmount}>
              –
            </Text>
          )}
        </View>

        {entry && (
          <View>
            <AppButton
              testID="entry-delete"
              kind="text"
              label="Delete entry"
              disabled={busy}
              onPress={() => askDelete(entry.id)}
            />
            <ErrorText message={messageFor('delete')} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function ErrorText({ message }: { message: string | null }) {
  if (message === null) return null;
  return (
    <Text testID="entry-error" accessibilityLiveRegion="polite" style={styles.error}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: space(4),
    paddingTop: space(3),
    paddingHorizontal: space(5),
    paddingBottom: space(2),
  },
  person: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineField,
  },
  personName: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
    includeFontPadding: false,
  },
  balanceLabel: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    includeFontPadding: false,
  },
  amount: { gap: 10, marginTop: space(1), marginBottom: space(1) },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },

  group: { gap: 6 },
  label: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text2,
    includeFontPadding: false,
  },
  date: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.lineField,
    borderRadius: 12,
    backgroundColor: colors.paper,
  },
  wrong: { borderColor: colors.toPay },
  pressed: { backgroundColor: colors.track },
  dateText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
    includeFontPadding: false,
  },
  change: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text2,
    includeFontPadding: false,
  },
  modes: { flexDirection: 'row', gap: space(2) },

  after: {
    minHeight: 56,
    marginTop: space(1),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(3),
    paddingVertical: space(2),
    paddingHorizontal: space(4),
    borderRadius: 14,
    backgroundColor: colors.paidTint,
  },
  afterLabel: {
    flexShrink: 1,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
    includeFontPadding: false,
  },
  noAmount: {
    fontFamily: fonts.amount,
    fontSize: 22,
    lineHeight: 25,
    color: colors.muted,
    includeFontPadding: false,
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.toPay,
    includeFontPadding: false,
  },
});
