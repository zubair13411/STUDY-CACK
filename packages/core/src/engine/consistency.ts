import { addDaysToDateKey, isValidDateKey } from '../dateUtils';
import type { FocusConsistencyResult, FocusSession, Habit, HabitConsistencyResult, HabitLog } from '../types';

export function calculateFocusConsistency(
  sessions: FocusSession[],
  todayKey: string,
  lookbackDays = 14
): FocusConsistencyResult {
  const safeSessions = Array.isArray(sessions) ? sessions : [];
  const safeLookback = Math.max(1, Math.min(60, Number.isFinite(lookbackDays) ? lookbackDays : 14));

  if (safeSessions.length === 0 || !isValidDateKey(todayKey)) {
    return {
      totalSessions: 0,
      completedSessions: 0,
      completionRatePercent: 0,
      totalFocusMinutes: 0,
      activeDaysLast14: 0,
      consistencyPercent: 0,
    };
  }

  const studySessions = safeSessions.filter(
    (s) => s && (s.mode === 'pomodoro' || s.mode === 'custom')
  );
  const totalSessions = studySessions.length;
  const completedSessions = studySessions.filter((s) => s.outcome === 'completed').length;
  const completionRatePercent = totalSessions > 0 ? Math.round((completedSessions / totalSessions) * 100) : 0;

  const totalFocusMinutes = studySessions.reduce((acc, s) => {
    const mins = Number.isFinite(s.actualMinutes) && s.actualMinutes > 0 ? s.actualMinutes : 0;
    return acc + mins;
  }, 0);

  const windowStart = addDaysToDateKey(todayKey, -(safeLookback - 1));
  const activeDates = new Set<string>();
  for (const s of studySessions) {
    if (
      s.outcome === 'completed' &&
      isValidDateKey(s.dateKey) &&
      s.dateKey >= windowStart &&
      s.dateKey <= todayKey
    ) {
      activeDates.add(s.dateKey);
    }
  }

  const activeDaysLast14 = activeDates.size;
  const consistencyPercent = Math.min(100, Math.round((activeDaysLast14 / safeLookback) * 100));

  return {
    totalSessions,
    completedSessions,
    completionRatePercent,
    totalFocusMinutes,
    activeDaysLast14,
    consistencyPercent,
  };
}

export function calculateHabitConsistency(
  habits: Habit[],
  logs: HabitLog[],
  todayKey: string
): HabitConsistencyResult[] {
  const safeHabits = Array.isArray(habits) ? habits.filter((h) => h && h.active) : [];
  const safeLogs = Array.isArray(logs) ? logs : [];
  if (safeHabits.length === 0 || !isValidDateKey(todayKey)) return [];

  const sevenDaysStart = addDaysToDateKey(todayKey, -6);

  return safeHabits.map((habit) => {
    const target = Math.max(1, Math.min(7, Number.isFinite(habit.targetDaysPerWeek) ? habit.targetDaysPerWeek : 3));
    const completedDates = new Set(
      safeLogs
        .filter((l) => l && l.habitId === habit.id && l.completed && isValidDateKey(l.dateKey))
        .map((l) => l.dateKey)
    );

    let completedLast7Days = 0;
    for (const dk of completedDates) {
      if (dk >= sevenDaysStart && dk <= todayKey) {
        completedLast7Days += 1;
      }
    }

    const weeklyAdherencePercent = Math.min(100, Math.round((completedLast7Days / target) * 100));

    // Gentle streak: count consecutive days ending today or yesterday (avoids punitive reset if today isn't logged yet)
    let gentleStreakDays = 0;
    const startOffset = completedDates.has(todayKey) ? 0 : 1;
    for (let i = startOffset; i < 60; i++) {
      const dk = addDaysToDateKey(todayKey, -i);
      if (completedDates.has(dk)) {
        gentleStreakDays += 1;
      } else {
        break;
      }
    }

    return {
      habitId: habit.id,
      title: habit.title,
      completedLast7Days,
      targetDaysPerWeek: target,
      weeklyAdherencePercent,
      gentleStreakDays,
    };
  });
}
