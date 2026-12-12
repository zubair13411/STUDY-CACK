import { addDaysToDateKey, isPreferredRestDay, isValidDateKey } from '../dateUtils';
import type { DailyWorkloadSummary, RestDay, StudyTask, WorkloadAnalysisResult } from '../types';

export interface WorkloadAnalysisInput {
  tasks: StudyTask[];
  todayKey: string;
  dailyAvailableMinutes: number;
  preferredRestDay: RestDay;
  windowDays?: number;
}

export function analyzeWorkloadCapacity(input: WorkloadAnalysisInput): WorkloadAnalysisResult {
  const safeCapacity = Math.max(
    30,
    Number.isFinite(input.dailyAvailableMinutes) && input.dailyAvailableMinutes > 0
      ? input.dailyAvailableMinutes
      : 180
  );
  const windowDays = Math.max(1, Math.min(14, input.windowDays ?? 7));
  const safeTasks = Array.isArray(input.tasks) ? input.tasks : [];

  if (!isValidDateKey(input.todayKey)) {
    return {
      todayPlannedMinutes: 0,
      dailyAvailableMinutes: safeCapacity,
      todayUtilizationPercent: 0,
      weeklyPlannedMinutes: 0,
      weeklyAvailableMinutes: safeCapacity * windowDays,
      unfinishedTaskCount: 0,
      overdueTaskCount: 0,
      consecutiveDemandingDays: 0,
      statusLabel: 'light',
      dailyBreakdown: [],
    };
  }

  const openTasks = safeTasks.filter((t) => t && t.status !== 'completed');
  const overdueTaskCount = openTasks.filter(
    (t) => isValidDateKey(t.dueDate) && t.dueDate < input.todayKey
  ).length;

  const dailyBreakdown: DailyWorkloadSummary[] = [];
  let weeklyPlannedMinutes = 0;
  let weeklyAvailableMinutes = 0;
  let currentStreak = 0;
  let maxConsecutiveDemanding = 0;

  for (let i = 0; i < windowDays; i++) {
    const dk = addDaysToDateKey(input.todayKey, i);
    const isRest = isPreferredRestDay(dk, input.preferredRestDay);
    const dayCapacity = isRest ? Math.round(safeCapacity * 0.25) : safeCapacity;

    const tasksForDay = openTasks.filter((t) => t.scheduledDate === dk);
    const plannedMinutes = tasksForDay.reduce(
      (sum, t) => sum + (Number.isFinite(t.estimatedMinutes) && t.estimatedMinutes > 0 ? t.estimatedMinutes : 0),
      0
    );

    const ratio = dayCapacity > 0 ? plannedMinutes / dayCapacity : 0;
    const isOver = plannedMinutes > dayCapacity;

    if (ratio >= 0.85) {
      currentStreak += 1;
      maxConsecutiveDemanding = Math.max(maxConsecutiveDemanding, currentStreak);
    } else {
      currentStreak = 0;
    }

    weeklyPlannedMinutes += plannedMinutes;
    weeklyAvailableMinutes += dayCapacity;

    dailyBreakdown.push({
      dateKey: dk,
      plannedMinutes,
      availableMinutes: dayCapacity,
      utilizationRatio: Number(ratio.toFixed(2)),
      isOverCapacity: isOver,
      isRestDay: isRest,
      taskCount: tasksForDay.length,
    });
  }

  const todaySummary = dailyBreakdown[0] ?? {
    plannedMinutes: 0,
    availableMinutes: safeCapacity,
  };
  const todayUtilizationPercent =
    todaySummary.availableMinutes > 0
      ? Math.round((todaySummary.plannedMinutes / todaySummary.availableMinutes) * 100)
      : 0;

  let statusLabel: WorkloadAnalysisResult['statusLabel'] = 'balanced';
  if (todayUtilizationPercent > 100 || dailyBreakdown.some((d) => d.isOverCapacity)) {
    statusLabel = 'over_capacity';
  } else if (todayUtilizationPercent >= 80 || maxConsecutiveDemanding >= 3) {
    statusLabel = 'elevated';
  } else if (todayUtilizationPercent < 35 && openTasks.length <= 1) {
    statusLabel = 'light';
  }

  return {
    todayPlannedMinutes: todaySummary.plannedMinutes,
    dailyAvailableMinutes: todaySummary.availableMinutes,
    todayUtilizationPercent,
    weeklyPlannedMinutes,
    weeklyAvailableMinutes,
    unfinishedTaskCount: openTasks.length,
    overdueTaskCount,
    consecutiveDemandingDays: maxConsecutiveDemanding,
    statusLabel,
    dailyBreakdown,
  };
}
