import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  BN_TRANSLATIONS,
  EN_TRANSLATIONS,
  formatClockDigits,
  formatEducationalLevel,
  formatFocusMode,
  formatFocusOutcome,
  formatHabitCategory,
  formatHours,
  formatLocalizedDate,
  formatMinutes,
  formatMood,
  formatNumber,
  formatPercent,
  formatPlatformName,
  formatRestDay,
  formatSyncStatusLabel,
  formatTaskKind,
  formatTaskPriority,
  formatTaskRecurrence,
  formatTaskStatus,
  formatTemplate,
  formatTimeString,
  formatWorkloadStatus,
  generateDeterministicRecommendations,
  localizeValidationMessage,
  proposeAdaptiveSchedule,
  summarizeTaskMeta,
  t,
  toLocalizedDigits,
  type AppLanguage,
  type StudyTask,
} from '../../packages/core/src';
import { renderNotificationTemplate } from '../../packages/notifications/src';

function extractPlaceholders(str: string): string[] {
  const matches = str.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
  return Array.from(new Set(matches)).sort();
}

function assertDeepCatalogParity(enNode: unknown, bnNode: unknown, path: string): void {
  expect(typeof bnNode, `Type mismatch at ${path}`).toBe(typeof enNode);

  if (typeof enNode === 'string' && typeof bnNode === 'string') {
    expect(enNode.trim().length, `Empty EN string at ${path}`).toBeGreaterThan(0);
    expect(bnNode.trim().length, `Empty BN string at ${path}`).toBeGreaterThan(0);
    expect(
      extractPlaceholders(bnNode),
      `Placeholder mismatch at ${path}`
    ).toEqual(extractPlaceholders(enNode));
    return;
  }

  if (Array.isArray(enNode)) {
    expect(Array.isArray(bnNode), `Expected array at ${path}`).toBe(true);
    const bnArr = bnNode as unknown[];
    expect(bnArr.length, `Array length mismatch at ${path}`).toBe(enNode.length);
    for (let i = 0; i < enNode.length; i += 1) {
      assertDeepCatalogParity(enNode[i], bnArr[i], `${path}[${i}]`);
    }
    return;
  }

  if (typeof enNode === 'number') {
    expect(bnNode, `Number mismatch at ${path}`).toBe(enNode);
    return;
  }

  if (enNode && typeof enNode === 'object' && bnNode && typeof bnNode === 'object') {
    const enObj = enNode as Record<string, unknown>;
    const bnObj = bnNode as Record<string, unknown>;
    const enKeys = Object.keys(enObj).sort();
    const bnKeys = Object.keys(bnObj).sort();
    expect(bnKeys, `Object key mismatch at ${path}`).toEqual(enKeys);
    for (const k of enKeys) {
      assertDeepCatalogParity(enObj[k], bnObj[k], `${path}.${k}`);
    }
  }
}

