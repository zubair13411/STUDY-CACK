import { describe, expect, it } from 'vitest';
import {
  analyzeDailyAlgorithmicSignals,
  buildDailyMotivationPopup,
  calculateDailyProgressPercentage,
  classifyMotivationTier,
  classifyProgressBracket,
  computeStudyStreakDays,
  detectTimeWindow,
  drawUniqueDailyQuote,
  getSavedQuotes,
  toggleSavedQuote,
  type FocusSession,
  type Habit,
  type HabitLog,
  type MotivationTier,
  type RevisionPlan,
  type RoutineStudySession,
  type StudyTask,
  type Subject,
} from '../../packages/core/src';

const sampleSubject: Subject = {
  id: 'sub_phys',
  ownerId: 'u1',
  name: 'Physics',
  code: 'PHY',
  colorToken: 'butter',
  weeklyTargetMinutes: 240,
  archived: false,
  version: 1,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

const makeTask = (
  id: string,
  priority: 'low' | 'medium' | 'high',
  status: 'todo' | 'completed',
  date = '2026-12-10'
): StudyTask => ({
  id,
  ownerId: 'u1',
  subjectId: 'sub_phys',
  title: `Task ${id}`,
  notes: '',
  kind: 'task',
  priority,
  status,
  dueDate: date,
  scheduledDate: date,
  estimatedMinutes: 30,
  recurrence: 'none',
  version: 1,
  createdAt: `${date}T08:00:00Z`,
  updatedAt: `${date}T10:00:00Z`,
});

const makeFocus = (id: string, dateKey: string, minutes: number): FocusSession => ({
  id,
  ownerId: 'u1',
  subjectId: 'sub_phys',
  mode: 'pomodoro',
  plannedMinutes: minutes,
  actualMinutes: minutes,
  outcome: 'completed',
  startedAtIso: `${dateKey}T09:00:00Z`,
  endedAtIso: `${dateKey}T09:45:00Z`,
  dateKey,
  version: 1,
  createdAt: `${dateKey}T09:45:00Z`,
  updatedAt: `${dateKey}T09:45:00Z`,
});

describe('Algorithmic Daily Progress & Motivation Engine', () => {
  it('computes accurate percentage across routine sessions, tasks, and focus fallback', () => {
    expect(
      calculateDailyProgressPercentage({
        routineSessionsCount: 4,
        completedRoutineSessionsCount: 4,
        tasksCount: 2,
        completedTasksCount: 2,
        focusMinutesToday: 0,
        dailyCapacityMinutes: 180,
      })
    ).toEqual({ percent: 100, completedItems: 6, totalItems: 6 });

    expect(
      calculateDailyProgressPercentage({
        routineSessionsCount: 0,
        completedRoutineSessionsCount: 0,
        tasksCount: 0,
        completedTasksCount: 0,
        focusMinutesToday: 90,
        dailyCapacityMinutes: 180,
      })
    ).toEqual({ percent: 50, completedItems: 90, totalItems: 180 });
  });

  it('classifies daily tiers, granular brackets, and time-of-day windows accurately', () => {
    expect(classifyMotivationTier(100)).toBe('celebration');
    expect(classifyMotivationTier(90)).toBe('celebration');
    expect(classifyMotivationTier(80)).toBe('momentum');
    expect(classifyMotivationTier(30)).toBe('momentum');
    expect(classifyMotivationTier(29)).toBe('compassion');
    expect(classifyMotivationTier(0)).toBe('compassion');

    expect(classifyProgressBracket(100)).toBe('peak');
    expect(classifyProgressBracket(92)).toBe('excellence');
    expect(classifyProgressBracket(75)).toBe('strong_finish');
    expect(classifyProgressBracket(40)).toBe('steady_build');
    expect(classifyProgressBracket(15)).toBe('slow_start');
    expect(classifyProgressBracket(0)).toBe('fresh_slate');

    expect(detectTimeWindow(8)).toBe('morning');
    expect(detectTimeWindow(14)).toBe('afternoon');
    expect(detectTimeWindow(19)).toBe('evening');
    expect(detectTimeWindow(23)).toBe('night');
  });

  it('computes multi-factor signals, study streak, trajectory, and algorithmic next micro-step', () => {
    const routineSessions: RoutineStudySession[] = [
      {
        id: 'rs1',
        subjectId: 'sub_phys',
        startTime: '16:00',
        endTime: '17:00',
        chapterName: 'Waves',
        notes: '',
        reminderMinutesBefore: 10,
        alarmEnabled: false,
      },
      {
        id: 'rs2',
        subjectId: 'sub_phys',
        startTime: '19:00',
        endTime: '20:00',
        chapterName: 'Optics',
        notes: '',
        reminderMinutesBefore: 10,
        alarmEnabled: false,
      },
    ];

    const todaysTasks: StudyTask[] = [
      makeTask('t1', 'high', 'completed', '2026-12-10'),
      makeTask('t2', 'high', 'todo', '2026-12-10'),
    ];

    const focusSessions: FocusSession[] = [
      makeFocus('f1', '2026-12-10', 60),
      makeFocus('f2', '2026-12-09', 25),
      makeFocus('f3', '2026-12-08', 25),
    ];

    const habits: Habit[] = [
      {
        id: 'h1',
        ownerId: 'u1',
        title: 'Revise Notes',
        category: 'study',
        targetDaysPerWeek: 5,
        active: true,
        version: 1,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];
    const habitLogs: HabitLog[] = [
      {
        id: 'hl1',
        ownerId: 'u1',
        habitId: 'h1',
        dateKey: '2026-12-10',
        completed: true,
        version: 1,
        createdAt: '2026-12-10T09:00:00Z',
        updatedAt: '2026-12-10T09:00:00Z',
      },
    ];

    const revisions: RevisionPlan[] = [
      {
        id: 'r1',
        ownerId: 'u1',
        subjectId: 'sub_phys',
        topic: 'Gauss Law',
        intervalsDays: [1, 3, 7],
        currentStepIndex: 0,
        nextReviewDate: '2026-12-10',
        lastReviewedDate: '',
        completedReviewsCount: 0,
        version: 1,
        createdAt: '2026-12-05T00:00:00Z',
        updatedAt: '2026-12-05T00:00:00Z',
      },
    ];

    expect(
      computeStudyStreakDays(focusSessions, todaysTasks, habitLogs, '2026-12-10', 1)
    ).toBe(3);

    const analysis = analyzeDailyAlgorithmicSignals({
      todayKey: '2026-12-10',
      hourOfDay: 15,
      routineSessions,
      completedRoutineSessionIds: ['rs1'],
      todaysTasks,
      allTasks: todaysTasks,
      focusSessions,
      dailyCapacityMinutes: 120,
      habits,
      habitLogs,
      revisionPlans: revisions,
      subjects: [sampleSubject],
      language: 'en',
    });

    expect(analysis.breakdown.rawPercent).toBe(50);
    expect(analysis.breakdown.highPriorityDone).toBe(1);
    expect(analysis.breakdown.highPriorityTotal).toBe(2);
    expect(analysis.breakdown.activeStudyStreakDays).toBe(3);
    expect(analysis.breakdown.trajectory).toBe('rising');
    expect(analysis.breakdown.timeWindow).toBe('afternoon');
    expect(analysis.breakdown.weightedScore).toBeGreaterThan(0);
    expect(analysis.nextMicroStep.type).toBe('high_priority_task');
    expect(analysis.nextMicroStep.route).toBe('/app/planner');

    const fullPopup = buildDailyMotivationPopup({
      percent: 50,
      language: 'bn',
      uidScope: 'algo_u1',
      studentName: 'Nadia Islam',
      algorithmic: {
        todayKey: '2026-12-10',
        hourOfDay: 15,
        routineSessions,
        completedRoutineSessionIds: ['rs1'],
        todaysTasks,
        allTasks: todaysTasks,
        focusSessions,
        dailyCapacityMinutes: 120,
        habits,
        habitLogs,
        revisionPlans: revisions,
        subjects: [sampleSubject],
        language: 'bn',
      },
    });
    expect(fullPopup.tier).toBe('momentum');
    expect(fullPopup.secondaryMessage).toMatch(/[\u0980-\u09FF]/);
    expect(fullPopup.contextualCoachNote).toMatch(/[\u0980-\u09FF]/);
  });

  it('persists quote bookmarks cleanly per user scope', () => {
    const scope = `bookmark_test_${Date.now()}`;
    expect(getSavedQuotes(scope)).toEqual([]);

    const added = toggleSavedQuote(
      {
        id: 'cel_01',
        tier: 'celebration',
        theme: 'consistency',
        en: 'Excellence is not an act, but a habit.',
        bn: 'উৎকর্ষতা কোনো একদিনের কাজ নয়, বরং এটি একটি নিয়মিত অভ্যাস।',
        authorEn: 'Aristotle',
        authorBn: 'অ্যারিস্টটল',
      },
      scope
    );
    expect(added.isNowSaved).toBe(true);
    expect(added.saved.length).toBe(1);

    const removed = toggleSavedQuote(added.saved[0], scope);
    expect(removed.isNowSaved).toBe(false);
    expect(removed.saved.length).toBe(0);
  });

  it('guarantees 30 unique non-repeating quotes per tier even with theme affinity and across reshuffles', () => {
    const tiers: MotivationTier[] = ['celebration', 'momentum', 'compassion'];
    for (const tier of tiers) {
      const uidScope = `unique_algo_${tier}_${Date.now()}`;
      const seen = new Set<string>();
      let lastId = '';
      for (let i = 0; i < 30; i += 1) {
        const q = drawUniqueDailyQuote(tier, uidScope, 'resilience');
        expect(seen.has(q.id)).toBe(false);
        seen.add(q.id);
        lastId = q.id;
      }
      expect(seen.size).toBe(30);

      const boundaryNext = drawUniqueDailyQuote(tier, uidScope, 'discipline');
      expect(boundaryNext.id).not.toBe(lastId);
    }
  });
});
