import { describe, it, expect } from 'vitest';
import type { WeekRoutine, WeekDayKey } from '../../packages/core/src';

describe('Week Study Routine Core Model', () => {
  it('supports creating a valid 7-day weekly study routine structure', () => {
    const days: Record<WeekDayKey, any> = {
      saturday: { school: { enabled: true, startTime: '08:00', endTime: '14:00' }, studySessions: [{ id: 's1', subjectId: 'sub_math', startTime: '16:00', endTime: '18:00', chapterName: 'Algebra', notes: 'Practice', reminderMinutesBefore: 10, alarmEnabled: true }] },
      sunday: { school: { enabled: true, startTime: '08:00', endTime: '14:00' }, studySessions: [] },
      monday: { school: { enabled: true, startTime: '08:00', endTime: '14:00' }, studySessions: [] },
      tuesday: { school: { enabled: true, startTime: '08:00', endTime: '14:00' }, studySessions: [] },
      wednesday: { school: { enabled: true, startTime: '08:00', endTime: '14:00' }, studySessions: [] },
      thursday: { school: { enabled: true, startTime: '08:00', endTime: '14:00' }, studySessions: [] },
      friday: { school: { enabled: false, startTime: '08:00', endTime: '12:00' }, studySessions: [] },
    };

    const routine: WeekRoutine = {
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      uid: 'test_user_123',
      days,
    };

    expect(routine.uid).toBe('test_user_123');
    expect(routine.days.saturday.school.enabled).toBe(true);
    expect(routine.days.saturday.studySessions.length).toBe(1);
    expect(routine.days.saturday.studySessions[0].chapterName).toBe('Algebra');
    expect(routine.days.friday.school.enabled).toBe(false);
  });
});
