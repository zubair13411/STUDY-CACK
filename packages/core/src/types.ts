export type EducationalLevel = 'school' | 'college' | 'university';
export type RestDay = 'none' | 'friday' | 'saturday' | 'sunday';
export type SubjectColorToken = 'butter' | 'charcoal' | 'sand' | 'olive' | 'clay';
export type TaskKind = 'task' | 'assignment' | 'reading' | 'exam_prep';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'todo' | 'in_progress' | 'completed';
export type TaskRecurrence = 'none' | 'daily' | 'weekly';
export type FocusMode = 'pomodoro' | 'custom' | 'short_break' | 'long_break';
export type FocusOutcome = 'completed' | 'cancelled';
export type MoodState = 'calm' | 'steady' | 'tired' | 'stretched' | 'overwhelmed' | 'unrecorded';
export type HabitCategory = 'study' | 'rest' | 'health' | 'reading';
export type AppLanguage = 'en' | 'bn';
export type AppTheme = 'light' | 'dark';

export interface BaseEntity {
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile extends BaseEntity {
  uid: string;
  fullName: string;
  email: string;
  educationalLevel: EducationalLevel;
  dailyAvailableMinutes: number;
  preferredRestDay: RestDay;
  isUnder18: boolean;
  acceptedTermsAt: string;
}

export interface Subject extends BaseEntity {
  id: string;
  ownerId: string;
  name: string;
  code: string;
  colorToken: SubjectColorToken;
  weeklyTargetMinutes: number;
  archived: boolean;
  icon?: string;
}

export type WeekDayKey = 'saturday' | 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday';

export interface DaySchoolSchedule {
  enabled: boolean;
  startTime: string;
  endTime: string;
  institutionName?: string;
}

export interface RoutineStudySession {
  id: string;
  subjectId: string;
  startTime: string;
  endTime: string;
  chapterName: string;
  notes: string;
  reminderMinutesBefore: number;
  alarmEnabled: boolean;
}

export interface DayRoutineEntry {
  school: DaySchoolSchedule;
  studySessions: RoutineStudySession[];
}

export interface WeekRoutine extends BaseEntity {
  uid: string;
  days: Record<WeekDayKey, DayRoutineEntry>;
  completedByDate?: Record<string, string[]>;
  reflectionsByDate?: Record<string, string>;
}

export interface StudyTask extends BaseEntity {
  id: string;
  ownerId: string;
  subjectId: string;
  title: string;
  notes: string;
  kind: TaskKind;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  scheduledDate: string;
  estimatedMinutes: number;
  recurrence: TaskRecurrence;
}

export interface FocusSession extends BaseEntity {
  id: string;
  ownerId: string;
  subjectId: string;
  mode: FocusMode;
  plannedMinutes: number;
  actualMinutes: number;
  outcome: FocusOutcome;
  startedAtIso: string;
  endedAtIso: string;
  dateKey: string;
}

export interface WellbeingCheckin extends BaseEntity {
  id: string;
  ownerId: string;
  dateKey: string;
  mood: MoodState;
  energyLevel: number;
  stressLevel: number;
  sleepQuality: number;
  journalNote: string;
}

export interface Habit extends BaseEntity {
  id: string;
  ownerId: string;
  title: string;
  category: HabitCategory;
  targetDaysPerWeek: number;
  active: boolean;
}

export interface HabitLog extends BaseEntity {
  id: string;
  ownerId: string;
  habitId: string;
  dateKey: string;
  completed: boolean;
}

export interface Exam extends BaseEntity {
  id: string;
  ownerId: string;
  subjectId: string;
  title: string;
  examDate: string;
  targetReadinessNote: string;
}

export interface RevisionPlan extends BaseEntity {
  id: string;
  ownerId: string;
  subjectId: string;
  topic: string;
  intervalsDays: number[];
  currentStepIndex: number;
  nextReviewDate: string;
  lastReviewedDate: string;
  completedReviewsCount: number;
}

export interface UserPreferences extends BaseEntity {
  uid: string;
  language: AppLanguage;
  theme: AppTheme;
  reducedMotion: boolean;
  wellbeingTrackingEnabled: boolean;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
}

export interface NotificationSettings extends BaseEntity {
  uid: string;
  deadlineReminders: boolean;
  focusReminders: boolean;
  breakReminders: boolean;
  revisionReminders: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  preferredReminderTime?: string;
  notificationLanguage?: AppLanguage;
  timezone?: string;
}

export interface NotificationDeviceRecord extends BaseEntity {
  deviceId: string;
  ownerId: string;
  platform: 'web' | 'android';
  token: string;
  active: boolean;
  permissionState: 'granted' | 'denied' | 'default' | 'prompt';
  timezone: string;
  locale: AppLanguage;
  appVersion: string;
}

export type NotificationJobStatus =
  | 'pending'
  | 'processing'
  | 'sent'
  | 'cancelled'
  | 'failed'
  | 'deferred_quiet_hours';

export type NotificationCategory = 'deadline' | 'focus' | 'break' | 'revision' | 'routine' | 'test';

export interface NotificationJobRecord extends BaseEntity {
  id: string;
  ownerId: string;
  category: NotificationCategory;
  targetCollection: string;
  targetDocId: string;
  dedupKey: string;
  scheduledForIso: string;
  timezone: string;
  status: NotificationJobStatus;
  attempts: number;
  title: string;
  body: string;
  route: string;
  lastError?: string;
}

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'pending' | 'failed';

export type CollectionName =
  | 'users'
  | 'subjects'
  | 'tasks'
  | 'focusSessions'
  | 'wellbeingCheckins'
  | 'habits'
  | 'habitLogs'
  | 'exams'
  | 'revisionPlans'
  | 'preferences'
  | 'notificationSettings'
  | 'notificationDevices'
  | 'weekRoutines';

export type SyncQueueItemStatus = 'pending' | 'processing' | 'failed' | 'permanent_failed';

export type SyncErrorClassification =
  | 'temporary_network'
  | 'firestore_unavailable'
  | 'permission_denied'
  | 'unauthenticated'
  | 'invalid_argument'
  | 'not_found'
  | 'conflict'
  | 'unknown';

export interface SyncQueueItem {
  operationId: string;
  ownerId: string;
  collection: CollectionName;
  docId: string;
  action: 'upsert' | 'delete';
  payload: Record<string, unknown> | null;
  expectedVersion: number;
  createdAtIso: string;
  retryCount: number;
  status: SyncQueueItemStatus;
  nextAttemptAt?: string;
  lastAttemptAt?: string;
  errorCode?: SyncErrorClassification;
  lastError?: string;
}

export interface SyncConflict {
  id: string;
  ownerId: string;
  collection: CollectionName;
  docId: string;
  localPayload: Record<string, unknown>;
  remotePayload: Record<string, unknown>;
  baseVersion?: number;
  detectedAtIso: string;
}

export interface QuarantinedSyncOperation {
  operationId: string;
  originalRecord: Record<string, unknown>;
  reason: string;
  quarantinedAtIso: string;
}

export interface SyncLedgerEntry {
  operationId: string;
  ownerId: string;
  collection: CollectionName;
  docId: string;
  action: 'upsert' | 'delete';
  completedVersion: number;
  completedAtIso: string;
}

export interface ScheduledTaskProposal {
  taskId: string;
  title: string;
  currentScheduledDate: string;
  proposedScheduledDate: string;
  urgencyScore: number;
  reason: string;
}

export interface DailyWorkloadSummary {
  dateKey: string;
  plannedMinutes: number;
  availableMinutes: number;
  utilizationRatio: number;
  isOverCapacity: boolean;
  isRestDay: boolean;
  taskCount: number;
}

export interface WorkloadAnalysisResult {
  todayPlannedMinutes: number;
  dailyAvailableMinutes: number;
  todayUtilizationPercent: number;
  weeklyPlannedMinutes: number;
  weeklyAvailableMinutes: number;
  unfinishedTaskCount: number;
  overdueTaskCount: number;
  consecutiveDemandingDays: number;
  statusLabel: 'balanced' | 'elevated' | 'over_capacity' | 'light';
  dailyBreakdown: DailyWorkloadSummary[];
}

export interface FocusConsistencyResult {
  totalSessions: number;
  completedSessions: number;
  completionRatePercent: number;
  totalFocusMinutes: number;
  activeDaysLast14: number;
  consistencyPercent: number;
}

export interface HabitConsistencyResult {
  habitId: string;
  title: string;
  completedLast7Days: number;
  targetDaysPerWeek: number;
  weeklyAdherencePercent: number;
  gentleStreakDays: number;
}

export interface EngineRecommendation {
  id: string;
  category: 'workload' | 'scheduling' | 'focus' | 'revision' | 'rest';
  title: string;
  explanation: string;
  actionLabel?: string;
  actionTarget?: string;
  proposedTaskId?: string;
  proposedDate?: string;
}
