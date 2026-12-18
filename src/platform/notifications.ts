import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';

import { getPersonSummary, getSetting, listPeople } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import type { PersonSummary } from '@/domain/types';

import { DUE_REMINDER_PREFIX, dueReminderId, planDueReminder } from './reminders';

export const BACKUP_REMINDER_ID = 'backup-weekly';

const EXCEL_DOWNLOADED_ID = 'excel-downloaded';
const CHANNEL_ID = 'reminders';
const WEEK_SECONDS = 7 * 24 * 60 * 60;

// Runs once, when the app loads: reminders also show while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    // Android shows no banner for a notification without sound.
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Safe to repeat: Android keeps the channel it already has. */
async function ensureChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Reminders',
    importance: AndroidImportance.HIGH,
  });
}

/**
 * On Android 13 and later this is 'denied' both before the first question and
 * after a refusal, because notifications are off in both cases.
 */
export async function getPermissionState(): Promise<'granted' | 'denied' | 'undetermined'> {
  return (await Notifications.getPermissionsAsync()).status;
}

/** Shows Android's permission question when it can still be asked. */
export async function askPermission(): Promise<boolean> {
  // Android 13 and later does not show the question to an app without a channel.
  await ensureChannel();
  return (await Notifications.requestPermissionsAsync()).status === 'granted';
}

/** True when a reminder could not be planned because the phone blocked it. */
let missed = false;

async function isAllowed(): Promise<boolean> {
  const allowed = (await getPermissionState()) === 'granted';
  if (!allowed) missed = true;
  return allowed;
}

async function scheduleDue(db: SqlDb, people: PersonSummary[]): Promise<void> {
  const opts = {
    reminderTime: (await getSetting(db, 'reminder_time')) ?? '09:00',
    dueRemindersOn: (await getSetting(db, 'due_reminders_on')) === '1',
    now: new Date(),
  };
  const plans = people.map((p) => planDueReminder(p, opts)).filter((plan) => plan !== null);
  if (plans.length === 0) return;
  await ensureChannel();
  for (const plan of plans) {
    await Notifications.scheduleNotificationAsync({
      identifier: plan.id,
      content: { title: plan.title, body: plan.body, data: { personId: plan.personId } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: plan.at,
        channelId: CHANNEL_ID,
      },
    });
  }
}

async function scheduleWeekly(db: SqlDb): Promise<void> {
  if ((await getSetting(db, 'backup_reminder_on')) !== '1') return;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: BACKUP_REMINDER_ID,
    content: {
      title: 'Time to download your Excel file',
      body: 'Your data is only on this phone. Download Excel to keep a copy.',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: WEEK_SECONDS,
      repeats: true,
      channelId: CHANNEL_ID,
    },
  });
}

let queue: Promise<void> = Promise.resolve();

/**
 * Runs notification work one piece at a time, so the last change made is the
 * one that stays. A failure is only logged: these calls follow a save that
 * already worked, and an error here must not make that save look failed.
 */
function inOrder(work: () => Promise<void>): Promise<void> {
  queue = queue.then(work).catch((error: unknown) => {
    console.warn('Notifications could not be updated.', error);
  });
  return queue;
}

/** Makes one person's reminder match the saved data. Also call it after deleting the person. */
export function syncPersonReminder(db: SqlDb, personId: string): Promise<void> {
  return inOrder(async () => {
    await Notifications.cancelScheduledNotificationAsync(dueReminderId(personId));
    if (!(await isAllowed())) return;
    const person = await getPersonSummary(db, personId);
    if (person) await scheduleDue(db, [person]);
  });
}

/**
 * Makes every due reminder match the saved data, including reminders left from
 * people who are gone. Also starts the weekly reminder when it should be there
 * and is not, but never moves one that is already running.
 */
export function syncAllReminders(db: SqlDb): Promise<void> {
  return inOrder(async () => {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const ids = scheduled.map((request) => request.identifier);
    for (const id of ids.filter((each) => each.startsWith(DUE_REMINDER_PREFIX))) {
      await Notifications.cancelScheduledNotificationAsync(id);
    }
    if (!(await isAllowed())) return;
    missed = false;
    await scheduleDue(db, await listPeople(db));
    if (!ids.includes(BACKUP_REMINDER_ID)) await scheduleWeekly(db);
  });
}

/**
 * Plans everything again when reminders were blocked before and are allowed
 * now. The owner allows them in the phone's settings, outside the app, so call
 * this whenever the app comes back to the screen.
 */
export async function resumeReminders(db: SqlDb): Promise<void> {
  if (missed && (await getPermissionState()) === 'granted') await syncAllReminders(db);
}

/** Restarts the weekly reminder from now, or stops it when it is off in settings. */
export function syncBackupReminder(db: SqlDb): Promise<void> {
  return inOrder(async () => {
    await Notifications.cancelScheduledNotificationAsync(BACKUP_REMINDER_ID);
    if (await isAllowed()) await scheduleWeekly(db);
  });
}

export function notifyExcelSaved(fileName: string): Promise<void> {
  return inOrder(async () => {
    // Only for now: nothing is missed when it cannot be shown.
    if ((await getPermissionState()) !== 'granted') return;
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: EXCEL_DOWNLOADED_ID,
      content: { title: 'Excel downloaded', body: `${fileName} is in your backup folder.` },
      // A trigger with only a channel shows the notification at once.
      trigger: { channelId: CHANNEL_ID },
    });
  });
}

/**
 * Calls `handler` with the person when a due reminder is tapped, and at once
 * when such a tap is what opened the app. Returns a function that stops it.
 */
export function onReminderTap(handler: (personId: string) => void): () => void {
  const handle = (response: Notifications.NotificationResponse) => {
    // Forget the tap, or the next start of this listener would handle it again.
    Notifications.clearLastNotificationResponse();
    const personId = response.notification.request.content.data?.personId;
    if (typeof personId === 'string') handler(personId);
  };
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  const openedBy = Notifications.getLastNotificationResponse();
  if (openedBy) handle(openedBy);
  return () => subscription.remove();
}
