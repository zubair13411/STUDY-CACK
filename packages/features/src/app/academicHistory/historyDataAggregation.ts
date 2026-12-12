import type { FocusSession, StudyTask, Subject, HabitLog, RevisionPlan, WeekRoutine, WeekDayKey } from '../../../../core/src';
import { toDateKey, formatLocalizedDate, parseHHMMSeconds, getWeekdayNameUTC, type AppLanguage } from '../../../../core/src';

function computeRoutineSessionMinutes(startTime: string, endTime: string): number {
  const sSec = parseHHMMSeconds(startTime);
  const eSec = parseHHMMSeconds(endTime);
  if (sSec === null || eSec === null) return 60;
  if (eSec > sSec) return Math.round((eSec - sSec) / 60);
  return Math.round((86400 - sSec + eSec) / 60);
}

export type HistoricalDateRange =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_week'
  | 'this_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'this_year'
  | 'all_time'
  | 'custom';

export interface DateRangeBounds {
  startDateKey: string;
  endDateKey: string;
}

export function getDateRangeBounds(
  range: HistoricalDateRange,
  customStart?: string,
  customEnd?: string
): DateRangeBounds {
  const today = new Date();
  const todayKey = toDateKey(today);

  if (range === 'custom' && customStart && customEnd) {
    return { startDateKey: customStart, endDateKey: customEnd };
  }

  if (range === 'today') {
    return { startDateKey: todayKey, endDateKey: todayKey };
  }

  if (range === 'yesterday') {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yKey = toDateKey(y);
    return { startDateKey: yKey, endDateKey: yKey };
  }

  if (range === 'last_7_days') {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return { startDateKey: toDateKey(d), endDateKey: todayKey };
  }

  if (range === 'last_30_days') {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return { startDateKey: toDateKey(d), endDateKey: todayKey };
  }

  if (range === 'this_week') {
    const dayOfWeek = today.getDay(); // 0 is Sun, 6 is Sat
    const start = new Date(today);
    // In BD academic context, Saturday is first day:
    const diff = (dayOfWeek + 1) % 7;
    start.setDate(today.getDate() - diff);
    return { startDateKey: toDateKey(start), endDateKey: todayKey };
  }

  if (range === 'this_month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { startDateKey: toDateKey(start), endDateKey: todayKey };
  }

  if (range === 'last_3_months') {
    const start = new Date(today.getFullYear(), today.getMonth() - 3, today.getDate());
    return { startDateKey: toDateKey(start), endDateKey: todayKey };
  }

  if (range === 'last_6_months') {
    const start = new Date(today.getFullYear(), today.getMonth() - 6, today.getDate());
    return { startDateKey: toDateKey(start), endDateKey: todayKey };
  }

  if (range === 'this_year') {
    const start = new Date(today.getFullYear(), 0, 1);
    return { startDateKey: toDateKey(start), endDateKey: todayKey };
  }

  // all_time default
  return { startDateKey: '2020-01-01', endDateKey: todayKey };
}

export interface DailyAggregatedStudyPoint {
  dateKey: string;
  displayDate: string;
  actualMinutes: number;
  actualHours: number;
  completedSessions: number;
  tasksCompleted: number;
}

