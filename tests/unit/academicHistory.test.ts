import { describe, it, expect } from 'vitest';
import {
  getDateRangeBounds,
  aggregateDailyStudyHistory,
  aggregateSubjectDistribution,
  generateCalendarHeatmap,
} from '../../packages/features/src/app/academicHistory/historyDataAggregation';
import type { FocusSession, StudyTask, Subject } from '../../packages/core/src';

describe('Academic History Data Aggregation', () => {
  it('correctly calculates date range bounds for standard periods', () => {
    const todayBounds = getDateRangeBounds('today');
    expect(todayBounds.startDateKey).toBe(todayBounds.endDateKey);

    const sevenDayBounds = getDateRangeBounds('last_7_days');
    expect(sevenDayBounds.startDateKey <= sevenDayBounds.endDateKey).toBe(true);

    const customBounds = getDateRangeBounds('custom', '2026-01-01', '2026-01-31');
    expect(customBounds.startDateKey).toBe('2026-01-01');
    expect(customBounds.endDateKey).toBe('2026-01-31');
  });

  it('aggregates daily study duration and completed sessions accurately', () => {
    const mockSessions: FocusSession[] = [
      {
        id: 'fs1',
        ownerId: 'u1',
        subjectId: 'sub1',
        mode: 'pomodoro',
        plannedMinutes: 25,
        actualMinutes: 25,
        outcome: 'completed',
        startedAtIso: '2026-05-10T10:00:00.000Z',
        endedAtIso: '2026-05-10T10:25:00.000Z',
        dateKey: '2026-05-10',
        version: 1,
        createdAt: '2026-05-10T10:00:00.000Z',
        updatedAt: '2026-05-10T10:25:00.000Z',
      },
      {
        id: 'fs2',
        ownerId: 'u1',
        subjectId: 'sub2',
        mode: 'custom',
        plannedMinutes: 60,
        actualMinutes: 50,
        outcome: 'completed',
        startedAtIso: '2026-05-10T14:00:00.000Z',
        endedAtIso: '2026-05-10T14:50:00.000Z',
        dateKey: '2026-05-10',
        version: 1,
        createdAt: '2026-05-10T14:00:00.000Z',
        updatedAt: '2026-05-10T14:50:00.000Z',
      },
      {
        id: 'fs3',
        ownerId: 'u1',
        subjectId: 'sub1',
        mode: 'pomodoro',
        plannedMinutes: 25,
        actualMinutes: 5,
        outcome: 'cancelled',
        startedAtIso: '2026-05-10T16:00:00.000Z',
        endedAtIso: '2026-05-10T16:05:00.000Z',
        dateKey: '2026-05-10',
        version: 1,
        createdAt: '2026-05-10T16:00:00.000Z',
        updatedAt: '2026-05-10T16:05:00.000Z',
      },
    ];

    const mockTasks: StudyTask[] = [
      {
        id: 't1',
        ownerId: 'u1',
        subjectId: 'sub1',
        title: 'Review Chapter 3',
        notes: '',
        kind: 'task',
        priority: 'high',
        status: 'completed',
        dueDate: '2026-05-10',
        scheduledDate: '2026-05-10',
        estimatedMinutes: 30,
        recurrence: 'none',
        version: 1,
        createdAt: '2026-05-10T09:00:00.000Z',
        updatedAt: '2026-05-10T11:00:00.000Z',
      },
    ];

    const bounds = { startDateKey: '2026-05-01', endDateKey: '2026-05-31' };
    const points = aggregateDailyStudyHistory(mockSessions, mockTasks, bounds, 'en');

    expect(points.length).toBe(1);
    expect(points[0].dateKey).toBe('2026-05-10');
    // Total minutes = 25 + 50 + 5 = 80
    expect(points[0].actualMinutes).toBe(80);
    expect(points[0].actualHours).toBe(1.3);
    // Completed sessions = 2 (1 was cancelled)
    expect(points[0].completedSessions).toBe(2);
    // Tasks completed = 1
    expect(points[0].tasksCompleted).toBe(1);
  });

  it('calculates subject distribution proportions correctly', () => {
    const mockSessions: FocusSession[] = [
      {
        id: 'fs1',
        ownerId: 'u1',
        subjectId: 'sub_math',
        mode: 'pomodoro',
        plannedMinutes: 60,
        actualMinutes: 60,
        outcome: 'completed',
        startedAtIso: '2026-05-10T10:00:00.000Z',
        endedAtIso: '2026-05-10T11:00:00.000Z',
        dateKey: '2026-05-10',
        version: 1,
        createdAt: '2026-05-10T10:00:00.000Z',
        updatedAt: '2026-05-10T11:00:00.000Z',
      },
      {
        id: 'fs2',
        ownerId: 'u1',
        subjectId: 'sub_phys',
        mode: 'pomodoro',
        plannedMinutes: 180,
        actualMinutes: 180,
        outcome: 'completed',
        startedAtIso: '2026-05-10T12:00:00.000Z',
        endedAtIso: '2026-05-10T15:00:00.000Z',
        dateKey: '2026-05-10',
        version: 1,
        createdAt: '2026-05-10T12:00:00.000Z',
        updatedAt: '2026-05-10T15:00:00.000Z',
      },
    ];

    const mockSubjects: Subject[] = [
      {
        id: 'sub_math',
        ownerId: 'u1',
        name: 'Mathematics',
        code: 'MATH',
        colorToken: 'butter',
        weeklyTargetMinutes: 200,
        archived: false,
        icon: '📐',
        version: 1,
        createdAt: '2026-05-01T00:00:00.000Z',
        updatedAt: '2026-05-01T00:00:00.000Z',
      },
      {
        id: 'sub_phys',
        ownerId: 'u1',
        name: 'Physics',
        code: 'PHYS',
        colorToken: 'olive',
        weeklyTargetMinutes: 200,
        archived: false,
        icon: '⚛️',
        version: 1,
        createdAt: '2026-05-01T00:00:00.000Z',
        updatedAt: '2026-05-01T00:00:00.000Z',
      },
    ];

    const bounds = { startDateKey: '2026-05-01', endDateKey: '2026-05-31' };
    const items = aggregateSubjectDistribution(mockSessions, mockSubjects, bounds);

    expect(items.length).toBe(2);
    // Physics has 180m, Math has 60m => Total = 240m
    // Physics = 75%, Math = 25%
    expect(items[0].name).toBe('Physics');
    expect(items[0].percentage).toBe(75);
    expect(items[1].name).toBe('Mathematics');
    expect(items[1].percentage).toBe(25);
  });

  it('generates heatmap intensity levels cleanly based on minutes thresholds', () => {
    const today = new Date().toISOString().slice(0, 10);
    const mockSessions: FocusSession[] = [
      {
        id: 'fs1',
        ownerId: 'u1',
        subjectId: 'sub1',
        mode: 'pomodoro',
        plannedMinutes: 150,
        actualMinutes: 150,
        outcome: 'completed',
        startedAtIso: `${today}T10:00:00.000Z`,
        endedAtIso: `${today}T12:30:00.000Z`,
        dateKey: today,
        version: 1,
        createdAt: `${today}T10:00:00.000Z`,
        updatedAt: `${today}T12:30:00.000Z`,
      },
    ];

    const heatmap = generateCalendarHeatmap(mockSessions, [], 14);
    expect(heatmap.length).toBe(14);
    const todayItem = heatmap[heatmap.length - 1];
    expect(todayItem.dateKey).toBe(today);
    expect(todayItem.minutes).toBe(150);
    // 150 min is >= 120 and < 240 => intensity level 3
    expect(todayItem.intensityLevel).toBe(3);
  });
});
