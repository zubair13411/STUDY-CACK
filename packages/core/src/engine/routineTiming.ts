import {
  addDaysToDateKey,
  getWeekdayNameUTC,
  getZonedDateAndDay,
  normalizeSafeTimezone,
} from '../dateUtils';
import { toLocalizedDigits } from '../i18n/formatters';
import type {
  AppLanguage,
  RoutineStudySession,
  Subject,
  WeekDayKey,
  WeekRoutine,
} from '../types';

export interface ActiveRoutineSessionSnapshot {
  session: RoutineStudySession;
  subject: Subject | null;
  sessionDateKey: string;
  startedYesterday: boolean;
  startSeconds: number;
  endSeconds: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  totalSeconds: number;
  progressPercent: number;
  isCompleted: boolean;
}

export interface UpcomingRoutineSessionSnapshot {
  session: RoutineStudySession;
  subject: Subject | null;
  secondsUntilStart: number;
}

export interface LiveRoutineStatus {
  dateKey: string;
  dayKey: WeekDayKey;
  timezone: string;
  nowSeconds: number;
  schoolStatus: 'ongoing' | 'upcoming' | 'completed' | null;
  activeSessions: ActiveRoutineSessionSnapshot[];
  primaryActive: ActiveRoutineSessionSnapshot | null;
  nextUpcoming: UpcomingRoutineSessionSnapshot | null;
  totalSessionsToday: number;
  completedSessionsTodayCount: number;
}

export function parseHHMMSeconds(hhmm?: string | null): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 3600 + m * 60;
}

export function getZonedClockSeconds(date: Date = new Date(), timezone?: string | null): number {
  const tz = normalizeSafeTimezone(timezone);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(date);

    let hour = 0;
    let minute = 0;
    let second = 0;
    for (const p of parts) {
      if (p.type === 'hour') hour = Number(p.value);
      if (p.type === 'minute') minute = Number(p.value);
      if (p.type === 'second') second = Number(p.value);
    }
    if (hour === 24) hour = 0;
    return hour * 3600 + minute * 60 + second;
  } catch {
    return date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
  }
}

export function formatDurationHMS(totalSeconds: number, language: AppLanguage): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const raw =
    hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return toLocalizedDigits(raw, language);
}

