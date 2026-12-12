import { addDaysToDateKey, diffDaysBetweenKeys, isValidDateKey } from '../dateUtils';
import type { Exam, RevisionPlan } from '../types';

export const DEFAULT_REVISION_INTERVALS = [1, 3, 7, 14, 30];

export function sanitizeIntervals(intervals: number[] | undefined): number[] {
  if (!Array.isArray(intervals) || intervals.length === 0) {
    return [...DEFAULT_REVISION_INTERVALS];
  }
  const clean = intervals
    .filter((n) => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 180)
    .map((n) => Math.round(n));
  return clean.length > 0 ? clean.slice(0, 10) : [...DEFAULT_REVISION_INTERVALS];
}

export interface RevisionStepAdvance {
  nextStepIndex: number;
  nextReviewDate: string;
  lastReviewedDate: string;
  completedReviewsCount: number;
}

export function computeNextRevisionStep(
  plan: Pick<RevisionPlan, 'intervalsDays' | 'currentStepIndex' | 'completedReviewsCount'>,
  reviewedOnDateKey: string
): RevisionStepAdvance {
  const safeIntervals = sanitizeIntervals(plan.intervalsDays);
  const safeDate = isValidDateKey(reviewedOnDateKey) ? reviewedOnDateKey : new Date().toISOString().slice(0, 10);
  const safeIndex = Math.max(0, Math.min(safeIntervals.length - 1, Number.isFinite(plan.currentStepIndex) ? plan.currentStepIndex : 0));
  const intervalDays = safeIntervals[safeIndex] ?? 7;

  const nextStepIndex = Math.min(safeIntervals.length - 1, safeIndex + 1);
  const nextReviewDate = addDaysToDateKey(safeDate, intervalDays);
  const completedReviewsCount = (Number.isFinite(plan.completedReviewsCount) ? plan.completedReviewsCount : 0) + 1;

  return {
    nextStepIndex,
    nextReviewDate,
    lastReviewedDate: safeDate,
    completedReviewsCount,
  };
}

export function getDueRevisionPlans(plans: RevisionPlan[], todayKey: string): RevisionPlan[] {
  if (!Array.isArray(plans) || !isValidDateKey(todayKey)) return [];
  return plans
    .filter((p) => p && isValidDateKey(p.nextReviewDate) && p.nextReviewDate <= todayKey)
    .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
}

export function getExamCountdownDays(exam: Exam, todayKey: string): number {
  if (!exam || !isValidDateKey(exam.examDate) || !isValidDateKey(todayKey)) return 0;
  return diffDaysBetweenKeys(todayKey, exam.examDate);
}