export function aggregateDailyStudyHistory(
  focusSessions: FocusSession[],
  tasks: StudyTask[],
  bounds: DateRangeBounds,
  language: AppLanguage,
  weekRoutine?: WeekRoutine | null,
  completedRoutineIdsByDate?: Record<string, string[]>
): DailyAggregatedStudyPoint[] {
  const map = new Map<string, { minutes: number; sessions: number; tasks: number }>();

  // Collect from focus sessions
  for (const fs of focusSessions) {
    if (fs.dateKey >= bounds.startDateKey && fs.dateKey <= bounds.endDateKey) {
      const existing = map.get(fs.dateKey) || { minutes: 0, sessions: 0, tasks: 0 };
      const mins = fs.actualMinutes || (fs.outcome === 'completed' ? fs.plannedMinutes : 0);
      existing.minutes += mins;
      if (fs.outcome === 'completed') {
        existing.sessions += 1;
      }
      map.set(fs.dateKey, existing);
    }
  }

  // Collect from completed routine study sessions
  if (weekRoutine && weekRoutine.days && completedRoutineIdsByDate) {
    for (const [dateKey, sessionIds] of Object.entries(completedRoutineIdsByDate)) {
      if (dateKey >= bounds.startDateKey && dateKey <= bounds.endDateKey && sessionIds && sessionIds.length > 0) {
        const dayKey = getWeekdayNameUTC(dateKey);
        const dayEntry = weekRoutine.days[dayKey as WeekDayKey];
        if (dayEntry && dayEntry.studySessions) {
          for (const session of dayEntry.studySessions) {
            if (sessionIds.includes(session.id)) {
              const mins = computeRoutineSessionMinutes(session.startTime, session.endTime);
              const existing = map.get(dateKey) || { minutes: 0, sessions: 0, tasks: 0 };
              existing.minutes += mins;
              existing.sessions += 1;
              map.set(dateKey, existing);
            }
          }
        }
      }
    }
  }

  // Collect completed tasks
  for (const t of tasks) {
    if (t.status === 'completed' && t.updatedAt) {
      const taskDateKey = t.updatedAt.slice(0, 10);
      if (taskDateKey >= bounds.startDateKey && taskDateKey <= bounds.endDateKey) {
        const existing = map.get(taskDateKey) || { minutes: 0, sessions: 0, tasks: 0 };
        existing.tasks += 1;
        map.set(taskDateKey, existing);
      }
    }
  }

  const sortedDates = Array.from(map.keys()).sort();
  if (sortedDates.length === 0) {
    return [];
  }

  return sortedDates.map((dk) => {
    const data = map.get(dk)!;
    return {
      dateKey: dk,
      displayDate: formatLocalizedDate(dk, language, 'short'),
      actualMinutes: data.minutes,
      actualHours: Number((data.minutes / 60).toFixed(1)),
      completedSessions: data.sessions,
      tasksCompleted: data.tasks,
    };
  });
}

export interface SubjectStudyDistributionItem {
  subjectId: string;
  name: string;
  icon: string;
  color: string;
  minutes: number;
  hours: number;
  percentage: number;
  sessionsCount: number;
}

const PALETTE_COLORS = [
  '#E8D99C', // butter
  '#24231F', // charcoal
  '#8C8558', // olive
  '#A87B65', // clay
  '#C8B986', // warm sand
  '#5C584D', // soft dark
  '#D1A75B', // ochre
  '#9AA37B', // sage
];

export function aggregateSubjectDistribution(
  focusSessions: FocusSession[],
  subjects: Subject[],
  bounds: DateRangeBounds,
  weekRoutine?: WeekRoutine | null,
  completedRoutineIdsByDate?: Record<string, string[]>
): SubjectStudyDistributionItem[] {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const durationMap = new Map<string, { minutes: number; sessions: number }>();
  let totalMins = 0;

  for (const fs of focusSessions) {
    if (fs.dateKey >= bounds.startDateKey && fs.dateKey <= bounds.endDateKey) {
      const mins = fs.actualMinutes || (fs.outcome === 'completed' ? fs.plannedMinutes : 0);
      if (mins <= 0) continue;
      totalMins += mins;
      const existing = durationMap.get(fs.subjectId) || { minutes: 0, sessions: 0 };
      existing.minutes += mins;
      if (fs.outcome === 'completed') existing.sessions += 1;
      durationMap.set(fs.subjectId, existing);
    }
  }

  if (weekRoutine && weekRoutine.days && completedRoutineIdsByDate) {
    for (const [dateKey, sessionIds] of Object.entries(completedRoutineIdsByDate)) {
      if (dateKey >= bounds.startDateKey && dateKey <= bounds.endDateKey && sessionIds && sessionIds.length > 0) {
        const dayKey = getWeekdayNameUTC(dateKey);
        const dayEntry = weekRoutine.days[dayKey as WeekDayKey];
        if (dayEntry && dayEntry.studySessions) {
          for (const session of dayEntry.studySessions) {
            if (sessionIds.includes(session.id) && session.subjectId) {
              const mins = computeRoutineSessionMinutes(session.startTime, session.endTime);
              totalMins += mins;
              const existing = durationMap.get(session.subjectId) || { minutes: 0, sessions: 0 };
              existing.minutes += mins;
              existing.sessions += 1;
              durationMap.set(session.subjectId, existing);
            }
          }
        }
      }
    }
  }

  if (totalMins === 0) return [];

  const items: SubjectStudyDistributionItem[] = [];
  let colorIdx = 0;

  for (const [subId, data] of durationMap.entries()) {
    const sub = subjectMap.get(subId);
    items.push({
      subjectId: subId,
      name: sub ? sub.name : 'General Study',
      icon: sub?.icon || '📖',
      color: PALETTE_COLORS[colorIdx % PALETTE_COLORS.length],
      minutes: data.minutes,
      hours: Number((data.minutes / 60).toFixed(1)),
      percentage: Math.round((data.minutes / totalMins) * 100),
      sessionsCount: data.sessions,
    });
    colorIdx++;
  }

  return items.sort((a, b) => b.minutes - a.minutes);
}

