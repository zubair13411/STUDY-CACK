import { describe, it, expect } from 'vitest';
import {
  BENGALI_WEEKDAYS,
  ENGLISH_WEEKDAYS,
  evaluateLiveRoutineStatus,
  formatDurationHMS,
  getMsUntilNextMidnight,
  getZonedClockSeconds,
  getZonedDateAndDay,
  parseHHMMSeconds,
  type NotificationSettings,
  type WeekDayKey,
  type WeekRoutine,
} from '../../packages/core/src';
import {
  computeRoutineReminderCandidates,
  computeScheduledReminderCandidates,
} from '../../packages/notifications/src/notificationScheduler';

describe('Live Day Display & Timezone Weekday Mapping', () => {
  it('correctly maps all 7 weekdays in both Bengali and English', () => {
    const expectedBangla: Record<WeekDayKey, string> = {
      saturday: 'শনিবার',
      sunday: 'রবিবার',
      monday: 'সোমবার',
      tuesday: 'মঙ্গলবার',
      wednesday: 'বুধবার',
      thursday: 'বৃহস্পতিবার',
      friday: 'শুক্রবার',
    };

    const expectedEnglish: Record<WeekDayKey, string> = {
      saturday: 'Saturday',
      sunday: 'Sunday',
      monday: 'Monday',
      tuesday: 'Tuesday',
      wednesday: 'Wednesday',
      thursday: 'Thursday',
      friday: 'Friday',
    };

    const days: WeekDayKey[] = [
      'saturday',
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
    ];

    for (const day of days) {
      expect(BENGALI_WEEKDAYS[day]).toBe(expectedBangla[day]);
      expect(ENGLISH_WEEKDAYS[day]).toBe(expectedEnglish[day]);
    }
  });

  it('determines the exact day of week and dateKey dynamically according to timezone', () => {
    // 2026-12-12T23:30:00Z:
    // In New York (America/New_York, UTC-5): Saturday 2026-12-12 at 18:30
    // In Dhaka (Asia/Dhaka, UTC+6): Sunday 2026-12-13 at 05:30
    const testDate = new Date('2026-12-12T23:30:00.000Z');

    const nyResult = getZonedDateAndDay(testDate, 'America/New_York');
    expect(nyResult.dayKey).toBe('saturday');
    expect(nyResult.dateKey).toBe('2026-12-12');
    expect(nyResult.dayNameBn).toBe('শনিবার');
    expect(nyResult.dayNameEn).toBe('Saturday');

    const dhakaResult = getZonedDateAndDay(testDate, 'Asia/Dhaka');
    expect(dhakaResult.dayKey).toBe('sunday');
    expect(dhakaResult.dateKey).toBe('2026-12-13');
    expect(dhakaResult.dayNameBn).toBe('রবিবার');
    expect(dhakaResult.dayNameEn).toBe('Sunday');
  });

  it('calculates ms until next local midnight correctly', () => {
    // Exactly 23:45 in UTC
    const dateNearMidnight = new Date('2026-12-12T23:45:00.000Z');
    const ms = getMsUntilNextMidnight('UTC', dateNearMidnight);

    // Remaining in day = 15 minutes = 900,000 ms (+ 500 ms buffer)
    expect(ms).toBeGreaterThanOrEqual(900000);
    expect(ms).toBeLessThanOrEqual(901000);
  });
});