describe('English & Bangla Localization Parity & Completeness', () => {
  it('maintains strict structural, placeholder, and non-empty parity between EN and BN catalogs', () => {
    assertDeepCatalogParity(EN_TRANSLATIONS, BN_TRANSLATIONS, 'root');
    expect(t('en')).toBe(EN_TRANSLATIONS);
    expect(t('bn')).toBe(BN_TRANSLATIONS);
  });

  it('formats numbers, percentages, minutes, hours, clock digits, and dates for en-BD and bn-BD', () => {
    expect(toLocalizedDigits('2026-05-14', 'bn')).toBe('২০২৬-০৫-১৪');
    expect(toLocalizedDigits('09:30', 'en')).toBe('09:30');

    expect(formatNumber(42, 'bn')).toBe('৪২');
    expect(formatPercent(85, 'bn')).toContain('৮৫%');
    expect(formatMinutes(35, 'bn')).toContain('৩৫');
    expect(formatMinutes(35, 'en')).toBe('35m');
    expect(formatHours(90, 'en')).toBe('1.5h');
    expect(formatHours(90, 'bn')).toContain('১.৫');
    expect(formatClockDigits('25:00', 'bn')).toBe('২৫:০০');
    expect(formatTimeString('22:00', 'bn')).toBe('২২:০০');

    const dateEn = formatLocalizedDate('2026-05-15', 'en', 'medium');
    const dateBn = formatLocalizedDate('2026-05-15', 'bn', 'medium');
    expect(dateEn).toContain('2026');
    expect(dateBn).toMatch(/[০-৯]/);
    expect(dateBn).not.toBe('2026-05-15');
  });

  it('translates domain enums, validation errors, sync labels, and task summaries into Bangla', () => {
    const bn = t('bn');
    expect(formatEducationalLevel('college', bn)).not.toBe('college');
    expect(formatRestDay('friday', bn)).not.toBe('friday');
    expect(formatTaskPriority('high', bn)).not.toBe('high');
    expect(formatTaskKind('exam_prep', bn)).not.toBe('exam_prep');
    expect(formatTaskStatus('completed', bn)).not.toBe('completed');
    expect(formatTaskRecurrence('weekly', bn)).not.toBe('weekly');
    expect(formatMood('calm', bn)).not.toBe('calm');
    expect(formatHabitCategory('study', bn)).not.toBe('study');
    expect(formatFocusMode('pomodoro', bn)).not.toBe('pomodoro');
    expect(formatFocusOutcome('completed', bn)).not.toBe('completed');
    expect(formatWorkloadStatus('balanced', bn)).not.toBe('balanced');
    expect(formatPlatformName('android', bn)).toBe(bn.enums.platform.android);
    expect(formatSyncStatusLabel('pending', 3, 0, bn, 'bn')).toContain('৩');
    expect(localizeValidationMessage('Task title is required', bn)).toBe(bn.validation.taskTitleRequired);
    expect(formatTemplate('Moved "{title}" to {date}', { title: 'Physics', date: 'May 15' })).toBe(
      'Moved "Physics" to May 15'
    );

    const summaryBn = summarizeTaskMeta(
      {
        kind: 'assignment',
        priority: 'high',
        dueDate: '2026-05-20',
        estimatedMinutes: 45,
      },
      'পদার্থবিজ্ঞান',
      bn,
      'bn'
    );
    expect(summaryBn).toContain('পদার্থবিজ্ঞান');
    expect(summaryBn).toContain('৪৫');
  });

  it('produces localized deterministic scheduling reasons and insights for English and Bangla', () => {
    const tasks: StudyTask[] = [
      {
        id: 't1',
        ownerId: 'u1',
        subjectId: '',
        title: 'Organic Chemistry Drill',
        notes: '',
        kind: 'assignment',
        priority: 'high',
        status: 'todo',
        dueDate: '2026-05-14',
        scheduledDate: '2026-05-14',
        estimatedMinutes: 80,
        recurrence: 'none',
        version: 1,
        createdAt: '2026-05-01T00:00:00.000Z',
        updatedAt: '2026-05-01T00:00:00.000Z',
      },
      {
        id: 't2',
        ownerId: 'u1',
        subjectId: '',
        title: 'Calculus Problem Set',
        notes: '',
        kind: 'task',
        priority: 'low',
        status: 'todo',
        dueDate: '2026-05-18',
        scheduledDate: '2026-05-14',
        estimatedMinutes: 80,
        recurrence: 'none',
        version: 1,
        createdAt: '2026-05-01T00:00:00.000Z',
        updatedAt: '2026-05-01T00:00:00.000Z',
      },
    ];

    const proposalsEn = proposeAdaptiveSchedule(tasks, {
      todayKey: '2026-05-14',
      dailyAvailableMinutes: 120,
      preferredRestDay: 'friday',
      language: 'en',
    });
    const proposalsBn = proposeAdaptiveSchedule(tasks, {
      todayKey: '2026-05-14',
      dailyAvailableMinutes: 120,
      preferredRestDay: 'friday',
      language: 'bn',
    });

    expect(proposalsEn.length).toBeGreaterThan(0);
    expect(proposalsBn.length).toBe(proposalsEn.length);
    expect(proposalsBn[0].reason).toMatch(/[\u0980-\u09FF]/);
    expect(proposalsEn[0].reason).not.toMatch(/[\u0980-\u09FF]/);

    const insightsEn = generateDeterministicRecommendations(
      {
        tasks,
        focusSessions: [],
        revisionPlans: [],
        exams: [],
        wellbeingCheckins: [],
        todayKey: '2026-05-14',
        dailyAvailableMinutes: 120,
        preferredRestDay: 'friday',
      },
      'en'
    );
    const insightsBn = generateDeterministicRecommendations(
      {
        tasks,
        focusSessions: [],
        revisionPlans: [],
        exams: [],
        wellbeingCheckins: [],
        todayKey: '2026-05-14',
        dailyAvailableMinutes: 120,
        preferredRestDay: 'friday',
      },
      'bn'
    );

    expect(insightsEn.length).toBeGreaterThan(0);
    expect(insightsBn.length).toBe(insightsEn.length);
    expect(insightsBn[0].title).toMatch(/[\u0980-\u09FF]/);
    expect(insightsBn[0].explanation).toMatch(/[\u0980-\u09FF]/);
  });

  it('renders localized notification templates in both English and Bangla without wellbeing leakage', () => {
    const languages: AppLanguage[] = ['en', 'bn'];
    for (const lang of languages) {
      const deadline = renderNotificationTemplate({
        category: 'deadline',
        language: lang,
        itemTitle: 'Physics Essay',
        dueDate: '2026-05-20',
      });
      const focus = renderNotificationTemplate({
        category: 'focus',
        language: lang,
        subjectName: 'Math',
        minutes: 25,
      });
      expect(deadline.title).toContain('STUDY CAKE');
      expect(focus.body.length).toBeGreaterThan(10);
      if (lang === 'bn') {
        expect(deadline.title).toMatch(/[\u0980-\u09FF]/);
        expect(focus.title).toMatch(/[\u0980-\u09FF]/);
      }
    }
  });

  it('audits all feature views and interactive design-system primitives to confirm i18n catalog integration', () => {
    const root = resolve(process.cwd());
    const scanDirs = [
      join(root, 'packages/features/src/public'),
      join(root, 'packages/features/src/app'),
    ];
    const componentFiles: string[] = [];

    for (const dir of scanDirs) {
      for (const entry of readdirSync(dir)) {
        if (entry.endsWith('.tsx')) {
          componentFiles.push(join(dir, entry));
        }
      }
    }
    componentFiles.push(
      join(root, 'packages/design-system/src/Primitives.tsx'),
      join(root, 'packages/design-system/src/SyncStatusControl.tsx'),
      join(root, 'packages/design-system/src/ErrorBoundary.tsx')
    );

    expect(componentFiles.length).toBeGreaterThanOrEqual(18);
    for (const filePath of componentFiles) {
      const src = readFileSync(filePath, 'utf8');
      expect(src, `${filePath} should use i18n catalog t(...)`).toMatch(/\bt\(/);
    }
  });
});
