import * as Notifications from 'expo-notifications';

import { migrate } from '@/db/migrate';
import { addEntry, deletePerson, replaceAllData, setSetting, updatePerson } from '@/db/repo';
import type { SqlDb } from '@/db/types';
import { allData } from '@/excel/testData';
import {
  askPermission,
  BACKUP_REMINDER_ID,
  getPermissionState,
  notifyExcelSaved,
  onReminderTap,
  resumeReminders,
  syncAllReminders,
  syncBackupReminder,
  syncPersonReminder,
} from '@/platform/notifications';
import { openTestDb } from '@/testing/nodeDb';

// Stands in for the phone: what is scheduled, what is allowed, what was tapped.
const mockPhone = {
  log: [] as string[],
  scheduled: new Map<string, unknown>(),
  status: 'granted',
  lastResponse: null as unknown,
  listeners: new Set<(response: unknown) => void>(),
};

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 6 },
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async (id: string) => {
    mockPhone.log.push(`channel ${id}`);
  }),
  getPermissionsAsync: jest.fn(async () => ({ status: mockPhone.status })),
  requestPermissionsAsync: jest.fn(async () => {
    mockPhone.log.push('ask');
    return { status: mockPhone.status };
  }),
  getAllScheduledNotificationsAsync: jest.fn(async () =>
    [...mockPhone.scheduled.keys()].map((identifier) => ({ identifier })),
  ),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
    mockPhone.log.push(`cancel ${id}`);
    mockPhone.scheduled.delete(id);
  }),
  scheduleNotificationAsync: jest.fn(async (request: { identifier: string }) => {
    mockPhone.log.push(`schedule ${request.identifier}`);
    mockPhone.scheduled.set(request.identifier, request);
    return request.identifier;
  }),
  addNotificationResponseReceivedListener: (listener: (response: unknown) => void) => {
    mockPhone.listeners.add(listener);
    return { remove: () => mockPhone.listeners.delete(listener) };
  },
  getLastNotificationResponse: () => mockPhone.lastResponse,
  clearLastNotificationResponse: () => {
    mockPhone.lastResponse = null;
  },
}));

const schedule = jest.mocked(Notifications.scheduleNotificationAsync);
// Read here because the module sets it while loading, and each test clears the mocks.
const [foregroundHandler] = jest.mocked(Notifications.setNotificationHandler).mock.calls[0] ?? [];

let db: SqlDb;

beforeEach(async () => {
  // 17 Dec 2026, 8:00 on the phone's own clock. Meena is due today.
  jest.useFakeTimers({ now: new Date(2026, 11, 17, 8), doNotFake: ['nextTick', 'setImmediate'] });
  jest.clearAllMocks();
  mockPhone.log = [];
  mockPhone.scheduled.clear();
  mockPhone.status = 'granted';
  mockPhone.lastResponse = null;
  mockPhone.listeners.clear();
  db = openTestDb();
  await migrate(db);
  await replaceAllData(db, allData);
});

afterEach(() => jest.useRealTimers());

const scheduledIds = () => [...mockPhone.scheduled.keys()].sort();

const meenaReminder = {
  identifier: 'due-p-meena',
  content: {
    title: 'Meena S. is due today',
    body: 'Balance ₹60,000. Tap to open.',
    data: { personId: 'p-meena' },
  },
  trigger: { type: 'date', date: new Date(2026, 11, 17, 9), channelId: 'reminders' },
};

const weeklyReminder = {
  identifier: 'backup-weekly',
  content: {
    title: 'Time to download your Excel file',
    body: 'Your data is only on this phone. Download Excel to keep a copy.',
  },
  trigger: { type: 'timeInterval', seconds: 604800, repeats: true, channelId: 'reminders' },
};

describe('while the app is open', () => {
  it('shows reminders too', async () => {
    const behavior = await foregroundHandler?.handleNotification({} as Notifications.Notification);
    expect(behavior).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });
});