describe('Intelligent Routine Alarm Scheduling', () => {
  const mockSettings: NotificationSettings = {
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    uid: 'user_routine_test',
    deadlineReminders: true,
    focusReminders: true,
    breakReminders: true,
    revisionReminders: true,
    quietHoursEnabled: false,
    quietStart: '22:00',
    quietEnd: '07:00',
    preferredReminderTime: '08:00',
    timezone: 'Asia/Dhaka',
  };

  const mockRoutine: WeekRoutine = {
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    uid: 'user_routine_test',
    days: {
      saturday: {
        school: { enabled: true, startTime: '08:00', endTime: '13:00', institutionName: 'Dhaka College' },
        studySessions: [
          {
            id: 'sat_phys_1',
            subjectId: 'sub_physics',
            startTime: '17:00',
            endTime: '18:30',
            chapterName: 'Thermodynamics',
            notes: 'Complete problem set',
            reminderMinutesBefore: 15,
            alarmEnabled: true,
          },
          {
            id: 'sat_math_silent',
            subjectId: 'sub_math',
            startTime: '19:00',
            endTime: '20:30',
            chapterName: 'Calculus',
            notes: 'Silent self-study',
            reminderMinutesBefore: 10,
            alarmEnabled: false, // Disabled alarm
          },
        ],
      },
      sunday: {
        school: { enabled: false, startTime: '', endTime: '' },
        studySessions: [
          {
            id: 'sun_bio_1',
            subjectId: 'sub_biology',
            startTime: '10:00',
            endTime: '11:30',
            chapterName: 'Cell Structure',
            notes: '',
            reminderMinutesBefore: 10,
            alarmEnabled: true,
          },
        ],
      },
      monday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      tuesday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      wednesday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      thursday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      friday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
    },
  };

  const mockSubjects = [
    { id: 'sub_physics', name: 'Physics' },
    { id: 'sub_math', name: 'Mathematics' },
    { id: 'sub_biology', name: 'Biology' },
  ];

  it('computes routine reminder candidates with correct lead times and excludes disabled alarms', () => {
    // Current time: Saturday at 14:00 (Asia/Dhaka: 08:00 UTC)
    const fixedNow = new Date('2026-12-12T08:00:00.000Z');

    const candidates = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: mockRoutine,
      subjects: mockSubjects,
      settings: mockSettings,
      language: 'bn',
      timezone: 'Asia/Dhaka',
      now: fixedNow,
    });

    // Saturday Physics is active (alarmEnabled: true)
    // Saturday Math is disabled (alarmEnabled: false) -> omitted
    // Sunday Biology is active (alarmEnabled: true)
    const physCandidate = candidates.find((c) => c.targetDocId === 'sat_phys_1');
    expect(physCandidate).toBeDefined();
    expect(physCandidate?.category).toBe('routine');
    expect(physCandidate?.title).toContain('পড়ার সময় হয়েছে');
    expect(physCandidate?.body).toContain('Physics');
    expect(physCandidate?.body).toContain('Thermodynamics');

    // Start time is 17:00 Asia/Dhaka with 15m reminder -> 16:45 Asia/Dhaka (10:45 UTC)
    const physTrigger = new Date(physCandidate!.scheduledAtIso);
    expect(physTrigger.getUTCHours()).toBe(10);
    expect(physTrigger.getUTCMinutes()).toBe(45);

    // Math session was disabled, should NOT exist
    const mathCandidate = candidates.find((c) => c.targetDocId === 'sat_math_silent');
    expect(mathCandidate).toBeUndefined();

    // Sunday Biology session should exist on Sunday's date
    const bioCandidate = candidates.find((c) => c.targetDocId === 'sun_bio_1');
    expect(bioCandidate).toBeDefined();
    // Sunday 10:00 Asia/Dhaka minus 10m = 09:50 Asia/Dhaka (03:50 UTC)
    const bioTrigger = new Date(bioCandidate!.scheduledAtIso);
    expect(bioTrigger.getUTCHours()).toBe(3);
    expect(bioTrigger.getUTCMinutes()).toBe(50);
  });

  it('generates English copy when language is set to English', () => {
    const fixedNow = new Date('2026-12-12T08:00:00.000Z');

    const candidates = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: mockRoutine,
      subjects: mockSubjects,
      settings: mockSettings,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: fixedNow,
    });

    const physCandidate = candidates.find((c) => c.targetDocId === 'sat_phys_1');
    expect(physCandidate?.title).toBe('Study Session Starting · STUDY CAKE');
    expect(physCandidate?.body).toContain('Time to begin Physics (Thermodynamics)');
  });

  it('integrates routine candidates into computeScheduledReminderCandidates smoothly', () => {
    const fixedNow = new Date('2026-12-12T08:00:00.000Z');

    const combined = computeScheduledReminderCandidates({
      uid: 'user_routine_test',
      tasks: [],
      revisionPlans: [],
      weekRoutine: mockRoutine,
      subjects: mockSubjects,
      settings: mockSettings,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: fixedNow,
    });

    expect(combined.length).toBeGreaterThan(0);
    expect(combined.some((c) => c.category === 'routine')).toBe(true);
  });

  it('respects quiet hours when routine session triggers fall within quiet hours', () => {
    const fixedNow = new Date('2026-12-12T08:00:00.000Z');

    const quietRoutine: WeekRoutine = {
      ...mockRoutine,
      days: {
        ...mockRoutine.days,
        saturday: {
          school: { enabled: false, startTime: '', endTime: '' },
          studySessions: [
            {
              id: 'night_quiet_session',
              subjectId: 'sub_physics',
              startTime: '23:30', // Falls inside quiet hours (22:00 - 07:00) later tonight
              endTime: '00:30',
              chapterName: 'Late Physics',
              notes: '',
              reminderMinutesBefore: 0,
              alarmEnabled: true,
            },
          ],
        },
      },
    };

    const quietSettings: NotificationSettings = {
      ...mockSettings,
      quietHoursEnabled: true,
      quietStart: '22:00',
      quietEnd: '07:00',
    };

    const candidates = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: quietRoutine,
      subjects: mockSubjects,
      settings: quietSettings,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: fixedNow,
    });

    const nightCandidate = candidates.find((c) => c.targetDocId === 'night_quiet_session');
    expect(nightCandidate).toBeDefined();
    expect(nightCandidate?.deferredByQuietHours).toBe(true);
  });

  it('emits an exact start-time alarm alongside pre-reminder, supports null settings fallback, and honors lookbackMs', () => {
    const eightAmRoutine: WeekRoutine = {
      ...mockRoutine,
      days: {
        ...mockRoutine.days,
        saturday: {
          school: { enabled: false, startTime: '', endTime: '' },
          studySessions: [
            {
              id: 'sat_8am_chem',
              subjectId: 'sub_physics',
              startTime: '08:00',
              endTime: '09:00',
              chapterName: 'Atomic Structure',
              notes: '',
              reminderMinutesBefore: 10,
              alarmEnabled: true,
            },
          ],
        },
        sunday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      },
    };

    // Evaluated at 07:45 Asia/Dhaka (01:45 UTC) with settings: null
    const beforeNow = new Date('2026-12-12T01:45:00.000Z');
    const bothCandidates = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: eightAmRoutine,
      subjects: mockSubjects,
      settings: null,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: beforeNow,
    });

    const todayAlerts = bothCandidates.filter((c) => c.targetDocId === 'sat_8am_chem' && c.scheduledAtIso.startsWith('2026-12-12T'));
    expect(todayAlerts).toHaveLength(2);
    const preAlert = todayAlerts.find((c) => !c.isExactStartAlarm);
    const exactAlert = todayAlerts.find((c) => c.isExactStartAlarm);
    expect(preAlert).toBeDefined();
    expect(exactAlert).toBeDefined();
    // 07:50 Asia/Dhaka == 01:50 UTC, 08:00 Asia/Dhaka == 02:00 UTC
    expect(new Date(preAlert!.scheduledAtIso).getUTCHours()).toBe(1);
    expect(new Date(preAlert!.scheduledAtIso).getUTCMinutes()).toBe(50);
    expect(new Date(exactAlert!.scheduledAtIso).getUTCHours()).toBe(2);
    expect(new Date(exactAlert!.scheduledAtIso).getUTCMinutes()).toBe(0);

    // Evaluated at 08:01:30 Asia/Dhaka (02:01:30 UTC) with lookbackMs = 180_000 (3 min)
    const shortlyAfterNow = new Date('2026-12-12T02:01:30.000Z');
    const catchupCandidates = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: eightAmRoutine,
      subjects: mockSubjects,
      settings: mockSettings,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: shortlyAfterNow,
      lookbackMs: 180_000,
    });

    const caughtExact = catchupCandidates.find(
      (c) => c.targetDocId === 'sat_8am_chem' && c.isExactStartAlarm && c.scheduledAtIso.startsWith('2026-12-12T')
    );
    expect(caughtExact).toBeDefined();
    expect(new Date(caughtExact!.scheduledAtIso).getUTCHours()).toBe(2);
    expect(new Date(caughtExact!.scheduledAtIso).getUTCMinutes()).toBe(0);
  });

  it('scopes dedupTargetId by session startTime so same-day reschedules fire again at the new time', () => {
    const fixedNow = new Date('2026-12-12T01:30:00.000Z'); // 07:30 Asia/Dhaka Saturday
    const firstSchedule: WeekRoutine = {
      ...mockRoutine,
      days: {
        ...mockRoutine.days,
        saturday: {
          school: { enabled: false, startTime: '', endTime: '' },
          studySessions: [
            {
              id: 'sat_resched',
              subjectId: 'sub_physics',
              startTime: '08:00',
              endTime: '09:00',
              chapterName: 'Waves',
              notes: '',
              reminderMinutesBefore: 10,
              alarmEnabled: true,
            },
          ],
        },
        sunday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      },
    };
    const editedSchedule: WeekRoutine = {
      ...firstSchedule,
      days: {
        ...firstSchedule.days,
        saturday: {
          ...firstSchedule.days.saturday,
          studySessions: [
            {
              ...firstSchedule.days.saturday.studySessions[0],
              startTime: '08:30',
              endTime: '09:30',
            },
          ],
        },
      },
    };

    const firstCandidates = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: firstSchedule,
      subjects: mockSubjects,
      settings: mockSettings,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: fixedNow,
    }).filter((c) => c.targetDocId === 'sat_resched');

    const editedCandidates = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: editedSchedule,
      subjects: mockSubjects,
      settings: mockSettings,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: fixedNow,
    }).filter((c) => c.targetDocId === 'sat_resched');

    expect(firstCandidates.length).toBeGreaterThanOrEqual(2);
    expect(editedCandidates.length).toBeGreaterThanOrEqual(2);
    const firstKeys = new Set(firstCandidates.map((c) => c.dedupKey));
    for (const edited of editedCandidates) {
      expect(firstKeys.has(edited.dedupKey)).toBe(false);
    }
  });

  it('bypasses quiet hours for exact start alarms when bypassQuietHoursForExactAlarms is true and includes endAtIso', () => {
    const fixedNow = new Date('2026-12-12T08:00:00.000Z');
    const quietRoutine: WeekRoutine = {
      ...mockRoutine,
      days: {
        ...mockRoutine.days,
        saturday: {
          school: { enabled: false, startTime: '', endTime: '' },
          studySessions: [
            {
              id: 'night_override_ses',
              subjectId: 'sub_physics',
              startTime: '23:30',
              endTime: '00:30',
              chapterName: 'Late Quantum',
              notes: '',
              reminderMinutesBefore: 10,
              alarmEnabled: true,
            },
          ],
        },
        sunday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      },
    };
    const quietSettings: NotificationSettings = {
      ...mockSettings,
      quietHoursEnabled: true,
      quietStart: '22:00',
      quietEnd: '07:00',
    };

    const candidates = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: quietRoutine,
      subjects: mockSubjects,
      settings: quietSettings,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: fixedNow,
      bypassQuietHoursForExactAlarms: true,
    });

    const exact = candidates.find((c) => c.targetDocId === 'night_override_ses' && c.isExactStartAlarm);
    const pre = candidates.find((c) => c.targetDocId === 'night_override_ses' && !c.isExactStartAlarm);
    expect(exact).toBeDefined();
    expect(exact?.deferredByQuietHours).toBe(false);
    expect(exact?.endAtIso).toBeDefined();
    // 23:30 Asia/Dhaka on Dec 12 = 17:30 UTC; 00:30 Asia/Dhaka next day = 18:30 UTC
    expect(new Date(exact!.scheduledAtIso).getUTCHours()).toBe(17);
    expect(new Date(exact!.scheduledAtIso).getUTCMinutes()).toBe(30);
    expect(new Date(exact!.endAtIso!).getUTCHours()).toBe(18);
    expect(new Date(exact!.endAtIso!).getUTCMinutes()).toBe(30);
    // Pre-reminder still defers under quiet hours
    expect(pre?.deferredByQuietHours).toBe(true);
  });

  it('catches up an ongoing session beyond lookbackMs when includeActiveRoutineWindow is enabled', () => {
    const ongoingRoutine: WeekRoutine = {
      ...mockRoutine,
      days: {
        ...mockRoutine.days,
        saturday: {
          school: { enabled: false, startTime: '', endTime: '' },
          studySessions: [
            {
              id: 'sat_ongoing',
              subjectId: 'sub_physics',
              startTime: '08:00',
              endTime: '09:30',
              chapterName: 'Mechanics',
              notes: '',
              reminderMinutesBefore: 10,
              alarmEnabled: true,
            },
          ],
        },
        sunday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      },
    };

    // 08:35 Asia/Dhaka (35 mins past startTime, well outside 15m lookback) -> 02:35 UTC
    const midSessionNow = new Date('2026-12-12T02:35:00.000Z');
    const withoutActiveWindow = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: ongoingRoutine,
      subjects: mockSubjects,
      settings: mockSettings,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: midSessionNow,
      lookbackMs: 15 * 60 * 1000,
    });
    expect(
      withoutActiveWindow.some(
        (c) => c.targetDocId === 'sat_ongoing' && c.scheduledAtIso.startsWith('2026-12-12T')
      )
    ).toBe(false);

    const withActiveWindow = computeRoutineReminderCandidates({
      uid: 'user_routine_test',
      weekRoutine: ongoingRoutine,
      subjects: mockSubjects,
      settings: mockSettings,
      language: 'en',
      timezone: 'Asia/Dhaka',
      now: midSessionNow,
      lookbackMs: 15 * 60 * 1000,
      includeActiveRoutineWindow: true,
    });
    const caught = withActiveWindow.find(
      (c) => c.targetDocId === 'sat_ongoing' && c.isExactStartAlarm && c.scheduledAtIso.startsWith('2026-12-12T')
    );
    expect(caught).toBeDefined();
  });
});