export function evaluateLiveRoutineStatus(input: {
  weekRoutine?: WeekRoutine | null;
  subjects?: Subject[];
  completedRoutineIdsByDate?: Record<string, string[]>;
  completedIdsToday?: string[];
  timezone?: string | null;
  now?: Date;
}): LiveRoutineStatus {
  const tz = normalizeSafeTimezone(input.timezone);
  const now = input.now ?? new Date();
  const zoned = getZonedDateAndDay(now, tz);
  const nowSec = getZonedClockSeconds(now, tz);

  const subjectMap = new Map((input.subjects || []).map((s) => [s.id, s]));
  const todayCompletedSet = new Set(
    input.completedRoutineIdsByDate?.[zoned.dateKey] ?? input.completedIdsToday ?? []
  );

  const yesterdayDateKey = addDaysToDateKey(zoned.dateKey, -1);
  const yesterdayDayKey = getWeekdayNameUTC(yesterdayDateKey) as WeekDayKey;
  const yesterdayCompletedSet = new Set(input.completedRoutineIdsByDate?.[yesterdayDateKey] ?? []);

  const todayEntry = input.weekRoutine?.days?.[zoned.dayKey] ?? null;
  const yesterdayEntry = input.weekRoutine?.days?.[yesterdayDayKey] ?? null;

  let schoolStatus: 'ongoing' | 'upcoming' | 'completed' | null = null;
  if (todayEntry?.school?.enabled) {
    const sSec = parseHHMMSeconds(todayEntry.school.startTime);
    const eSec = parseHHMMSeconds(todayEntry.school.endTime);
    if (sSec !== null && eSec !== null) {
      if (eSec > sSec) {
        if (nowSec >= sSec && nowSec < eSec) schoolStatus = 'ongoing';
        else if (nowSec < sSec) schoolStatus = 'upcoming';
        else schoolStatus = 'completed';
      } else {
        schoolStatus = nowSec >= sSec ? 'ongoing' : 'upcoming';
      }
    }
  }

  const activeSessions: ActiveRoutineSessionSnapshot[] = [];

  // 1) Check yesterday's overnight sessions still running past midnight
  for (const session of yesterdayEntry?.studySessions || []) {
    const startSec = parseHHMMSeconds(session.startTime);
    const endSec = parseHHMMSeconds(session.endTime);
    if (startSec === null || endSec === null) continue;
    if (endSec <= startSec && nowSec < endSec) {
      const totalSeconds = Math.max(1, 86400 - startSec + endSec);
      const elapsedSeconds = 86400 - startSec + nowSec;
      const remainingSeconds = Math.max(0, endSec - nowSec);
      activeSessions.push({
        session,
        subject: subjectMap.get(session.subjectId) ?? null,
        sessionDateKey: yesterdayDateKey,
        startedYesterday: true,
        startSeconds: startSec,
        endSeconds: endSec,
        elapsedSeconds,
        remainingSeconds,
        totalSeconds,
        progressPercent: Math.min(100, Math.round((elapsedSeconds / totalSeconds) * 100)),
        isCompleted: yesterdayCompletedSet.has(session.id),
      });
    }
  }

  // 2) Check today's scheduled study sessions (ongoing and upcoming)
  const todaySessions = todayEntry?.studySessions || [];
  let nextUpcoming: UpcomingRoutineSessionSnapshot | null = null;
  let minUpcomingSeconds = Infinity;

  for (const session of todaySessions) {
    const startSec = parseHHMMSeconds(session.startTime);
    const endSec = parseHHMMSeconds(session.endTime);
    if (startSec === null || endSec === null) continue;

    if (endSec > startSec) {
      if (nowSec >= startSec && nowSec < endSec) {
        const totalSeconds = Math.max(1, endSec - startSec);
        const elapsedSeconds = nowSec - startSec;
        const remainingSeconds = Math.max(0, endSec - nowSec);
        activeSessions.push({
          session,
          subject: subjectMap.get(session.subjectId) ?? null,
          sessionDateKey: zoned.dateKey,
          startedYesterday: false,
          startSeconds: startSec,
          endSeconds: endSec,
          elapsedSeconds,
          remainingSeconds,
          totalSeconds,
          progressPercent: Math.min(100, Math.round((elapsedSeconds / totalSeconds) * 100)),
          isCompleted: todayCompletedSet.has(session.id),
        });
      } else if (startSec > nowSec) {
        const diff = startSec - nowSec;
        if (diff < minUpcomingSeconds) {
          minUpcomingSeconds = diff;
          nextUpcoming = {
            session,
            subject: subjectMap.get(session.subjectId) ?? null,
            secondsUntilStart: diff,
          };
        }
      }
    } else {
      // Overnight session starting later today (e.g. 23:30 - 00:30)
      if (nowSec >= startSec) {
        const totalSeconds = Math.max(1, 86400 - startSec + endSec);
        const elapsedSeconds = nowSec - startSec;
        const remainingSeconds = Math.max(0, 86400 - nowSec + endSec);
        activeSessions.push({
          session,
          subject: subjectMap.get(session.subjectId) ?? null,
          sessionDateKey: zoned.dateKey,
          startedYesterday: false,
          startSeconds: startSec,
          endSeconds: endSec,
          elapsedSeconds,
          remainingSeconds,
          totalSeconds,
          progressPercent: Math.min(100, Math.round((elapsedSeconds / totalSeconds) * 100)),
          isCompleted: todayCompletedSet.has(session.id),
        });
      } else {
        const diff = startSec - nowSec;
        if (diff < minUpcomingSeconds) {
          minUpcomingSeconds = diff;
          nextUpcoming = {
            session,
            subject: subjectMap.get(session.subjectId) ?? null,
            secondsUntilStart: diff,
          };
        }
      }
    }
  }

  activeSessions.sort((a, b) => a.session.startTime.localeCompare(b.session.startTime));
  const primaryActive = activeSessions.find((s) => !s.isCompleted) ?? activeSessions[0] ?? null;

  const completedSessionsTodayCount = todaySessions.filter((s) => todayCompletedSet.has(s.id)).length;

  return {
    dateKey: zoned.dateKey,
    dayKey: zoned.dayKey,
    timezone: tz,
    nowSeconds: nowSec,
    schoolStatus,
    activeSessions,
    primaryActive,
    nextUpcoming,
    totalSessionsToday: todaySessions.length,
    completedSessionsTodayCount,
  };
}
