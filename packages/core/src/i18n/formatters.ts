import { parseDateKeyUTC } from '../dateUtils';
import type {
  AppLanguage,
  EducationalLevel,
  FocusMode,
  HabitCategory,
  MoodState,
  RestDay,
  StudyTask,
  SyncStatus,
  TaskKind,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
  WorkloadAnalysisResult,
} from '../types';
import type { TranslationCatalog } from './types';

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export function getLocaleTag(language: AppLanguage): string {
  return language === 'bn' ? 'bn-BD' : 'en-BD';
}

export function toLocalizedDigits(input: string | number, language: AppLanguage): string {
  const str = String(input);
  if (language !== 'bn') return str;
  return str.replace(/\d/g, (digit) => BANGLA_DIGITS[Number(digit)] ?? digit);
}

export function formatNumber(value: number, language: AppLanguage, decimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat(getLocaleTag(language), {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(safe);
  } catch {
    return toLocalizedDigits(safe.toFixed(decimals), language);
  }
}

export function formatPercent(value: number, language: AppLanguage): string {
  return `${formatNumber(Math.round(value), language, 0)}%`;
}

export function formatMinutes(minutes: number, language: AppLanguage, unitShort?: string): string {
  const unit = unitShort ?? (language === 'bn' ? 'মি.' : 'm');
  return `${formatNumber(Math.round(minutes), language, 0)}${language === 'bn' ? ' ' : ''}${unit}`;
}

export function formatHours(minutes: number, language: AppLanguage, unitShort?: string): string {
  const unit = unitShort ?? (language === 'bn' ? 'ঘ.' : 'h');
  const hours = Number.isFinite(minutes) ? minutes / 60 : 0;
  return `${formatNumber(hours, language, 1)}${language === 'bn' ? ' ' : ''}${unit}`;
}

export function formatClockDigits(clock: string, language: AppLanguage): string {
  return toLocalizedDigits(clock, language);
}

export function formatLocalizedDate(
  dateInput: Date | string,
  language: AppLanguage,
  style: 'full' | 'medium' | 'short' | 'monthYear' | 'weekday' = 'medium'
): string {
  let dt: Date | null = null;
  let useUtc = false;

  if (typeof dateInput === 'string') {
    const parsedUtc = parseDateKeyUTC(dateInput);
    if (parsedUtc) {
      dt = parsedUtc;
      useUtc = true;
    } else {
      const parsedIso = new Date(dateInput);
      if (!Number.isNaN(parsedIso.getTime())) {
        dt = parsedIso;
      }
    }
  } else if (dateInput instanceof Date && !Number.isNaN(dateInput.getTime())) {
    dt = dateInput;
  }

  if (!dt) return typeof dateInput === 'string' ? dateInput : '';

  const locale = getLocaleTag(language);
  const timeZone = useUtc ? 'UTC' : undefined;

  const options: Intl.DateTimeFormatOptions =
    style === 'full'
      ? { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone }
      : style === 'short'
        ? { month: 'short', day: 'numeric', timeZone }
        : style === 'monthYear'
          ? { year: 'numeric', month: 'long', timeZone }
          : style === 'weekday'
            ? { weekday: 'short', month: 'short', day: 'numeric', timeZone }
            : { year: 'numeric', month: 'short', day: 'numeric', timeZone };

  try {
    return new Intl.DateTimeFormat(locale, options).format(dt);
  } catch {
    return typeof dateInput === 'string' ? dateInput : dt.toISOString().slice(0, 10);
  }
}

export function formatLocalizedDateTime(iso: string, language: AppLanguage): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(getLocaleTag(language), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(dt);
  } catch {
    return dt.toLocaleString();
  }
}

export function formatTimeString(hhmm: string, language: AppLanguage): string {
  return toLocalizedDigits(hhmm, language);
}

export function formatEducationalLevel(
  level: EducationalLevel,
  catalog: TranslationCatalog,
  short = false
): string {
  if (short) {
    return level === 'school'
      ? catalog.enums.educationalLevel.schoolShort
      : level === 'college'
        ? catalog.enums.educationalLevel.collegeShort
        : catalog.enums.educationalLevel.universityShort;
  }
  return catalog.enums.educationalLevel[level];
}

export function formatRestDay(restDay: RestDay, catalog: TranslationCatalog): string {
  return catalog.enums.restDay[restDay] ?? restDay;
}