export interface ActivityHeatmapDay {
  dateKey: string;
  intensityLevel: 0 | 1 | 2 | 3 | 4;
  minutes: number;
  hoursText: string;
  sessions: number;
  tasks: number;
}

export function generateCalendarHeatmap(
  focusSessions: FocusSession[],
  tasks: StudyTask[],
  daysCount = 84, // 12 weeks
  weekRoutine?: WeekRoutine | null,
  completedRoutineIdsByDate?: Record<string, string[]>
): ActivityHeatmapDay[] {
  const map = new Map<string, { minutes: number; sessions: number; tasks: number }>();

  for (const fs of focusSessions) {
    const mins = fs.actualMinutes || (fs.outcome === 'completed' ? fs.plannedMinutes : 0);
    const existing = map.get(fs.dateKey) || { minutes: 0, sessions: 0, tasks: 0 };
    existing.minutes += mins;
    if (fs.outcome === 'completed') existing.sessions += 1;
    map.set(fs.dateKey, existing);
  }

  if (weekRoutine && weekRoutine.days && completedRoutineIdsByDate) {
    for (const [dateKey, sessionIds] of Object.entries(completedRoutineIdsByDate)) {
      if (sessionIds && sessionIds.length > 0) {
        const dayKey = getWeekdayNameUTC(dateKey);
        const dayEntry = weekRoutine.days[dayKey as WeekDayKey];
        if (dayEntry && dayEntry.studySessions) {
          for (const session of dayEntry.studySessions) {
            if (sessionIds.includes(session.id)) {
              const mins = computeRoutineSessionMinutes(session.startTime, session.endTime);
              const existing = map.get(dateKey) || { minutes: 0, sessions: 0, tasks: 0 };
              existing.minutes += mins;
              existing.sessions += 1;
              map.set(dateKey, existing);
            }
          }
        }
      }
    }
  }

  for (const t of tasks) {
    if (t.status === 'completed' && t.updatedAt) {
      const dk = t.updatedAt.slice(0, 10);
      const existing = map.get(dk) || { minutes: 0, sessions: 0, tasks: 0 };
      existing.tasks += 1;
      map.set(dk, existing);
    }
  }

  const result: ActivityHeatmapDay[] = [];
  const today = new Date();

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dk = toDateKey(d);
    const data = map.get(dk) || { minutes: 0, sessions: 0, tasks: 0 };

    let intensity: 0 | 1 | 2 | 3 | 4 = 0;
    if (data.minutes > 0) {
      if (data.minutes < 45) intensity = 1;
      else if (data.minutes < 120) intensity = 2;
      else if (data.minutes < 240) intensity = 3;
      else intensity = 4;
    }

    const hrs = Math.floor(data.minutes / 60);
    const mins = data.minutes % 60;
    const hoursText = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;

    result.push({
      dateKey: dk,
      intensityLevel: intensity,
      minutes: data.minutes,
      hoursText,
      sessions: data.sessions,
      tasks: data.tasks,
    });
  }

  return result;
}