describe('permission', () => {
  it.each(['granted', 'denied', 'undetermined'])('reports %s', async (status) => {
    mockPhone.status = status;
    expect(await getPermissionState()).toBe(status);
  });

  it('creates the channel before asking, because Android shows no prompt without one', async () => {
    expect(await askPermission()).toBe(true);
    expect(mockPhone.log).toEqual(['channel reminders', 'ask']);
  });

  it('is false when the owner refuses', async () => {
    mockPhone.status = 'denied';
    expect(await askPermission()).toBe(false);
  });
});

describe('syncPersonReminder', () => {
  it('cancels the old reminder, then schedules the new one', async () => {
    await syncPersonReminder(db, 'p-meena');
    expect(mockPhone.log).toEqual([
      'cancel due-p-meena',
      'channel reminders',
      'schedule due-p-meena',
    ]);
    expect(schedule).toHaveBeenCalledWith(meenaReminder);
  });

  it('uses the saved reminder time', async () => {
    await setSetting(db, 'reminder_time', '19:30');
    await syncPersonReminder(db, 'p-meena');
    expect(schedule.mock.calls[0][0].trigger).toMatchObject({
      date: new Date(2026, 11, 17, 19, 30),
    });
  });

  it('only cancels after a payment that clears the due date', async () => {
    await syncPersonReminder(db, 'p-meena');
    const payment = { type: 'paid', amount: 5000, date: '2026-12-17', mode: 'cash' } as const;
    await addEntry(db, { personId: 'p-meena', note: '', ...payment }, '2026-12-17');
    await syncPersonReminder(db, 'p-meena');
    expect(scheduledIds()).toEqual([]);
  });

  it('only cancels when due reminders are off in settings', async () => {
    await syncPersonReminder(db, 'p-meena');
    await setSetting(db, 'due_reminders_on', '0');
    await syncPersonReminder(db, 'p-meena');
    expect(scheduledIds()).toEqual([]);
  });

  it('only cancels for a deleted person', async () => {
    await syncPersonReminder(db, 'p-meena');
    await deletePerson(db, 'p-meena');
    await syncPersonReminder(db, 'p-meena');
    expect(scheduledIds()).toEqual([]);
  });

  it('schedules nothing without permission', async () => {
    mockPhone.status = 'denied';
    await syncPersonReminder(db, 'p-meena');
    expect(mockPhone.log).toEqual(['cancel due-p-meena']);
  });

  it('ends with the latest change when two syncs run at the same time', async () => {
    // The first sync has read the data and is then held up by the phone.
    let carryOn = () => {};
    const heldUp = new Promise<void>((reached) => {
      jest.mocked(Notifications.setNotificationChannelAsync).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            carryOn = () => resolve(null);
            reached();
          }),
      );
    });
    const first = syncPersonReminder(db, 'p-meena');
    await heldUp;
    await updatePerson(db, 'p-meena', { reminderOn: false });
    const second = syncPersonReminder(db, 'p-meena');
    for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
    carryOn();
    await Promise.all([first, second]);
    expect(scheduledIds()).toEqual([]);
  });

  it('does not fail when the phone refuses, because the entry is already saved', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    schedule.mockRejectedValueOnce(new Error('too many alarms'));
    await expect(syncPersonReminder(db, 'p-meena')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    await syncPersonReminder(db, 'p-meena');
    expect(scheduledIds()).toEqual(['due-p-meena']);
  });
});

describe('resumeReminders', () => {
  it('plans what was missed once reminders are allowed in the phone settings', async () => {
    mockPhone.status = 'denied';
    await syncAllReminders(db);
    await syncPersonReminder(db, 'p-ravi');
    expect(scheduledIds()).toEqual([]);
    mockPhone.status = 'granted';
    await resumeReminders(db);
    expect(scheduledIds()).toEqual(['backup-weekly', 'due-p-meena', 'due-p-ravi']);
  });

  it('does nothing while they are still blocked', async () => {
    mockPhone.status = 'denied';
    await syncAllReminders(db);
    await resumeReminders(db);
    expect(schedule).not.toHaveBeenCalled();
  });

  it('does nothing when nothing was missed', async () => {
    await syncAllReminders(db);
    mockPhone.log = [];
    await resumeReminders(db);
    expect(mockPhone.log).toEqual([]);
  });
});