export function formatTaskPriority(priority: TaskPriority, catalog: TranslationCatalog): string {
  return catalog.enums.taskPriority[priority] ?? priority;
}

export function formatTaskKind(kind: TaskKind, catalog: TranslationCatalog): string {
  return catalog.enums.taskKind[kind] ?? kind;
}

export function formatTaskStatus(status: TaskStatus, catalog: TranslationCatalog): string {
  return catalog.enums.taskStatus[status] ?? status;
}

export function formatTaskRecurrence(rec: TaskRecurrence, catalog: TranslationCatalog): string {
  return catalog.enums.taskRecurrence[rec] ?? rec;
}

export function formatMood(mood: MoodState, catalog: TranslationCatalog): string {
  return catalog.enums.mood[mood] ?? mood;
}

export function formatHabitCategory(category: HabitCategory, catalog: TranslationCatalog): string {
  return catalog.enums.habitCategory[category] ?? category;
}

export function formatFocusMode(mode: FocusMode, catalog: TranslationCatalog): string {
  return catalog.enums.focusMode[mode] ?? mode;
}

export function formatFocusOutcome(
  outcome: 'completed' | 'cancelled',
  catalog: TranslationCatalog
): string {
  return catalog.enums.focusOutcome[outcome] ?? outcome;
}

export function formatWorkloadStatus(
  status: WorkloadAnalysisResult['statusLabel'],
  catalog: TranslationCatalog
): string {
  return catalog.enums.workloadStatus[status] ?? status;
}

export function formatPlatformName(platform: 'android' | 'ios' | 'web', catalog: TranslationCatalog): string {
  return catalog.enums.platform[platform] ?? platform;
}

export function formatSyncStatusLabel(
  status: SyncStatus,
  pendingCount: number,
  conflictCount: number,
  catalog: TranslationCatalog,
  language: AppLanguage
): string {
  if (conflictCount > 0) {
    const template = conflictCount > 1 ? catalog.sync.conflictPlural : catalog.sync.conflictSingular;
    return template.replace('{count}', formatNumber(conflictCount, language));
  }
  if (status === 'offline') return catalog.common.offline;
  if (status === 'syncing') return catalog.common.syncing;
  if (status === 'failed') return catalog.common.syncFailed;
  if (status === 'pending') {
    return catalog.sync.pendingLabel.replace('{count}', formatNumber(pendingCount, language));
  }
  return catalog.common.synced;
}

export function formatTemplate(template: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (acc, [key, value]) => acc.replaceAll(`{${key}}`, value),
    template
  );
}

export function localizeValidationMessage(
  rawMessage: string | undefined,
  catalog: TranslationCatalog
): string {
  if (!rawMessage) return catalog.validation.invalidInput;
  switch (rawMessage) {
    case 'Full name is required':
      return catalog.validation.fullNameRequired;
    case 'Subject name is required':
      return catalog.validation.subjectNameRequired;
    case 'Task title is required':
      return catalog.validation.taskTitleRequired;
    case 'Habit title is required':
      return catalog.validation.habitTitleRequired;
    case 'Exam title is required':
      return catalog.validation.examTitleRequired;
    case 'Topic is required':
      return catalog.validation.topicRequired;
    case 'Use YYYY-MM-DD format':
      return catalog.validation.invalidDateFormat;
    case 'Use HH:MM':
      return catalog.validation.invalidTimeFormat;
    default:
      return rawMessage;
  }
}

export function summarizeTaskMeta(
  task: Pick<StudyTask, 'kind' | 'priority' | 'dueDate' | 'estimatedMinutes'>,
  subjectName: string | undefined,
  catalog: TranslationCatalog,
  language: AppLanguage
): string {
  const sub = subjectName || catalog.common.general;
  const kindLabel = formatTaskKind(task.kind, catalog);
  const prioLabel = formatTaskPriority(task.priority, catalog);
  const dueFormatted = formatLocalizedDate(task.dueDate, language, 'short');
  const minsFormatted = formatMinutes(task.estimatedMinutes, language, catalog.common.minuteUnitShort);
  return `${sub} · ${kindLabel} · ${prioLabel} · ${catalog.dashboard.duePrefix} ${dueFormatted} · ${minsFormatted}`;
}
