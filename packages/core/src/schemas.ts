import { z } from 'zod';

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_HHMM_REGEX = /^\d{2}:\d{2}$/;

export const MAX_LENGTHS = {
  fullName: 100,
  email: 160,
  subjectName: 80,
  subjectCode: 24,
  taskTitle: 160,
  taskNotes: 1000,
  journalNote: 1500,
  habitTitle: 100,
  examTitle: 120,
  examNote: 400,
  revisionTopic: 160,
} as const;

export const userProfileSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(MAX_LENGTHS.fullName),
  educationalLevel: z.enum(['school', 'college', 'university']),
  dailyAvailableMinutes: z.number().int().min(30).max(960),
  preferredRestDay: z.enum(['none', 'friday', 'saturday', 'sunday']),
  isUnder18: z.boolean(),
});

export const subjectSchema = z.object({
  name: z.string().trim().min(1, 'Subject name is required').max(MAX_LENGTHS.subjectName),
  code: z.string().trim().max(MAX_LENGTHS.subjectCode),
  colorToken: z.enum(['butter', 'charcoal', 'sand', 'olive', 'clay']),
  weeklyTargetMinutes: z.number().int().min(0).max(4200),
});

export const taskSchema = z.object({
  subjectId: z.string().max(128),
  title: z.string().trim().min(1, 'Task title is required').max(MAX_LENGTHS.taskTitle),
  notes: z.string().trim().max(MAX_LENGTHS.taskNotes),
  kind: z.enum(['task', 'assignment', 'reading', 'exam_prep']),
  priority: z.enum(['low', 'medium', 'high']),
  status: z.enum(['todo', 'in_progress', 'completed']),
  dueDate: z.string().regex(DATE_KEY_REGEX, 'Use YYYY-MM-DD format'),
  scheduledDate: z.string().regex(DATE_KEY_REGEX, 'Use YYYY-MM-DD format'),
  estimatedMinutes: z.number().int().min(5).max(600),
  recurrence: z.enum(['none', 'daily', 'weekly']),
});

export const wellbeingCheckinSchema = z.object({
  dateKey: z.string().regex(DATE_KEY_REGEX),
  mood: z.enum(['calm', 'steady', 'tired', 'stretched', 'overwhelmed', 'unrecorded']),
  energyLevel: z.number().int().min(1).max(5),
  stressLevel: z.number().int().min(1).max(5),
  sleepQuality: z.number().int().min(1).max(5),
  journalNote: z.string().trim().max(MAX_LENGTHS.journalNote),
});

export const habitSchema = z.object({
  title: z.string().trim().min(1, 'Habit title is required').max(MAX_LENGTHS.habitTitle),
  category: z.enum(['study', 'rest', 'health', 'reading']),
  targetDaysPerWeek: z.number().int().min(1).max(7),
});

export const examSchema = z.object({
  subjectId: z.string().max(128),
  title: z.string().trim().min(1, 'Exam title is required').max(MAX_LENGTHS.examTitle),
  examDate: z.string().regex(DATE_KEY_REGEX, 'Use YYYY-MM-DD format'),
  targetReadinessNote: z.string().trim().max(MAX_LENGTHS.examNote),
});

export const revisionPlanSchema = z.object({
  subjectId: z.string().max(128),
  topic: z.string().trim().min(1, 'Topic is required').max(MAX_LENGTHS.revisionTopic),
  intervalsDays: z.array(z.number().int().min(1).max(180)).min(1).max(10),
  nextReviewDate: z.string().regex(DATE_KEY_REGEX, 'Use YYYY-MM-DD format'),
});

export const notificationSettingsSchema = z.object({
  deadlineReminders: z.boolean(),
  focusReminders: z.boolean(),
  breakReminders: z.boolean(),
  revisionReminders: z.boolean(),
  quietHoursEnabled: z.boolean(),
  quietStart: z.string().regex(TIME_HHMM_REGEX, 'Use HH:MM'),
  quietEnd: z.string().regex(TIME_HHMM_REGEX, 'Use HH:MM'),
  preferredReminderTime: z.string().regex(TIME_HHMM_REGEX, 'Use HH:MM').optional(),
  notificationLanguage: z.enum(['en', 'bn']).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
});