describe('Live Overview Subject Timing Engine', () => {
  const baseRoutine: WeekRoutine = {
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    uid: 'user_live_timing',
    days: {
      saturday: {
        school: { enabled: true, startTime: '08:00', endTime: '13:00', institutionName: 'High School' },
        studySessions: [
          {
            id: 'sat_morning',
            subjectId: 'sub_phys',
            startTime: '08:00',
            endTime: '09:00',
            chapterName: 'Kinematics',
            notes: '',
            reminderMinutesBefore: 10,
            alarmEnabled: true,
          },
          {
            id: 'sat_late',
            subjectId: 'sub_math',
            startTime: '23:30',
            endTime: '00:30',
            chapterName: 'Night Calculus',
            notes: '',
            reminderMinutesBefore: 5,
            alarmEnabled: true,
          },
        ],
      },
      sunday: {
        school: { enabled: false, startTime: '', endTime: '' },
        studySessions: [
          {
            id: 'sun_bio',
            subjectId: 'sub_bio',
            startTime: '10:00',
            endTime: '11:00',
            chapterName: 'Genetics',
            notes: '',
            reminderMinutesBefore: 10,
            alarmEnabled: true,
          },
        ],
      },
      monday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      tuesday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      wednesday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      thursday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
      friday: { school: { enabled: false, startTime: '', endTime: '' }, studySessions: [] },
    },
  };

  const subjects = [
    {
      id: 'sub_phys',
      version: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      ownerId: 'user_live_timing',
      name: 'Physics',
      code: 'PHY',
      colorToken: 'butter' as const,
      weeklyTargetMinutes: 300,
      archived: false,
      icon: '⚛️',
    },
    {
      id: 'sub_math',
      version: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      ownerId: 'user_live_timing',
      name: 'Mathematics',
      code: 'MTH',
      colorToken: 'charcoal' as const,
      weeklyTargetMinutes: 360,
      archived: false,
      icon: '📐',
    },
    {
      id: 'sub_bio',
      version: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      ownerId: 'user_live_timing',
      name: 'Biology',
      code: 'BIO',
      colorToken: 'olive' as const,
      weeklyTargetMinutes: 240,
      archived: false,
      icon: '🧬',
    },
  ];

  it('parses HH:MM cleanly, rejects invalid strings, and formats durations in EN & BN', () => {
    expect(parseHHMMSeconds('00:00')).toBe(0);
    expect(parseHHMMSeconds('08:30')).toBe(8 * 3600 + 30 * 60);
    expect(parseHHMMSeconds('25:00')).toBeNull();
    expect(parseHHMMSeconds('')).toBeNull();

    expect(formatDurationHMS(65, 'en')).toBe('01:05');
    expect(formatDurationHMS(3665, 'en')).toBe('01:01:05');
    expect(formatDurationHMS(65, 'bn')).toBe('০১:০৫');

    // Saturday 2026-12-12 02:00:05 UTC == 08:00:05 Asia/Dhaka
    const clockSec = getZonedClockSeconds(new Date('2026-12-12T02:00:05.000Z'), 'Asia/Dhaka');
    expect(clockSec).toBe(8 * 3600 + 5);
  });

  it('transitions accurately at start and end boundaries (07:59:59 -> 08:00:00 -> 08:30:00 -> 09:00:00)', () => {
    // 07:59:59 Asia/Dhaka (01:59:59 UTC): upcoming in 1s, no primaryActive
    const beforeStart = evaluateLiveRoutineStatus({
      weekRoutine: baseRoutine,
      subjects,
      timezone: 'Asia/Dhaka',
      now: new Date('2026-12-12T01:59:59.000Z'),
    });
    expect(beforeStart.primaryActive).toBeNull();
    expect(beforeStart.nextUpcoming?.session.id).toBe('sat_morning');
    expect(beforeStart.nextUpcoming?.secondsUntilStart).toBe(1);
    expect(beforeStart.schoolStatus).toBe('upcoming');

    // 08:00:00 Asia/Dhaka (02:00:00 UTC): active immediately at exact second
    const exactStart = evaluateLiveRoutineStatus({
      weekRoutine: baseRoutine,
      subjects,
      timezone: 'Asia/Dhaka',
      now: new Date('2026-12-12T02:00:00.000Z'),
    });
    expect(exactStart.primaryActive?.session.id).toBe('sat_morning');
    expect(exactStart.primaryActive?.subject?.name).toBe('Physics');
    expect(exactStart.primaryActive?.elapsedSeconds).toBe(0);
    expect(exactStart.primaryActive?.remainingSeconds).toBe(3600);
    expect(exactStart.primaryActive?.progressPercent).toBe(0);
    expect(exactStart.schoolStatus).toBe('ongoing');

    // 08:30:00 Asia/Dhaka (02:30:00 UTC): 50% progress, 1800s remaining
    const midpoint = evaluateLiveRoutineStatus({
      weekRoutine: baseRoutine,
      subjects,
      timezone: 'Asia/Dhaka',
      now: new Date('2026-12-12T02:30:00.000Z'),
    });
    expect(midpoint.primaryActive?.progressPercent).toBe(50);
    expect(midpoint.primaryActive?.remainingSeconds).toBe(1800);

    // 09:00:00 Asia/Dhaka (03:00:00 UTC): session ended, next upcoming is 23:30
    const exactEnd = evaluateLiveRoutineStatus({
      weekRoutine: baseRoutine,
      subjects,
      timezone: 'Asia/Dhaka',
      now: new Date('2026-12-12T03:00:00.000Z'),
    });
    expect(exactEnd.primaryActive).toBeNull();
    expect(exactEnd.nextUpcoming?.session.id).toBe('sat_late');
  });

  it('tracks overnight sessions across midnight and respects yesterday completion key', () => {
    // Sunday 2026-12-13 00:15 Asia/Dhaka == Saturday 2026-12-12 18:15 UTC
    const overnightActive = evaluateLiveRoutineStatus({
      weekRoutine: baseRoutine,
      subjects,
      completedRoutineIdsByDate: { '2026-12-12': [] },
      timezone: 'Asia/Dhaka',
      now: new Date('2026-12-12T18:15:00.000Z'),
    });
    expect(overnightActive.dateKey).toBe('2026-12-13');
    expect(overnightActive.dayKey).toBe('sunday');
    expect(overnightActive.primaryActive?.session.id).toBe('sat_late');
    expect(overnightActive.primaryActive?.startedYesterday).toBe(true);
    expect(overnightActive.primaryActive?.sessionDateKey).toBe('2026-12-12');
    expect(overnightActive.primaryActive?.remainingSeconds).toBe(15 * 60);
    expect(overnightActive.primaryActive?.isCompleted).toBe(false);

    // Marked completed on Saturday's dateKey -> shows isCompleted: true
    const overnightCompleted = evaluateLiveRoutineStatus({
      weekRoutine: baseRoutine,
      subjects,
      completedRoutineIdsByDate: { '2026-12-12': ['sat_late'] },
      timezone: 'Asia/Dhaka',
      now: new Date('2026-12-12T18:15:00.000Z'),
    });
    expect(overnightCompleted.primaryActive?.isCompleted).toBe(true);
  });

  it('promotes the remaining incomplete concurrent session when the first overlapping session is done', () => {
    const overlapRoutine: WeekRoutine = {
      ...baseRoutine,
      days: {
        ...baseRoutine.days,
        saturday: {
          school: { enabled: false, startTime: '', endTime: '' },
          studySessions: [
            {
              id: 'overlap_a',
              subjectId: 'sub_phys',
              startTime: '14:00',
              endTime: '15:00',
              chapterName: 'Optics',
              notes: '',
              reminderMinutesBefore: 10,
              alarmEnabled: true,
            },
            {
              id: 'overlap_b',
              subjectId: 'sub_math',
              startTime: '14:15',
              endTime: '15:15',
              chapterName: 'Vectors',
              notes: '',
              reminderMinutesBefore: 10,
              alarmEnabled: true,
            },
          ],
        },
      },
    };

    // At 14:30 Asia/Dhaka (08:30 UTC), overlap_a is marked done -> primaryActive promotes overlap_b
    const status = evaluateLiveRoutineStatus({
      weekRoutine: overlapRoutine,
      subjects,
      completedRoutineIdsByDate: { '2026-12-12': ['overlap_a'] },
      timezone: 'Asia/Dhaka',
      now: new Date('2026-12-12T08:30:00.000Z'),
    });
    expect(status.activeSessions).toHaveLength(2);
    expect(status.primaryActive?.session.id).toBe('overlap_b');
    expect(status.primaryActive?.subject?.name).toBe('Mathematics');
  });
});



