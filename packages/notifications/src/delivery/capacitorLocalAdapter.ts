import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { NotificationCategory, NotificationPermissionState, ScheduledReminderCandidate } from '../types';

const ANDROID_CHANNELS = [
  { id: 'studycake-routine', name: 'Study Routine Alarms', description: 'Scheduled subject start alerts and study alarms', importance: 4 as const },
  { id: 'studycake-deadlines', name: 'Task & Exam Deadlines', description: 'Calm reminders before assignments and deadlines', importance: 4 as const },
  { id: 'studycake-focus', name: 'Focus Sessions', description: 'Completion alerts for focus intervals', importance: 3 as const },
  { id: 'studycake-breaks', name: 'Break Reminders', description: 'Gentle rest cues after study blocks', importance: 3 as const },
  { id: 'studycake-revision', name: 'Spaced Revision', description: '1-3-7-14-30 day spaced repetition prompts', importance: 3 as const },
  { id: 'studycake-general', name: 'Study Cake General', description: 'Test notifications and status cues', importance: 3 as const },
];

function channelForCategory(category: NotificationCategory): string {
  switch (category) {
    case 'routine':
      return 'studycake-routine';
    case 'deadline':
      return 'studycake-deadlines';
    case 'focus':
      return 'studycake-focus';
    case 'break':
      return 'studycake-breaks';
    case 'revision':
      return 'studycake-revision';
    default:
      return 'studycake-general';
  }
}

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (!isCapacitorNative() || Capacitor.getPlatform() !== 'android') return;
  for (const ch of ANDROID_CHANNELS) {
    try {
      await LocalNotifications.createChannel({
        id: ch.id,
        name: ch.name,
        description: ch.description,
        importance: ch.importance,
        visibility: 1,
        vibration: true,
      });
    } catch {
      // Non-fatal if channel already exists or WebView mock
    }
  }
}

export async function checkCapacitorLocalPermission(): Promise<NotificationPermissionState> {
  if (!isCapacitorNative()) return 'unsupported';
  try {
    const res = await LocalNotifications.checkPermissions();
    if (res.display === 'granted') return 'granted';
    if (res.display === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'unsupported';
  }
}

export async function requestCapacitorLocalPermission(): Promise<NotificationPermissionState> {
  if (!isCapacitorNative()) return 'unsupported';
  try {
    const res = await LocalNotifications.requestPermissions();
    if (res.display === 'granted') return 'granted';
    if (res.display === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'denied';
  }
}

export async function scheduleCapacitorLocalReminders(
  candidates: ScheduledReminderCandidate[]
): Promise<void> {
  if (!isCapacitorNative()) return;
  const perm = await checkCapacitorLocalPermission();
  if (perm !== 'granted') return;

  await ensureAndroidNotificationChannels();

  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }
  } catch {
    // ignore
  }

  if (candidates.length === 0) return;

  const nowMs = Date.now();
  const notifications = candidates.map((c) => {
    const atMs = Math.max(nowMs + 2000, Date.parse(c.scheduledAtIso) || nowMs + 5000);
    return {
      id: c.numericId,
      title: c.title,
      body: c.body,
      channelId: channelForCategory(c.category),
      schedule: {
        at: new Date(atMs),
        allowWhileIdle: false, // Non-exact alarm compliance on Android 12+
      },
      extra: {
        route: c.route,
        category: c.category,
        dedupKey: c.dedupKey,
      },
    };
  });

  await LocalNotifications.schedule({ notifications });
}

export async function showCapacitorImmediateLocalNotification(opts: {
  id: number;
  category: NotificationCategory;
  title: string;
  body: string;
  route: string;
}): Promise<boolean> {
  if (!isCapacitorNative()) return false;
  const perm = await checkCapacitorLocalPermission();
  if (perm !== 'granted') return false;

  await ensureAndroidNotificationChannels();
  await LocalNotifications.schedule({
    notifications: [
      {
        id: opts.id,
        title: opts.title,
        body: opts.body,
        channelId: channelForCategory(opts.category),
        schedule: { at: new Date(Date.now() + 750), allowWhileIdle: false },
        extra: { route: opts.route, category: opts.category },
      },
    ],
  });
  return true;
}

export async function listenCapacitorLocalActions(
  onNavigate: (route: string) => void
): Promise<() => void> {
  if (!isCapacitorNative()) return () => undefined;
  const handle = await LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
    const route = action.notification.extra?.route;
    if (typeof route === 'string' && route.startsWith('/app')) {
      onNavigate(route);
    }
  });
  return () => {
    void handle.remove();
  };
}
