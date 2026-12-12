import type { AppLanguage, NotificationSettings, RevisionPlan, StudyTask, Subject, WeekRoutine } from '../../core/src';
import { localDb, type LocalNotificationHistoryEntry } from '../../data/src';
import {
  playAlarmLoop,
  playSingleReminderChime,
  stopAlarmSound,
  unlockAlarmAudio,
} from './alarmAudio';
import {
  checkCapacitorLocalPermission,
  isCapacitorNative,
  listenCapacitorLocalActions,
  requestCapacitorLocalPermission,
  scheduleCapacitorLocalReminders,
  showCapacitorImmediateLocalNotification,
} from './delivery/capacitorLocalAdapter';
import { initializeCapacitorPush } from './delivery/capacitorPushAdapter';
import { isWebFcmConfigured, registerWebFcmToken, subscribeForegroundFcmMessages } from './delivery/fcmWebAdapter';
import {
  detectWebPermissionBlockReason,
  getWebPermissionState,
  isEmbeddedFrame,
  isWebNotificationSupported,
  requestWebPermission,
  showWebNotification,
  subscribeWebPermissionChanges,
} from './delivery/webNotificationAdapter';
import { deactivateCurrentDevice, upsertDeviceRegistration } from './notificationRegistry';
import {
  buildNotificationDedupKey,
  computeScheduledReminderCandidates,
  hashStringToPositiveInt32,
} from './notificationScheduler';
import { renderNotificationTemplate } from './notificationTemplates';
import { isTimestampInQuietHours, normalizeTimezone } from './quietHours';
import type {
  ActiveStudyAlarm,
  ForegroundToastNotification,
  NotificationCategory,
  NotificationDeliveryChannel,
  NotificationDeliveryResult,
  NotificationPermissionState,
  NotificationPlatformCapabilities,
  ScheduledReminderCandidate,
} from './types';

type ToastListener = (toast: ForegroundToastNotification) => void;
type NavigateListener = (route: string) => void;
type AlarmListener = (alarm: ActiveStudyAlarm | null) => void;

export interface ScheduledSyncInput {
  uid: string;
  tasks: StudyTask[];
  revisionPlans: RevisionPlan[];
  weekRoutine?: WeekRoutine | null;
  subjects?: Subject[];
  settings: NotificationSettings | null;
  language: AppLanguage;
  completedRoutineIdsByDate?: Record<string, string[]>;
}

const DEDUP_STORAGE_KEY = 'sc_notif_delivered_dedup_v1';
const ROUTINE_OVERRIDE_QUIET_KEY = 'sc_routine_override_quiet_v1';
const LOOKBACK_GRACE_MS = 15 * 60 * 1000; // 15-minute catch-up window if browser wakes or reloads after scheduled start
const MAX_WEB_TIMER_MS = 12 * 60 * 60 * 1000;

const toastListeners = new Set<ToastListener>();
const navigateListeners = new Set<NavigateListener>();
const alarmListeners = new Set<AlarmListener>();
const deliveredDedupMemory = new Set<string>(loadPersistedDedupKeys());
const webTimerHandles = new Map<string, ReturnType<typeof setTimeout>>();

let activeStudyAlarm: ActiveStudyAlarm | null = null;
let snoozeTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
let lastSyncInput: ScheduledSyncInput | null = null;
let sweepIntervalHandle: ReturnType<typeof setInterval> | null = null;

