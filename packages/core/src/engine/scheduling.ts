import { addDaysToDateKey, diffDaysBetweenKeys, isPreferredRestDay, isValidDateKey } from '../dateUtils';
import { formatLocalizedDate, formatMinutes, formatRestDay } from '../i18n/formatters';
import { t } from '../i18n/index';
import type { AppLanguage, RestDay, ScheduledTaskProposal, StudyTask } from '../types';

const PRIORITY_WEIGHT: Record<StudyTask['priority'], number> = {
  high: 30,
  medium: 18,
  low: 8,
};

export function computeTaskUrgencyScore(task: StudyTask, todayKey: string): number {
  if (!task || task.status === 'completed') return 0;
  const dueValid = isValidDateKey(task.dueDate);
  const daysUntilDue = dueValid ? diffDaysBetweenKeys(todayKey, task.dueDate) : 14;
  const priorityScore = PRIORITY_WEIGHT[task.priority] ?? 8;

  let deadlineScore = 5;
  if (daysUntilDue < 0) {
    deadlineScore = 60 + Math.min(30, Math.abs(daysUntilDue) * 3);
  } else if (daysUntilDue === 0) {
    deadlineScore = 50;
  } else if (daysUntilDue <= 2) {
    deadlineScore = 38;
  } else if (daysUntilDue <= 7) {
    deadlineScore = 24;
  } else {
    deadlineScore = Math.max(4, 20 - daysUntilDue);
  }

  return priorityScore + deadlineScore;
}

export function sortTasksByAdaptivePriority(tasks: StudyTask[], todayKey: string): StudyTask[] {
  if (!Array.isArray(tasks) || tasks.length === 0) return [];
  return [...tasks].sort((a, b) => {
    if (a.status === 'completed' && b.status !== 'completed') return 1;
    if (a.status !== 'completed' && b.status === 'completed') return -1;
    const scoreDiff = computeTaskUrgencyScore(b, todayKey) - computeTaskUrgencyScore(a, todayKey);
    if (scoreDiff !== 0) return scoreDiff;
    return a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title);
  });
}

export interface AdaptiveScheduleOptions {
  todayKey: string;
  dailyAvailableMinutes: number;
  preferredRestDay: RestDay;
  horizonDays?: number;
  language?: AppLanguage;
}

/**
 * Deterministically proposes reschedule suggestions when a day exceeds capacity
 * or lands on a preferred rest day. Never mutates tasks directly.
 */
export function proposeAdaptiveSchedule(
  tasks: StudyTask[],
  options: AdaptiveScheduleOptions
): ScheduledTaskProposal[] {
  if (!Array.isArray(tasks) || tasks.length === 0 || !isValidDateKey(options.todayKey)) {
    return [];
  }

  const language: AppLanguage = options.language === 'bn' ? 'bn' : 'en';
  const catalog = t(language);
  const safeCapacity = Math.max(30, Number.isFinite(options.dailyAvailableMinutes) ? options.dailyAvailableMinutes : 180);
  const horizon = Math.max(3, Math.min(21, options.horizonDays ?? 7));

  const openTasks = tasks.filter(
    (t) => t && t.status !== 'completed' && Number.isFinite(t.estimatedMinutes) && t.estimatedMinutes > 0
  );
  if (openTasks.length === 0) return [];

  const dayLoads = new Map<string, number>();
  for (let i = 0; i < horizon; i++) {
    const dk = addDaysToDateKey(options.todayKey, i);
    dayLoads.set(dk, 0);
  }

  for (const task of openTasks) {
    const cur = dayLoads.get(task.scheduledDate) ?? 0;
    dayLoads.set(task.scheduledDate, cur + Math.max(5, task.estimatedMinutes));
  }

  const proposals: ScheduledTaskProposal[] = [];

  for (let i = 0; i < horizon; i++) {
    const dayKey = addDaysToDateKey(options.todayKey, i);
    const isRest = isPreferredRestDay(dayKey, options.preferredRestDay);
    const effectiveLimit = isRest ? Math.round(safeCapacity * 0.25) : safeCapacity;
    let load = dayLoads.get(dayKey) ?? 0;

    if (load <= effectiveLimit) continue;

    // Candidate tasks scheduled on this overloaded day: lowest urgency first
    const dayTasks = openTasks
      .filter((t) => t.scheduledDate === dayKey)
      .sort((a, b) => computeTaskUrgencyScore(a, options.todayKey) - computeTaskUrgencyScore(b, options.todayKey));

    for (const candidate of dayTasks) {
      if (load <= effectiveLimit) break;
      const mins = Math.max(5, candidate.estimatedMinutes);

      // Find the earliest upcoming day before or near dueDate with spare capacity
      let targetDay: string | null = null;
      for (let offset = 1; offset < horizon; offset++) {
        const candidateDay = addDaysToDateKey(dayKey, offset);
        if (isPreferredRestDay(candidateDay, options.preferredRestDay)) continue;
        const candidateLoad = dayLoads.get(candidateDay) ?? 0;
        if (candidateLoad + mins <= safeCapacity) {
          targetDay = candidateDay;
          break;
        }
      }

      if (targetDay && targetDay !== candidate.scheduledDate) {
        load -= mins;
        dayLoads.set(dayKey, load);
        dayLoads.set(targetDay, (dayLoads.get(targetDay) ?? 0) + mins);

        const targetLabel = formatLocalizedDate(targetDay, language, 'short');
        const dayLabel = formatLocalizedDate(dayKey, language, 'short');
        const restDayLabel = formatRestDay(options.preferredRestDay, catalog);
        const capLabel = formatMinutes(safeCapacity, language, catalog.common.minuteUnitShort);

        const reason =
          language === 'bn'
            ? isRest
              ? `কাজটি আপনার পছন্দের বিশ্রামের দিনে (${restDayLabel}) নির্ধারিত রয়েছে। ${targetLabel} তারিখে সরিয়ে নিলে বিশ্রাম সুরক্ষিত থাকবে।`
              : `${dayLabel} তারিখের কাজ আপনার দৈনিক ${capLabel} সামর্থ্য ছাড়িয়ে গেছে। তুলনামূলক কম জরুরি এই কাজটি ${targetLabel} তারিখে সরালে সপ্তাহে ভারসাম্য থাকবে।`
            : isRest
              ? `Scheduled on your preferred rest day (${options.preferredRestDay}). Moving to ${targetDay} preserves rest.`
              : `${dayKey} exceeds your ${safeCapacity}m daily capacity. Moving this lower-urgency task to ${targetDay} balances your week.`;

        proposals.push({
          taskId: candidate.id,
          title: candidate.title,
          currentScheduledDate: candidate.scheduledDate,
          proposedScheduledDate: targetDay,
          urgencyScore: computeTaskUrgencyScore(candidate, options.todayKey),
          reason,
        });
      }
    }
  }

  return proposals;
}
