import { describe, expect, it } from 'vitest';
import {
  analyzeWorkloadCapacity,
  calculateFocusConsistency,
  calculateHabitConsistency,
  computeNextRevisionStep,
  DEFAULT_REVISION_INTERVALS,
  generateDeterministicRecommendations,
  isTimeInQuietHours,
  proposeAdaptiveSchedule,
  sanitizeIntervals,
  sortTasksByAdaptivePriority,
  type FocusSession,
  type Habit,
  type HabitLog,
  type RevisionPlan,
  type StudyTask,
} from '../../packages/core/src';

const makeTask = (overrides: Partial<StudyTask> = {}): StudyTask => ({
  id: 'tsk_1',
  ownerId: 'u1',
  subjectId: '',
  title: 'Sample Task',
  notes: '',
  kind: 'task',
  priority: 'medium',
  status: 'todo',
  dueDate: '2026-12-10',
  scheduledDate: '2026-12-08',
  estimatedMinutes: 60,
  recurrence: 'none',
  version: 1,
  createdAt: '2026-12-08T00:00:00.000Z',
  updatedAt: '2026-12-08T00:00:00.000Z',
  ...overrides,
});

describe('Deterministic Intelligence Engine', () => {
  it('handles empty and invalid inputs safely without division by zero', () => {
    const workload = analyzeWorkloadCapacity({
      tasks: [],
      todayKey: 'invalid-date',
      dailyAvailableMinutes: 0,
      preferredRestDay: 'friday',
    });
    expect(workload.todayPlannedMinutes).toBe(0);
    expect(workload.dailyAvailableMinutes).toBe(180);
    expect(workload.todayUtilizationPercent).toBe(0);

    const focus = calculateFocusConsistency([], '2026-12-08');
    expect(focus.completionRatePercent).toBe(0);
    expect(focus.consistencyPercent).toBe(0);

    expect(proposeAdaptiveSchedule([], { todayKey: '2026-12-08', dailyAvailableMinutes: 180, preferredRestDay: 'friday' })).toEqual([]);
    expect(calculateHabitConsistency([], [], '2026-12-08')).toEqual([]);
  });

  it('ranks tasks deterministically by deadline urgency and priority', () => {
    const tasks = [
      makeTask({ id: 'low', priority: 'low', dueDate: '2026-12-20' }),
      makeTask({ id: 'urgent', priority: 'high', dueDate: '2026-12-08' }),
      makeTask({ id: 'done', priority: 'high', dueDate: '2026-12-08', status: 'completed' }),
    ];
    const sorted = sortTasksByAdaptivePriority(tasks, '2026-12-08');
    expect(sorted.map((t) => t.id)).toEqual(['urgent', 'low', 'done']);
  });

  it('proposes adaptive rescheduling without mutating input tasks', () => {
    const tasks = [
      makeTask({ id: 't1', title: 'High Urgency Exam Prep', priority: 'high', dueDate: '2026-12-08', estimatedMinutes: 120 }),
      makeTask({ id: 't2', title: 'Optional Reading', priority: 'low', dueDate: '2026-12-14', estimatedMinutes: 90 }),
    ];
    const snapshot = JSON.stringify(tasks);
    const proposals = proposeAdaptiveSchedule(tasks, {
      todayKey: '2026-12-08',
      dailyAvailableMinutes: 150,
      preferredRestDay: 'friday',
    });

    expect(JSON.stringify(tasks)).toBe(snapshot);
    expect(proposals.length).toBe(1);
    expect(proposals[0].taskId).toBe('t2');
    expect(proposals[0].proposedScheduledDate).toBe('2026-12-09');
  });

  it('detects over-capacity days and consecutive demanding days', () => {
    const tasks = [
      makeTask({ id: 'd1', scheduledDate: '2026-12-08', estimatedMinutes: 180 }),
      makeTask({ id: 'd2', scheduledDate: '2026-12-09', estimatedMinutes: 160 }),
      makeTask({ id: 'd3', scheduledDate: '2026-12-10', estimatedMinutes: 170 }),
    ];
    const res = analyzeWorkloadCapacity({
      tasks,
      todayKey: '2026-12-08',
      dailyAvailableMinutes: 180,
      preferredRestDay: 'none',
    });
    expect(res.consecutiveDemandingDays).toBe(3);
    expect(res.statusLabel).toBe('elevated');
  });

  it('computes focus consistency and gentle non-punitive habit streaks', () => {
    const sessions: FocusSession[] = [
      {
        id: 'f1', ownerId: 'u1', subjectId: '', mode: 'pomodoro', plannedMinutes: 25,
        actualMinutes: 25, outcome: 'completed', startedAtIso: '2026-12-08T08:00:00Z',
        endedAtIso: '2026-12-08T08:25:00Z', dateKey: '2026-12-08', version: 1, createdAt: '', updatedAt: '',
      },
      {
        id: 'f2', ownerId: 'u1', subjectId: '', mode: 'pomodoro', plannedMinutes: 25,
        actualMinutes: 10, outcome: 'cancelled', startedAtIso: '2026-12-07T08:00:00Z',
        endedAtIso: '2026-12-07T08:10:00Z', dateKey: '2026-12-07', version: 1, createdAt: '', updatedAt: '',
      },
    ];
    const fStats = calculateFocusConsistency(sessions, '2026-12-08', 14);
    expect(fStats.completedSessions).toBe(1);
    expect(fStats.completionRatePercent).toBe(50);
    expect(fStats.totalFocusMinutes).toBe(35);

    const habits: Habit[] = [
      { id: 'h1', ownerId: 'u1', title: 'Read 15m', category: 'reading', targetDaysPerWeek: 5, active: true, version: 1, createdAt: '', updatedAt: '' },
    ];
    const logs: HabitLog[] = [
      { id: 'l1', ownerId: 'u1', habitId: 'h1', dateKey: '2026-12-06', completed: true, version: 1, createdAt: '', updatedAt: '' },
      { id: 'l2', ownerId: 'u1', habitId: 'h1', dateKey: '2026-12-07', completed: true, version: 1, createdAt: '', updatedAt: '' },
    ];
    const hStats = calculateHabitConsistency(habits, logs, '2026-12-08');
    // Still preserves yesterday's 2-day streak before today is logged
    expect(hStats[0].gentleStreakDays).toBe(2);
    expect(hStats[0].weeklyAdherencePercent).toBe(40);
  });

  it('advances spaced revision intervals deterministically and sanitizes invalid intervals', () => {
    expect(sanitizeIntervals([])).toEqual(DEFAULT_REVISION_INTERVALS);
    const plan: Pick<RevisionPlan, 'intervalsDays' | 'currentStepIndex' | 'completedReviewsCount'> = {
      intervalsDays: [1, 3, 7, 14, 30],
      currentStepIndex: 1,
      completedReviewsCount: 1,
    };
    const next = computeNextRevisionStep(plan, '2026-12-08');
    expect(next.nextStepIndex).toBe(2);
    expect(next.nextReviewDate).toBe('2026-12-11');
    expect(next.completedReviewsCount).toBe(2);
  });

  it('generates explainable recommendations and respects midnight-spanning quiet hours', () => {
    const recs = generateDeterministicRecommendations({
      todayKey: '2026-12-08',
      dailyAvailableMinutes: 120,
      preferredRestDay: 'friday',
      tasks: [makeTask({ estimatedMinutes: 180 })],
      focusSessions: [],
      revisionPlans: [],
      exams: [],
      wellbeingCheckins: [],
    });
    expect(recs.some((r) => r.category === 'workload')).toBe(true);
    expect(recs[0].explanation.length).toBeGreaterThan(20);

    expect(isTimeInQuietHours('23:30', '22:00', '07:00', true)).toBe(true);
    expect(isTimeInQuietHours('14:00', '22:00', '07:00', true)).toBe(false);
    expect(isTimeInQuietHours('23:30', '22:00', '07:00', false)).toBe(false);
  });
});