function loadPersistedDedupKeys(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(DEDUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function markDedupKeyDelivered(dedupKey: string): void {
  deliveredDedupMemory.add(dedupKey);
  if (typeof localStorage === 'undefined') return;
  try {
    const arr = Array.from(deliveredDedupMemory).slice(-300);
    localStorage.setItem(DEDUP_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeForegroundNotifications(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => toastListeners.delete(listener);
}

export function subscribeNotificationNavigation(listener: NavigateListener): () => void {
  navigateListeners.add(listener);
  return () => navigateListeners.delete(listener);
}

export function subscribeActiveStudyAlarm(listener: AlarmListener): () => void {
  alarmListeners.add(listener);
  listener(activeStudyAlarm);
  return () => alarmListeners.delete(listener);
}

function setActiveStudyAlarm(alarm: ActiveStudyAlarm | null): void {
  activeStudyAlarm = alarm;
  for (const listener of alarmListeners) {
    listener(alarm);
  }
}

export function dismissActiveStudyAlarm(): void {
  stopAlarmSound();
  setActiveStudyAlarm(null);
}

export function snoozeActiveStudyAlarm(minutes = 5): void {
  const current = activeStudyAlarm;
  stopAlarmSound();
  setActiveStudyAlarm(null);
  if (!current || typeof window === 'undefined') return;

  if (snoozeTimeoutHandle !== null) {
    clearTimeout(snoozeTimeoutHandle);
  }
  snoozeTimeoutHandle = setTimeout(() => {
    snoozeTimeoutHandle = null;
    playAlarmLoop();
    setActiveStudyAlarm({
      ...current,
      scheduledAtIso: new Date().toISOString(),
    });
    void showWebNotification({
      id: `${current.id}_snooze_${Date.now()}`,
      tag: `${current.dedupKey}_snooze`,
      title: current.title,
      body: current.body,
      route: current.route,
      onNavigate: emitNotificationNavigate,
    });
  }, Math.max(1, minutes) * 60 * 1000);
}

export function emitNotificationNavigate(route: string): void {
  for (const listener of navigateListeners) {
    listener(route);
  }
}

function emitForegroundToast(toast: ForegroundToastNotification): void {
  for (const listener of toastListeners) {
    listener(toast);
  }
}

export function getRoutineAlarmsOverrideQuietHours(): boolean {
  if (typeof localStorage === 'undefined') return true;
  try {
    const raw = localStorage.getItem(ROUTINE_OVERRIDE_QUIET_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setRoutineAlarmsOverrideQuietHours(enabled: boolean): void {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(ROUTINE_OVERRIDE_QUIET_KEY, enabled ? 'true' : 'false');
    } catch {
      // Ignore storage quota errors
    }
  }
  if (lastSyncInput) {
    void syncDeviceScheduledNotifications(lastSyncInput);
  }
}

export async function getNotificationCapabilities(): Promise<NotificationPlatformCapabilities> {
  const native = isCapacitorNative();
  const permissionState = native
    ? await checkCapacitorLocalPermission()
    : getWebPermissionState();
  const embedded = !native && isEmbeddedFrame();
  const blockReason = native
    ? permissionState === 'denied'
      ? 'os_or_browser_denied'
      : null
    : detectWebPermissionBlockReason(permissionState);

  return {
    platform: native ? 'android' : 'web',
    webNotificationsSupported: isWebNotificationSupported(),
    serviceWorkerSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    fcmWebVapidConfigured: isWebFcmConfigured(),
    capacitorNative: native,
    isEmbeddedFrame: embedded,
    blockReason,
    permissionState,
  };
}

export function subscribePlatformPermissionChanges(
  onChange: (caps: NotificationPlatformCapabilities) => void
): () => void {
  return subscribeWebPermissionChanges(() => {
    void getNotificationCapabilities().then(onChange);
  });
}

export async function requestPlatformNotificationPermission(): Promise<NotificationPermissionState> {
  unlockAlarmAudio();
  if (isCapacitorNative()) {
    return requestCapacitorLocalPermission();
  }
  return requestWebPermission();
}

export async function registerNotificationDeviceForUser(opts: {
  uid: string;
  language: AppLanguage;
  timezone?: string;
}): Promise<{
  permissionState: NotificationPermissionState;
  token: string | null;
  reason?: string;
}> {
  const native = isCapacitorNative();
  const permissionState = native
    ? await checkCapacitorLocalPermission()
    : getWebPermissionState();

  const tz = normalizeTimezone(opts.timezone);

  if (native) {
    await upsertDeviceRegistration({
      ownerId: opts.uid,
      permissionState: permissionState === 'unsupported' ? 'denied' : permissionState,
      active: permissionState === 'granted',
      timezone: tz,
      locale: opts.language,
    });
    return { permissionState, token: null };
  }

  const fcmResult = permissionState === 'granted' ? await registerWebFcmToken() : null;
  await upsertDeviceRegistration({
    ownerId: opts.uid,
    token: fcmResult?.token ?? '',
    permissionState: permissionState === 'unsupported' ? 'default' : permissionState,
    active: permissionState === 'granted',
    timezone: tz,
    locale: opts.language,
  });

  return {
    permissionState,
    token: fcmResult?.token ?? null,
    reason: fcmResult?.reason,
  };
}

export async function unregisterNotificationDeviceForUser(uid: string): Promise<void> {
  lastSyncInput = null;
  clearScheduledWebTimers();
  dismissActiveStudyAlarm();
  await deactivateCurrentDevice(uid);
}

async function recordHistory(entry: LocalNotificationHistoryEntry): Promise<void> {
  await localDb.notificationHistory.put(entry);
  const all = await localDb.notificationHistory.where('ownerId').equals(entry.ownerId).sortBy('deliveredAtIso');
  if (all.length > 100) {
    await localDb.notificationHistory.bulkDelete(all.slice(0, all.length - 100).map((x) => x.id));
  }
}

export async function getUserNotificationHistory(uid: string): Promise<LocalNotificationHistoryEntry[]> {
  if (!uid) return [];
  const entries = await localDb.notificationHistory.where('ownerId').equals(uid).toArray();
  return entries.sort((a, b) => b.deliveredAtIso.localeCompare(a.deliveredAtIso));
}

export async function clearUserNotificationHistory(uid: string): Promise<void> {
  if (!uid) return;
  await localDb.notificationHistory.where('ownerId').equals(uid).delete();
}

export async function dispatchImmediateNotification(input: {
  uid: string;
  category: NotificationCategory;
  targetDocId: string;
  settings: NotificationSettings | null;
  language: AppLanguage;
  itemTitle?: string;
  subjectName?: string;
  dueDate?: string;
  minutes?: number;
  mode?: string;
  bypassQuietHours?: boolean;
  dedupDateKey?: string;
  now?: Date;
}): Promise<NotificationDeliveryResult> {
  const now = input.now ?? new Date();
  const settings = input.settings;
  const tz = normalizeTimezone(settings?.timezone);
  const effectiveLang = settings?.notificationLanguage ?? input.language;

  if (settings) {
    if (input.category === 'deadline' && !settings.deadlineReminders) {
      return { delivered: false, deferredByQuietHours: false, channel: 'in_app_fallback', reason: 'category_disabled' };
    }
    if (input.category === 'focus' && !settings.focusReminders) {
      return { delivered: false, deferredByQuietHours: false, channel: 'in_app_fallback', reason: 'category_disabled' };
    }
    if (input.category === 'break' && !settings.breakReminders) {
      return { delivered: false, deferredByQuietHours: false, channel: 'in_app_fallback', reason: 'category_disabled' };
    }
    if (input.category === 'revision' && !settings.revisionReminders) {
      return { delivered: false, deferredByQuietHours: false, channel: 'in_app_fallback', reason: 'category_disabled' };
    }

    if (
      !input.bypassQuietHours &&
      isTimestampInQuietHours(now, settings.quietStart, settings.quietEnd, settings.quietHoursEnabled, tz)
    ) {
      return {
        delivered: false,
        deferredByQuietHours: true,
        channel: isCapacitorNative() ? 'android_local' : 'web_notification',
        reason: 'quiet_hours_active',
      };
    }
  }

  const dedupDateKey = input.dedupDateKey ?? now.toISOString().slice(0, 13);
  const dedupKey = buildNotificationDedupKey(input.uid, input.category, input.targetDocId, dedupDateKey);
  if (input.category !== 'test' && deliveredDedupMemory.has(dedupKey)) {
    return { delivered: false, deferredByQuietHours: false, channel: 'in_app_fallback', reason: 'deduplicated' };
  }

  const rendered = renderNotificationTemplate({
    category: input.category,
    language: effectiveLang,
    itemTitle: input.itemTitle,
    subjectName: input.subjectName,
    dueDate: input.dueDate,
    minutes: input.minutes,
    mode: input.mode,
  });

  const deliveredAtIso = now.toISOString();
  const notifId = `${dedupKey}_${Date.now()}`;
  let channel: NotificationDeliveryChannel = 'in_app_fallback';
  let systemDelivered = false;

  if (isCapacitorNative()) {
    systemDelivered = await showCapacitorImmediateLocalNotification({
      id: hashStringToPositiveInt32(notifId),
      category: input.category,
      title: rendered.title,
      body: rendered.body,
      route: rendered.route,
    });
    if (systemDelivered) {
      channel = 'android_local';
    }
  } else {
    systemDelivered = await showWebNotification({
      id: notifId,
      tag: dedupKey,
      title: rendered.title,
      body: rendered.body,
      route: rendered.route,
      onNavigate: emitNotificationNavigate,
    });
    if (systemDelivered) {
      channel = 'web_notification';
    }
  }

  markDedupKeyDelivered(dedupKey);
  if (input.category === 'test') {
    playSingleReminderChime();
  }

  emitForegroundToast({
    id: notifId,
    category: input.category,
    title: rendered.title,
    body: rendered.body,
    route: rendered.route,
    deliveredAtIso,
  });

  await recordHistory({
    id: notifId,
    ownerId: input.uid,
    category: input.category,
    title: rendered.title,
    body: rendered.body,
    route: rendered.route,
    deliveredAtIso,
    channel,
    read: false,
  });

  return {
    delivered: true,
    deferredByQuietHours: false,
    channel,
    reason: systemDelivered ? undefined : 'in_app_fallback_permission_not_granted',
  };
}

function fireCandidateAlert(uid: string, c: ScheduledReminderCandidate): void {
  if (deliveredDedupMemory.has(c.dedupKey)) return;
  markDedupKeyDelivered(c.dedupKey);
  webTimerHandles.delete(c.dedupKey);

  const deliveredAtIso = new Date().toISOString();

  if (c.isExactStartAlarm) {
    playAlarmLoop();
    setActiveStudyAlarm({
      id: c.id,
      dedupKey: c.dedupKey,
      category: c.category,
      title: c.title,
      body: c.body,
      route: c.route,
      scheduledAtIso: c.scheduledAtIso,
      targetDocId: c.targetDocId,
      isExactStartAlarm: true,
    });
  } else if (c.category === 'routine') {
    playSingleReminderChime();
  }

  if (!isCapacitorNative()) {
    void showWebNotification({
      id: c.id,
      tag: c.dedupKey,
      title: c.title,
      body: c.body,
      route: c.route,
      requireInteraction: Boolean(c.isExactStartAlarm),
      onNavigate: emitNotificationNavigate,
    }).then((systemDelivered) => {
      void recordHistory({
        id: `${c.id}_${Date.now()}`,
        ownerId: uid,
        category: c.category,
        title: c.title,
        body: c.body,
        route: c.route,
        deliveredAtIso,
        channel: systemDelivered ? 'web_notification' : 'in_app_fallback',
        read: false,
      });
    });
  }

  emitForegroundToast({
    id: c.id,
    category: c.category,
    title: c.title,
    body: c.body,
    route: c.route,
    deliveredAtIso,
  });
}

function ensureSweepInterval(): void {
  if (typeof window === 'undefined' || sweepIntervalHandle !== null) return;
  sweepIntervalHandle = setInterval(() => {
    void triggerNotificationSweepNow();
  }, 10_000);
}

export function clearScheduledWebTimers(): void {
  for (const timer of webTimerHandles.values()) {
    clearTimeout(timer);
  }
  webTimerHandles.clear();
  if (sweepIntervalHandle !== null) {
    clearInterval(sweepIntervalHandle);
    sweepIntervalHandle = null;
  }
  if (snoozeTimeoutHandle !== null) {
    clearTimeout(snoozeTimeoutHandle);
    snoozeTimeoutHandle = null;
  }
}

function isCandidateCompletedRoutine(
  c: ScheduledReminderCandidate,
  completedByDate?: Record<string, string[]>
): boolean {
  if (c.category !== 'routine' || !c.targetDocId || !completedByDate) return false;
  const dayKey = c.dedupKey.split(':').pop();
  if (!dayKey) return false;
  return Boolean(completedByDate[dayKey]?.includes(c.targetDocId));
}

async function syncTimersToServiceWorker(candidates: ScheduledReminderCandidate[]): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || isCapacitorNative()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const target = navigator.serviceWorker.controller ?? reg?.active ?? reg?.waiting ?? reg?.installing;
    if (!target) return;
    const upcoming = candidates
      .filter((c) => !deliveredDedupMemory.has(c.dedupKey))
      .slice(0, 25)
      .map((c) => ({
        id: c.id,
        dedupKey: c.dedupKey,
        category: c.category,
        title: c.title,
        body: c.body,
        route: c.route,
        scheduledAtIso: c.scheduledAtIso,
        isExactStartAlarm: Boolean(c.isExactStartAlarm),
      }));
    target.postMessage({ type: 'SC_SYNC_TIMERS', candidates: upcoming });
  } catch {
    // Ignore SW postMessage failures
  }
}

export async function triggerNotificationSweepNow(): Promise<number> {
  if (!lastSyncInput || isCapacitorNative()) return 0;
  const input = lastSyncInput;
  if (!input.uid) return 0;

  const now = new Date();
  const nowMs = now.getTime();
  const candidates = computeScheduledReminderCandidates({
    uid: input.uid,
    tasks: input.tasks,
    revisionPlans: input.revisionPlans,
    weekRoutine: input.weekRoutine,
    subjects: input.subjects,
    settings: input.settings,
    language: input.language,
    now,
    lookbackMs: LOOKBACK_GRACE_MS,
    bypassQuietHoursForExactAlarms: getRoutineAlarmsOverrideQuietHours(),
    includeActiveRoutineWindow: true,
  }).filter((c) => !isCandidateCompletedRoutine(c, input.completedRoutineIdsByDate));

  let firedCount = 0;
  for (const c of candidates) {
    if (deliveredDedupMemory.has(c.dedupKey)) continue;
    const targetMs = Date.parse(c.scheduledAtIso);
    const delayMs = targetMs - nowMs;
    const endMs = c.endAtIso ? Date.parse(c.endAtIso) : NaN;
    const isOngoingActiveSession = Boolean(
      c.isExactStartAlarm && Number.isFinite(endMs) && delayMs <= 1000 && nowMs < endMs
    );

    if (delayMs <= 1000 && (delayMs >= -LOOKBACK_GRACE_MS || isOngoingActiveSession)) {
      fireCandidateAlert(input.uid, c);
      firedCount += 1;
    } else if (delayMs > 1000 && delayMs <= MAX_WEB_TIMER_MS && !webTimerHandles.has(c.dedupKey)) {
      const handle = setTimeout(() => {
        fireCandidateAlert(input.uid, c);
      }, delayMs);
      webTimerHandles.set(c.dedupKey, handle);
    }
  }
  return firedCount;
}

export async function syncDeviceScheduledNotifications(input: ScheduledSyncInput): Promise<number> {
  lastSyncInput = input;
  const candidates = computeScheduledReminderCandidates({
    uid: input.uid,
    tasks: input.tasks,
    revisionPlans: input.revisionPlans,
    weekRoutine: input.weekRoutine,
    subjects: input.subjects,
    settings: input.settings,
    language: input.language,
    lookbackMs: LOOKBACK_GRACE_MS,
    bypassQuietHoursForExactAlarms: getRoutineAlarmsOverrideQuietHours(),
    includeActiveRoutineWindow: true,
  }).filter((c) => !isCandidateCompletedRoutine(c, input.completedRoutineIdsByDate));

  if (isCapacitorNative()) {
    await scheduleCapacitorLocalReminders(candidates);
    return candidates.length;
  }

  for (const timer of webTimerHandles.values()) {
    clearTimeout(timer);
  }
  webTimerHandles.clear();

  unlockAlarmAudio();
  ensureSweepInterval();

  const nowMs = Date.now();
  for (const c of candidates) {
    if (deliveredDedupMemory.has(c.dedupKey)) continue;
    const targetMs = Date.parse(c.scheduledAtIso);
    const delayMs = targetMs - nowMs;
    const endMs = c.endAtIso ? Date.parse(c.endAtIso) : NaN;
    const isOngoingActiveSession = Boolean(
      c.isExactStartAlarm && Number.isFinite(endMs) && delayMs <= 1000 && nowMs < endMs
    );
    if (delayMs <= 1000 && (delayMs >= -LOOKBACK_GRACE_MS || isOngoingActiveSession)) {
      fireCandidateAlert(input.uid, c);
    } else if (delayMs > 1000 && delayMs <= MAX_WEB_TIMER_MS) {
      const handle = setTimeout(() => {
        fireCandidateAlert(input.uid, c);
      }, delayMs);
      webTimerHandles.set(c.dedupKey, handle);
    }
  }
  void syncTimersToServiceWorker(candidates);
  return candidates.length;
}

export async function initializeNotificationRuntimeListeners(opts: {
  getUid: () => string | null;
  getLanguage: () => AppLanguage;
  getTimezone: () => string;
}): Promise<() => void> {
  const cleanups: Array<() => void> = [];
  unlockAlarmAudio();

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const onWakeSweep = () => {
      if (document.visibilityState === 'visible') {
        void triggerNotificationSweepNow();
      }
    };
    window.addEventListener('focus', onWakeSweep);
    document.addEventListener('visibilitychange', onWakeSweep);
    cleanups.push(() => {
      window.removeEventListener('focus', onWakeSweep);
      document.removeEventListener('visibilitychange', onWakeSweep);
    });
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const swMessageHandler = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        route?: string;
        dedupKey?: string;
        category?: string;
        title?: string;
        body?: string;
      } | null;
      if (data?.type === 'SC_NAVIGATE' && typeof data.route === 'string') {
        emitNotificationNavigate(data.route);
      } else if (data?.type === 'SC_SW_FIRED' && typeof data.dedupKey === 'string') {
        if (!deliveredDedupMemory.has(data.dedupKey)) {
          markDedupKeyDelivered(data.dedupKey);
          webTimerHandles.delete(data.dedupKey);
          const uid = opts.getUid();
          if (uid) {
            void recordHistory({
              id: `sw_${data.dedupKey}_${Date.now()}`,
              ownerId: uid,
              category: (typeof data.category === 'string' ? data.category : 'routine') as NotificationCategory,
              title: typeof data.title === 'string' ? data.title : 'STUDY CAKE',
              body: typeof data.body === 'string' ? data.body : '',
              route: typeof data.route === 'string' ? data.route : '/app/routine',
              deliveredAtIso: new Date().toISOString(),
              channel: 'web_notification',
              read: false,
            });
          }
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', swMessageHandler);
    cleanups.push(() => navigator.serviceWorker.removeEventListener('message', swMessageHandler));
  }

  const unsubWebFcm = await subscribeForegroundFcmMessages((payload) => {
    const title = payload.notification?.title ?? String(payload.data?.title ?? 'STUDY CAKE');
    const body = payload.notification?.body ?? String(payload.data?.body ?? '');
    const route = typeof payload.data?.route === 'string' ? payload.data.route : '/app/notifications';
    const uid = opts.getUid();

    emitForegroundToast({
      id: `fcm_${Date.now()}`,
      category: (payload.data?.category as NotificationCategory) ?? 'deadline',
      title,
      body,
      route,
      deliveredAtIso: new Date().toISOString(),
    });

    if (uid) {
      void recordHistory({
        id: `fcm_${Date.now()}`,
        ownerId: uid,
        category: (payload.data?.category as NotificationCategory) ?? 'deadline',
        title,
        body,
        route,
        deliveredAtIso: new Date().toISOString(),
        channel: 'fcm_web',
        read: false,
      });
    }
  });
  cleanups.push(unsubWebFcm);

  if (isCapacitorNative()) {
    cleanups.push(await listenCapacitorLocalActions(emitNotificationNavigate));
    cleanups.push(
      await initializeCapacitorPush({
        onToken: (token) => {
          const uid = opts.getUid();
          if (uid) {
            void upsertDeviceRegistration({
              ownerId: uid,
              token,
              permissionState: 'granted',
              active: true,
              timezone: opts.getTimezone(),
              locale: opts.getLanguage(),
            });
          }
        },
        onError: () => {
          // Safe fallback when native FCM is not yet configured with google-services.json
        },
        onForegroundMessage: (title, body, route) => {
          emitForegroundToast({
            id: `apush_${Date.now()}`,
            category: 'deadline',
            title,
            body,
            route,
            deliveredAtIso: new Date().toISOString(),
          });
        },
        onActionNavigate: emitNotificationNavigate,
      })
    );
  }

  return () => {
    for (const fn of cleanups) {
      fn();
    }
  };
}
