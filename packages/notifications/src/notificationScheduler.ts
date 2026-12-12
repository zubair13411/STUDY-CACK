import {
  addDaysToDateKey,
  getDueRevisionPlans,
  parseDateKeyUTC,
  toDateKey,
  type AppLanguage,
  type NotificationSettings,
  type RevisionPlan,
  type StudyTask,
  type WeekDayKey,
  type WeekRoutine,
} from '../../core/src';
import { renderNotificationTemplate } from './notificationTemplates';
import { getZonedParts, normalizeTimezone, parseHHMMToMinutes, resolveNextAllowedDeliveryDate } from './quietHours';
import type { NotificationCategory, ScheduledReminderCandidate } from './types';

const WEEK_DAY_KEYS_FROM_SUNDAY: WeekDayKey[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export function buildNotificationDedupKey(
  ownerId: string,
  category: NotificationCategory,
  targetDocId: string,
  dateKey: string
): string {
  return `${ownerId}:${category}:${targetDocId}:${dateKey}`.replace(/[^a-zA-Z0-9_:-]/g, '_');
}

export function hashStringToPositiveInt32(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  const abs = Math.abs(hash);
  return abs === 0 ? 1 : abs;
}

export function buildPreferredTriggerDateForDay(dateKey: string, preferredHHMM: string, timezone: string, now: Date): Date {
  const tz = normalizeTimezone(timezone);
  const nowParts = getZonedParts(now, tz);
  const targetMinutes = parseHHMMToMinutes(preferredHHMM || '09:00');
  const [y, m, d] = dateKey.split('-').map(Number);

  // Start from rough UTC date and converge using getZonedParts so DST transitions remain safe
  let candidate = new Date(Date.UTC(y, (m || 1) - 1, d || 1, Math.floor(targetMinutes / 60), targetMinutes % 60, 0));
  for (let i = 0; i < 3; i += 1) {
    const parts = getZonedParts(candidate, tz);
    const actualMinutes = parts.hour * 60 + parts.minute;
    const dayDiff =
      (Date.UTC(y, (m || 1) - 1, d || 1) - Date.UTC(parts.year, parts.month - 1, parts.day)) / 60000;
    const deltaMin = dayDiff + (targetMinutes - actualMinutes);
    if (deltaMin === 0) break;
    candidate = new Date(candidate.getTime() + deltaMin * 60 * 1000);
  }

  // If dateKey is today and target time already passed earlier today, schedule shortly ahead unless quiet
  if (dateKey === nowParts.dateKey && candidate.getTime() < now.getTime()) {
    return new Date(now.getTime() + 60 * 1000);
  }
  return candidate;
}

function buildDefaultNotificationSettings(uid: string, language: AppLanguage, timezone?: string): NotificationSettings {
  const nowIso = new Date().toISOString();
  return {
    uid,
    deadlineReminders: true,
    focusReminders: true,
    breakReminders: true,
    revisionReminders: true,
    quietHoursEnabled: true,
    quietStart: '22:00',
    quietEnd: '07:00',
    preferredReminderTime: '09:00',
    notificationLanguage: language,
    timezone: normalizeTimezone(timezone),
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function buildTriggerDateForDayAndMins(targetDateKey: string, triggerMins: number, timezone: string): Date {
  const [y, m, d] = targetDateKey.split('-').map(Number);
  let triggerDate = new Date(Date.UTC(y, (m || 1) - 1, d || 1, Math.floor(triggerMins / 60), triggerMins % 60, 0));
  for (let i = 0; i < 3; i += 1) {
    const parts = getZonedParts(triggerDate, timezone);
    const actualMins = parts.hour * 60 + parts.minute;
    const dayDiff = (Date.UTC(y, (m || 1) - 1, d || 1) - Date.UTC(parts.year, parts.month - 1, parts.day)) / 60000;
    const delta = dayDiff + (triggerMins - actualMins);
    if (delta === 0) break;
    triggerDate = new Date(triggerDate.getTime() + delta * 60 * 1000);
  }
  return triggerDate;
}

export function computeRoutineReminderCandidates(input: {
  uid: string;
  weekRoutine: WeekRoutine | null | undefined;
  subjects?: Array<{ id: string; name: string }>;
  settings: NotificationSettings | null;
  language: AppLanguage;
  timezone?: string;
  now?: Date;
  lookbackMs?: number;
  bypassQuietHoursForExactAlarms?: boolean;
  includeActiveRoutineWindow?: boolean;
}): ScheduledReminderCandidate[] {
  const { uid, weekRoutine, subjects } = input;
  if (!uid || !weekRoutine || !weekRoutine.days) return [];

  const settings = input.settings ?? buildDefaultNotificationSettings(uid, input.language, input.timezone);
  const now = input.now ?? new Date();
  const lookbackMs = Math.max(0, input.lookbackMs ?? 0);
  const tz = normalizeTimezone(input.timezone ?? settings.timezone);
  const effectiveLang: AppLanguage = settings.notificationLanguage ?? input.language;
  const nowParts = getZonedParts(now, tz);

  const subjectMap = new Map((subjects || []).map((s) => [s.id, s.name]));
  const candidates: ScheduledReminderCandidate[] = [];
  const seenDedupKeys = new Set<string>();

  // Look ahead across the next 7 calendar days starting with today in the target timezone
  for (let offset = 0; offset < 7; offset += 1) {
    const dayDateKey = addDaysToDateKey(nowParts.dateKey, offset);
    const parsedDay = parseDateKeyUTC(dayDateKey);
    if (!parsedDay) continue;

    const weekdayKey = WEEK_DAY_KEYS_FROM_SUNDAY[parsedDay.getUTCDay()];
    const dayEntry = weekRoutine.days[weekdayKey];
    if (!dayEntry || !dayEntry.studySessions) continue;

    for (const session of dayEntry.studySessions) {
      if (session.alarmEnabled === false) continue;
      if (!session.startTime || !/^\d{2}:\d{2}$/.test(session.startTime)) continue;

      const reminderMins = Number.isFinite(session.reminderMinutesBefore)
        ? Math.max(0, session.reminderMinutesBefore)
        : 0;
      const startMins = parseHHMMToMinutes(session.startTime);
      let sessionEndDate: Date | undefined;
      if (session.endTime && /^\d{2}:\d{2}$/.test(session.endTime)) {
        const endMins = parseHHMMToMinutes(session.endTime);
        const endDayKey = endMins > startMins ? dayDateKey : addDaysToDateKey(dayDateKey, 1);
        sessionEndDate = buildTriggerDateForDayAndMins(endDayKey, endMins, tz);
      }

      const subjectName = subjectMap.get(session.subjectId) || '';
      const rendered = renderNotificationTemplate({
        category: 'routine',
        language: effectiveLang,
        subjectName,
        itemTitle: session.chapterName,
      });

      const alarmPoints: Array<{
        minsBeforeStart: number;
        dedupTargetId: string;
        isExactStartAlarm: boolean;
      }> = [];

      if (reminderMins > 0) {
        alarmPoints.push({
          minsBeforeStart: reminderMins,
          dedupTargetId: `${session.id}_${session.startTime}_pre${reminderMins}_${dayDateKey}`,
          isExactStartAlarm: false,
        });
        alarmPoints.push({
          minsBeforeStart: 0,
          dedupTargetId: `${session.id}_${session.startTime}_start_${dayDateKey}`,
          isExactStartAlarm: true,
        });
      } else {
        alarmPoints.push({
          minsBeforeStart: 0,
          dedupTargetId: `${session.id}_${session.startTime}_${dayDateKey}`,
          isExactStartAlarm: true,
        });
      }

      for (const point of alarmPoints) {
        let triggerMins = startMins - point.minsBeforeStart;
        let targetDateKey = dayDateKey;

        if (triggerMins < 0) {
          targetDateKey = addDaysToDateKey(dayDateKey, -1);
          triggerMins = 24 * 60 + triggerMins;
        }

        const triggerDate = buildTriggerDateForDayAndMins(targetDateKey, triggerMins, tz);
        const earliestAllowed = now.getTime() - lookbackMs;
        const isActiveExactSession = Boolean(
          input.includeActiveRoutineWindow &&
            point.isExactStartAlarm &&
            sessionEndDate &&
            now.getTime() >= triggerDate.getTime() &&
            now.getTime() < sessionEndDate.getTime()
        );
        if (
          !isActiveExactSession &&
          (lookbackMs === 0 ? triggerDate.getTime() <= earliestAllowed : triggerDate.getTime() < earliestAllowed)
        ) {
          continue;
        }

        const dedupKey = buildNotificationDedupKey(uid, 'routine', point.dedupTargetId, dayDateKey);
        if (seenDedupKeys.has(dedupKey)) continue;
        seenDedupKeys.add(dedupKey);

        const shouldBypassQuiet = Boolean(input.bypassQuietHoursForExactAlarms && point.isExactStartAlarm);
        const { deliveryDate, deferred } = shouldBypassQuiet
          ? { deliveryDate: triggerDate, deferred: false }
          : resolveNextAllowedDeliveryDate(
              triggerDate,
              settings.quietStart,
              settings.quietEnd,
              settings.quietHoursEnabled,
              tz
            );

        candidates.push({
          id: `notif_${dedupKey}`,
          numericId: hashStringToPositiveInt32(dedupKey),
          dedupKey,
          category: 'routine',
          title: rendered.title,
          body: rendered.body,
          route: rendered.route,
          scheduledAtIso: deliveryDate.toISOString(),
          endAtIso: sessionEndDate?.toISOString(),
          deferredByQuietHours: deferred,
          targetCollection: 'weekRoutines',
          targetDocId: session.id,
          isExactStartAlarm: point.isExactStartAlarm,
        });
      }
    }
  }

  return candidates;
}

export function computeScheduledReminderCandidates(input: {
  uid: string;
  tasks: StudyTask[];
  revisionPlans: RevisionPlan[];
  weekRoutine?: WeekRoutine | null;
  subjects?: Array<{ id: string; name: string }>;
  settings: NotificationSettings | null;
  language: AppLanguage;
  timezone?: string;
  now?: Date;
  lookbackMs?: number;
  bypassQuietHoursForExactAlarms?: boolean;
  includeActiveRoutineWindow?: boolean;
}): ScheduledReminderCandidate[] {
  const { uid, tasks, revisionPlans } = input;
  if (!uid) return [];

  const settings = input.settings ?? buildDefaultNotificationSettings(uid, input.language, input.timezone);
  const now = input.now ?? new Date();
  const tz = normalizeTimezone(input.timezone ?? settings.timezone);
  const effectiveLang: AppLanguage = settings.notificationLanguage ?? input.language;
  const preferredHHMM = settings.preferredReminderTime ?? '09:00';
  const todayKey = toDateKey(now);

  const rawCandidates: ScheduledReminderCandidate[] = [];
  const seenDedupKeys = new Set<string>();

  if (settings.deadlineReminders) {
    const openTasks = tasks.filter(
      (t) => t.ownerId === uid && t.status !== 'completed' && t.dueDate >= todayKey
    );
    // Keep schedule bounded cleanly (max 15 upcoming deadline reminders)
    for (const task of openTasks.slice(0, 15)) {
      const dedupKey = buildNotificationDedupKey(uid, 'deadline', task.id, task.dueDate);
      if (seenDedupKeys.has(dedupKey)) continue;
      seenDedupKeys.add(dedupKey);

      const triggerBase = buildPreferredTriggerDateForDay(task.dueDate, preferredHHMM, tz, now);
      const { deliveryDate, deferred } = resolveNextAllowedDeliveryDate(
        triggerBase,
        settings.quietStart,
        settings.quietEnd,
        settings.quietHoursEnabled,
        tz
      );
      const rendered = renderNotificationTemplate({
        category: 'deadline',
        language: effectiveLang,
        itemTitle: task.title,
        dueDate: task.dueDate,
      });

      rawCandidates.push({
        id: `notif_${dedupKey}`,
        numericId: hashStringToPositiveInt32(dedupKey),
        dedupKey,
        category: 'deadline',
        title: rendered.title,
        body: rendered.body,
        route: rendered.route,
        scheduledAtIso: deliveryDate.toISOString(),
        deferredByQuietHours: deferred,
        targetCollection: 'tasks',
        targetDocId: task.id,
      });
    }
  }

  if (settings.revisionReminders) {
    const duePlans = getDueRevisionPlans(revisionPlans, todayKey).filter((r) => r.ownerId === uid);
    for (const plan of duePlans.slice(0, 15)) {
      const dedupKey = buildNotificationDedupKey(uid, 'revision', plan.id, plan.nextReviewDate);
      if (seenDedupKeys.has(dedupKey)) continue;
      seenDedupKeys.add(dedupKey);

      const triggerBase = buildPreferredTriggerDateForDay(plan.nextReviewDate, preferredHHMM, tz, now);
      const { deliveryDate, deferred } = resolveNextAllowedDeliveryDate(
        triggerBase,
        settings.quietStart,
        settings.quietEnd,
        settings.quietHoursEnabled,
        tz
      );
      const rendered = renderNotificationTemplate({
        category: 'revision',
        language: effectiveLang,
        itemTitle: plan.topic,
      });

      rawCandidates.push({
        id: `notif_${dedupKey}`,
        numericId: hashStringToPositiveInt32(dedupKey),
        dedupKey,
        category: 'revision',
        title: rendered.title,
        body: rendered.body,
        route: rendered.route,
        scheduledAtIso: deliveryDate.toISOString(),
        deferredByQuietHours: deferred,
        targetCollection: 'revisionPlans',
        targetDocId: plan.id,
      });
    }
  }

  if (input.weekRoutine) {
    const routineCandidates = computeRoutineReminderCandidates({
      uid,
      weekRoutine: input.weekRoutine,
      subjects: input.subjects,
      settings,
      language: effectiveLang,
      timezone: tz,
      now,
      lookbackMs: input.lookbackMs,
      bypassQuietHoursForExactAlarms: input.bypassQuietHoursForExactAlarms,
      includeActiveRoutineWindow: input.includeActiveRoutineWindow,
    });
    for (const rc of routineCandidates) {
      if (!seenDedupKeys.has(rc.dedupKey)) {
        seenDedupKeys.add(rc.dedupKey);
        rawCandidates.push(rc);
      }
    }
  }

  return rawCandidates.sort((a, b) => a.scheduledAtIso.localeCompare(b.scheduledAtIso));
}