describe('syncAllReminders', () => {
  it('schedules everyone who has a reminder coming', async () => {
    await syncAllReminders(db);
    // Abdul is late, Lakshmi's reminder is off, Joseph is settled.
    expect(scheduledIds()).toEqual(['backup-weekly', 'due-p-meena', 'due-p-ravi']);
    expect(schedule).toHaveBeenCalledWith(meenaReminder);
  });

  it('cancels reminders of people who are no longer in the data', async () => {
    await syncAllReminders(db);
    await replaceAllData(db, { people: [], entries: [] });
    await syncAllReminders(db);
    expect(scheduledIds()).toEqual(['backup-weekly']);
  });

  it('starts the weekly reminder when it is missing, but never restarts it', async () => {
    await syncAllReminders(db);
    expect(schedule).toHaveBeenCalledWith(weeklyReminder);
    mockPhone.log = [];
    await syncAllReminders(db);
    expect(mockPhone.log.filter((line) => line.includes(BACKUP_REMINDER_ID))).toEqual([]);
  });

  it('does not start the weekly reminder when it is off', async () => {
    await setSetting(db, 'backup_reminder_on', '0');
    await syncAllReminders(db);
    expect(scheduledIds()).toEqual(['due-p-meena', 'due-p-ravi']);
  });

  it('schedules nothing without permission', async () => {
    mockPhone.status = 'denied';
    await syncAllReminders(db);
    expect(schedule).not.toHaveBeenCalled();
  });
});

describe('syncBackupReminder', () => {
  it('restarts the weekly reminder from now', async () => {
    await syncBackupReminder(db);
    expect(mockPhone.log).toEqual([
      'cancel backup-weekly',
      'channel reminders',
      'schedule backup-weekly',
    ]);
    expect(schedule).toHaveBeenCalledWith(weeklyReminder);
  });

  it('only cancels when the weekly reminder is off', async () => {
    await setSetting(db, 'backup_reminder_on', '0');
    await syncBackupReminder(db);
    expect(mockPhone.log).toEqual(['cancel backup-weekly']);
  });

  it('schedules nothing without permission', async () => {
    mockPhone.status = 'undetermined';
    await syncBackupReminder(db);
    expect(mockPhone.log).toEqual(['cancel backup-weekly']);
  });
});

describe('notifyExcelSaved', () => {
  it('shows the file name at once', async () => {
    await notifyExcelSaved('Vishwa-backup-2026-12-17.xlsx');
    expect(schedule).toHaveBeenCalledWith({
      identifier: 'excel-downloaded',
      content: {
        title: 'Excel downloaded',
        body: 'Vishwa-backup-2026-12-17.xlsx is in your backup folder.',
      },
      trigger: { channelId: 'reminders' },
    });
  });

  it('shows nothing without permission', async () => {
    mockPhone.status = 'denied';
    await notifyExcelSaved('Vishwa-backup-2026-12-17.xlsx');
    expect(schedule).not.toHaveBeenCalled();
  });
});

describe('onReminderTap', () => {
  const tapOn = (data: Record<string, unknown> | null) => ({
    notification: { request: { content: { data } } },
  });

  it('gives the person of a tapped reminder, until it is removed', () => {
    const handler = jest.fn();
    const remove = onReminderTap(handler);
    const [listener] = mockPhone.listeners;
    listener(tapOn({ personId: 'p-meena' }));
    expect(handler.mock.calls).toEqual([['p-meena']]);
    remove();
    expect(mockPhone.listeners.size).toBe(0);
  });

  it('gives the tap that opened the app, once', () => {
    mockPhone.lastResponse = tapOn({ personId: 'p-ravi' });
    const handler = jest.fn();
    onReminderTap(handler)();
    onReminderTap(handler)();
    expect(handler.mock.calls).toEqual([['p-ravi']]);
  });

  it('ignores notifications that are not about a person', () => {
    const handler = jest.fn();
    onReminderTap(handler);
    const [listener] = mockPhone.listeners;
    listener(tapOn({}));
    listener(tapOn(null));
    expect(handler).not.toHaveBeenCalled();
  });
});
