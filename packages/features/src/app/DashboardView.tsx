import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  Calendar,
  Check,
  Clock,
  Filter,
  Heart,
  Plus,
  Sparkles,
  CheckSquare,
  School,
  FileText,
  Activity,
  History,
  TrendingUp,
  Award,
} from 'lucide-react';
import {
  analyzeWorkloadCapacity,
  buildDailyMotivationPopup,
  calculateDailyProgressPercentage,
  calculateFocusConsistency,
  calculateHabitConsistency,
  formatHours,
  formatLocalizedDate,
  formatMinutes,
  formatMood,
  formatNumber,
  formatPercent,
  formatTaskKind,
  formatTaskPriority,
  formatTemplate,
  generateDeterministicRecommendations,
  getDueRevisionPlans,
  getZonedDateAndDay,
  sortTasksByAdaptivePriority,
  t,
  type AppLanguage,
  type DailyMotivationResult,
  type WeekDayKey,
} from '../../../core/src';
import { EditorialCard, EmptyState, FeedbackBanner, LoadingState } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';
import { LiveDayDisplay } from './LiveDayDisplay';
import { DailyProgressPopupModal } from './DailyProgressPopupModal';
import {
  aggregateDailyStudyHistory,
  aggregateSubjectDistribution,
  generateCalendarHeatmap,
  getDateRangeBounds,
  type HistoricalDateRange,
  AnimatedNumber,
  StudyTimeHistoryChart,
  SubjectDistributionChart,
  DailyRhythmChart,
  AcademicJourneyChart,
  StudyActivityHeatmap,
} from './academicHistory';

function getGreeting(lang: AppLanguage): string {
  const copy = t(lang);
  const hour = new Date().getHours();
  if (hour < 12) return copy.dashboard.greetingMorning;
  if (hour < 17) return copy.dashboard.greetingAfternoon;
  return copy.dashboard.greetingEvening;
}

const WEEK_DAY_KEYS: WeekDayKey[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export const DashboardView: React.FC = () => {
  const {
    uid,
    dataLoading,
    language,
    profile,
    subjects,
    tasks,
    focusSessions,
    wellbeingCheckins,
    habits,
    habitLogs,
    exams,
    revisionPlans,
    weekRoutine,
    completedRoutineIdsByDate,
    studyReflectionsByDate,
    notificationSettings,
    updateTask,
    toggleRoutineSessionDone,
    saveStudyReflection,
  } = useStudyCakeStore();

  const copy = t(language);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [motivationModalOpen, setMotivationModalOpen] = useState(false);
  const [motivationPopupResult, setMotivationPopupResult] = useState<DailyMotivationResult | null>(null);

  const initialZoned = useMemo(
    () => getZonedDateAndDay(new Date(), notificationSettings?.timezone),
    [notificationSettings?.timezone]
  );
  const [liveDateKey, setLiveDateKey] = useState<string>(initialZoned.dateKey);
  const [liveDayKey, setLiveDayKey] = useState<WeekDayKey>(initialZoned.dayKey);

  const handleDayRollover = (newDay: WeekDayKey, newDate: string) => {
    setLiveDayKey(newDay);
    setLiveDateKey(newDate);
  };

  const todayKey = liveDateKey;
  const formattedDate = formatLocalizedDate(todayKey, language, 'full');
  const todayDayKey = liveDayKey;

  const capacity = profile?.dailyAvailableMinutes ?? 180;
  const restDay = profile?.preferredRestDay ?? 'friday';

  // History & Journal Filter State
  const [historyRange, setHistoryRange] = useState<HistoricalDateRange>('last_7_days');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [activityTypeFilter, setActivityTypeFilter] = useState<'all' | 'focus' | 'tasks' | 'revisions'>('all');
  const [customStartDate, setCustomStartDate] = useState<string>(todayKey);
  const [customEndDate, setCustomEndDate] = useState<string>(todayKey);

  // Journal Reflection State (synced via store + Firestore weekRoutine)
  const [journalReflectionText, setJournalReflectionText] = useState<string>('');
  const [editingReflection, setEditingReflection] = useState<boolean>(false);
  const [savingReflection, setSavingReflection] = useState<boolean>(false);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);
  const subjectIconMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.icon || '📖'])), [subjects]);

  // Today's Routine Schedule (from Week Study Routine module)
  const todayScheduledRoutine = useMemo(() => {
    if (!weekRoutine || !weekRoutine.days) return null;
    return weekRoutine.days[todayDayKey] || null;
  }, [weekRoutine, todayDayKey]);

  // Today's Tasks
  const todaysTasks = useMemo(
    () =>
      sortTasksByAdaptivePriority(
        tasks.filter(
          (tItem) =>
            tItem.scheduledDate === todayKey ||
            (tItem.dueDate === todayKey && tItem.status !== 'completed')
        ),
        todayKey
      ),
    [tasks, todayKey]
  );

  const completedTodayTasks = useMemo(
    () =>
      tasks.filter(
        (tItem) => tItem.status === 'completed' && (tItem.updatedAt?.startsWith(todayKey) || tItem.scheduledDate === todayKey)
      ),
    [tasks, todayKey]
  );

  const unfinishedTasks = useMemo(
    () => tasks.filter((tItem) => tItem.status !== 'completed'),
    [tasks]
  );

  // Today's Focus Sessions (Actual recorded sessions)
  const todaysFocusSessions = useMemo(
    () => focusSessions.filter((f) => f.dateKey === todayKey && f.outcome === 'completed'),
    [focusSessions, todayKey]
  );

  const todayActualStudyMinutes = useMemo(
    () =>
      todaysFocusSessions.reduce(
        (acc, cur) => acc + (cur.actualMinutes || cur.plannedMinutes || 0),
        0
      ),
    [todaysFocusSessions]
  );

  const todayRoutineSessions = todayScheduledRoutine?.studySessions ?? [];
  const todayCompletedRoutineIds = useMemo(
    () => completedRoutineIdsByDate[todayKey] ?? [],
    [completedRoutineIdsByDate, todayKey]
  );
  const completedRoutineCount = useMemo(
    () => todayRoutineSessions.filter((s) => todayCompletedRoutineIds.includes(s.id)).length,
    [todayRoutineSessions, todayCompletedRoutineIds]
  );
  const todaysCompletedTaskCount = useMemo(
    () => todaysTasks.filter((tItem) => tItem.status === 'completed').length,
    [todaysTasks]
  );

  const dailyProgress = useMemo(
    () =>
      calculateDailyProgressPercentage({
        routineSessionsCount: todayRoutineSessions.length,
        completedRoutineSessionsCount: completedRoutineCount,
        tasksCount: todaysTasks.length,
        completedTasksCount: todaysCompletedTaskCount,
        focusMinutesToday: todayActualStudyMinutes,
        dailyCapacityMinutes: capacity,
      }),
    [
      todayRoutineSessions.length,
      completedRoutineCount,
      todaysTasks.length,
      todaysCompletedTaskCount,
      todayActualStudyMinutes,
      capacity,
    ]
  );
  const usedFocusFallback =
    todayRoutineSessions.length === 0 && todaysTasks.length === 0 && todayActualStudyMinutes > 0;

  const upcomingDeadlines = useMemo(
    () =>
      tasks
        .filter((tItem) => tItem.status !== 'completed' && tItem.dueDate >= todayKey)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 4),
    [tasks, todayKey]
  );

  const workload = useMemo(
    () =>
      analyzeWorkloadCapacity({
        tasks,
        todayKey,
        dailyAvailableMinutes: capacity,
        preferredRestDay: restDay,
      }),
    [tasks, todayKey, capacity, restDay]
  );

  const focusMetrics = useMemo(
    () => calculateFocusConsistency(focusSessions, todayKey),
    [focusSessions, todayKey]
  );

  const habitSummaries = useMemo(
    () => calculateHabitConsistency(habits, habitLogs, todayKey),
    [habits, habitLogs, todayKey]
  );

  const dueRevisions = useMemo(
    () => getDueRevisionPlans(revisionPlans, todayKey),
    [revisionPlans, todayKey]
  );

  const recommendations = useMemo(
    () =>
      generateDeterministicRecommendations(
        {
          todayKey,
          dailyAvailableMinutes: capacity,
          preferredRestDay: restDay,
          tasks,
          focusSessions,
          revisionPlans,
          exams,
          wellbeingCheckins,
        },
        language
      ),
    [todayKey, capacity, restDay, tasks, focusSessions, revisionPlans, exams, wellbeingCheckins, language]
  );

  const todayCheckin = wellbeingCheckins.find((c) => c.dateKey === todayKey) ?? null;

  // Historical aggregation bounds based on selected filter
  const bounds = useMemo(
    () => getDateRangeBounds(historyRange, customStartDate, customEndDate),
    [historyRange, customStartDate, customEndDate]
  );

  // Filtered focus sessions by subject if selected
  const subjectFilteredFocusSessions = useMemo(() => {
    if (selectedSubjectFilter === 'all') return focusSessions;
    return focusSessions.filter((f) => f.subjectId === selectedSubjectFilter);
  }, [focusSessions, selectedSubjectFilter]);

  // Aggregated data points for graphs
  const dailyHistoryData = useMemo(
    () => aggregateDailyStudyHistory(subjectFilteredFocusSessions, tasks, bounds, language, weekRoutine, completedRoutineIdsByDate),
    [subjectFilteredFocusSessions, tasks, bounds, language, weekRoutine, completedRoutineIdsByDate]
  );

  const subjectDistributionData = useMemo(
    () => aggregateSubjectDistribution(focusSessions, subjects, bounds, weekRoutine, completedRoutineIdsByDate),
    [focusSessions, subjects, bounds, weekRoutine, completedRoutineIdsByDate]
  );

  const heatmapDays = useMemo(
    () => generateCalendarHeatmap(subjectFilteredFocusSessions, tasks, 84, weekRoutine, completedRoutineIdsByDate),
    [subjectFilteredFocusSessions, tasks, weekRoutine, completedRoutineIdsByDate]
  );

  const historyTotals = useMemo(() => {
    const mins = dailyHistoryData.reduce((acc, cur) => acc + cur.actualMinutes, 0);
    const sessions = dailyHistoryData.reduce((acc, cur) => acc + cur.completedSessions, 0);
    const completedTasksCount = dailyHistoryData.reduce((acc, cur) => acc + cur.tasksCompleted, 0);
    return {
      hours: Number((mins / 60).toFixed(1)),
      minutes: mins,
      sessions,
      completedTasksCount,
    };
  }, [dailyHistoryData]);

  // Chronological Daily Timeline of Today's Activity
  const todayTimeline = useMemo(() => {
    const events: Array<{ id: string; time: string; title: string; subtitle: string; icon: string; category: string }> = [];

    for (const fs of todaysFocusSessions) {
      const timeStr = fs.startedAtIso ? new Date(fs.startedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today';
      events.push({
        id: fs.id,
        time: timeStr,
        title: `${subjectIconMap.get(fs.subjectId) || '📖'} Focus Session: ${subjectMap.get(fs.subjectId) || 'General'}`,
        subtitle: `${fs.actualMinutes || fs.plannedMinutes}m studied (${fs.mode} mode)`,
        icon: 'clock',
        category: 'focus',
      });
    }

    for (const t of completedTodayTasks) {
      events.push({
        id: t.id,
        time: 'Completed',
        title: `Task Completed: ${t.title}`,
        subtitle: `${subjectMap.get(t.subjectId) || copy.common.general} · ${formatTaskKind(t.kind, copy)}`,
        icon: 'task',
        category: 'task',
      });
    }

    if (todayCheckin) {
      events.push({
        id: todayCheckin.id,
        time: 'Check-in',
        title: `Wellbeing: ${formatMood(todayCheckin.mood, copy)}`,
        subtitle: `Energy ${todayCheckin.energyLevel}/5 · Stress ${todayCheckin.stressLevel}/5`,
        icon: 'heart',
        category: 'wellbeing',
      });
    }

    return events;
  }, [todaysFocusSessions, completedTodayTasks, todayCheckin, subjectIconMap, subjectMap, copy]);

  const openDailyMotivationPopup = (
    percentOverride?: number,
    overrides?: {
      completedRoutineIds?: string[];
      tasksList?: typeof tasks;
      todaysTasksList?: typeof todaysTasks;
    }
  ) => {
    const pct = percentOverride ?? dailyProgress.percent;
    const effectiveCompletedIds = overrides?.completedRoutineIds ?? todayCompletedRoutineIds;
    const effectiveAllTasks = overrides?.tasksList ?? tasks;
    const effectiveTodaysTasks = overrides?.todaysTasksList ?? todaysTasks;

    setMotivationPopupResult(
      buildDailyMotivationPopup({
        percent: pct,
        language,
        uidScope: uid ?? 'guest',
        studentName: profile?.fullName,
        algorithmic: {
          todayKey,
          hourOfDay: new Date().getHours(),
          routineSessions: todayRoutineSessions,
          completedRoutineSessionIds: effectiveCompletedIds,
          todaysTasks: effectiveTodaysTasks,
          allTasks: effectiveAllTasks,
          focusSessions,
          dailyCapacityMinutes: capacity,
          habits,
          habitLogs,
          revisionPlans,
          subjects,
          language,
        },
      })
    );
    setMotivationModalOpen(true);
  };

  const maybeTriggerMilestonePopup = (
    prevPct: number,
    nextPct: number,
    overrides?: {
      completedRoutineIds?: string[];
      tasksList?: typeof tasks;
      todaysTasksList?: typeof todaysTasks;
    }
  ) => {
    const crossedCelebration =
      (prevPct < 90 && nextPct >= 90) || (prevPct < 100 && nextPct === 100);
    const crossedMomentum = prevPct < 30 && nextPct >= 30 && nextPct < 90;
    if (crossedCelebration || crossedMomentum) {
      openDailyMotivationPopup(nextPct, overrides);
    }
  };

  const handleToggleRoutineSessionDone = async (sessionId: string, targetDateKey?: string) => {
    const targetKey = targetDateKey ?? todayKey;
    const isTargetToday = targetKey === todayKey;
    const targetIds = completedRoutineIdsByDate[targetKey] ?? [];
    const wasDone = targetIds.includes(sessionId);
    setActionError(null);
    try {
      await toggleRoutineSessionDone(targetKey, sessionId);
      if (!wasDone && isTargetToday) {
        const nextIds = [...todayCompletedRoutineIds, sessionId];
        const next = calculateDailyProgressPercentage({
          routineSessionsCount: todayRoutineSessions.length,
          completedRoutineSessionsCount: completedRoutineCount + 1,
          tasksCount: todaysTasks.length,
          completedTasksCount: todaysCompletedTaskCount,
          focusMinutesToday: todayActualStudyMinutes,
          dailyCapacityMinutes: capacity,
        });
        maybeTriggerMilestonePopup(dailyProgress.percent, next.percent, {
          completedRoutineIds: nextIds,
        });
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : copy.common.syncFailed);
    }
  };

  const handleToggleTaskDone = async (taskId: string) => {
    const task = tasks.find((x) => x.id === taskId);
    if (!task) return;
    setActionError(null);
    const isCompleting = task.status !== 'completed';
    const countsTowardToday = todaysTasks.some((tItem) => tItem.id === taskId);
    try {
      await updateTask(task, { status: isCompleting ? 'completed' : 'todo' });
      if (isCompleting && countsTowardToday) {
        const patchTask = (tItem: (typeof tasks)[number]) =>
          tItem.id === taskId ? { ...tItem, status: 'completed' as const } : tItem;
        const next = calculateDailyProgressPercentage({
          routineSessionsCount: todayRoutineSessions.length,
          completedRoutineSessionsCount: completedRoutineCount,
          tasksCount: todaysTasks.length,
          completedTasksCount: todaysCompletedTaskCount + 1,
          focusMinutesToday: todayActualStudyMinutes,
          dailyCapacityMinutes: capacity,
        });
        maybeTriggerMilestonePopup(dailyProgress.percent, next.percent, {
          tasksList: tasks.map(patchTask),
          todaysTasksList: todaysTasks.map(patchTask),
        });
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : copy.common.syncFailed);
    }
  };

  const handleApproveProposal = async (taskId?: string, proposedDate?: string) => {
    if (!taskId || !proposedDate) return;
    const task = tasks.find((x) => x.id === taskId);
    if (!task) return;
    setActionError(null);
    try {
      await updateTask(task, { scheduledDate: proposedDate });
      setActionMsg(
        formatTemplate(copy.dashboard.rescheduledMsg, {
          title: task.title,
          date: formatLocalizedDate(proposedDate, language, 'medium'),
        })
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : copy.common.syncFailed);
    }
  };

  const handleSaveReflection = async () => {
    const trimmed = journalReflectionText.trim();
    if (!trimmed) return;
    setActionError(null);
    setSavingReflection(true);
    try {
      await saveStudyReflection(todayKey, trimmed);
      setJournalReflectionText('');
      setEditingReflection(false);
      setActionMsg('Personal study reflection saved & synced to your journal.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : copy.common.syncFailed);
    } finally {
      setSavingReflection(false);
    }
  };

  if (dataLoading && !profile) {
    return <LoadingState language={language} />;
  }

  return (
    <div className="space-y-10 animate-page-fade-in">
      {/* ========================================================== */}
      {/* 0. LIVE DAY DISPLAY, CLOCK & ROUTINE SYNC */}
      {/* ========================================================== */}
      <LiveDayDisplay
        language={language}
        timezone={notificationSettings?.timezone}
        weekRoutine={weekRoutine}
        subjects={subjects}
        completedRoutineIdsByDate={completedRoutineIdsByDate}
        completedRoutineSessionIds={todayCompletedRoutineIds}
        dailyProgressPercent={dailyProgress.percent}
        onToggleRoutineSessionDone={handleToggleRoutineSessionDone}
        onOpenProgressPopup={() => openDailyMotivationPopup()}
        onDayChange={handleDayRollover}
      />

      {/* ========================================================== */}
      {/* 1. EDITORIAL HEADER & WELCOME NARRATIVE */}
      {/* ========================================================== */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 pb-6 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <div className="space-y-2 max-w-2xl min-w-0">
          <p className="text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] tracking-wider uppercase">
            {formattedDate}
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#24231F] dark:text-[#FAF8F1] leading-tight">
            {getGreeting(language)}, {profile?.fullName?.split(' ')[0] || copy.dashboard.defaultStudentName}।
          </h1>
          <p className="text-overview-primary font-accent italic text-[#5C584D] dark:text-[#C8C0AA] leading-relaxed">
            “True academic growth comes from unhurried focus and sustainable rhythm.”
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => openDailyMotivationPopup()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-[15px] font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#524E44] bg-[#E8D99C]/80 hover:bg-[#E8D99C] dark:bg-[#3F3C34] dark:hover:bg-[#4D493F] text-[#24231F] dark:text-[#FAF8F1] transition-all editorial-interactive-card shadow-xs"
          >
            <Award className="w-4 h-4 text-[#A87B65] dark:text-[#E8D99C]" />
            <span>{copy.motivation.checkProgressBtn}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] text-[11px] font-bold tabular-nums">
              {formatPercent(dailyProgress.percent, language)}
            </span>
          </button>
          <Link
            to="/app/routine"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-[15px] font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#24231F] hover:bg-[#F2E8C8]/50 dark:hover:bg-[#2E2C26] transition-all editorial-interactive-card shadow-xs"
          >
            <Calendar className="w-4 h-4 text-[#24231F] dark:text-[#E8D99C]" />
            <span>Weekly Routine</span>
          </Link>
          <Link
            to="/app/focus"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-[15px] font-semibold rounded-xl bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 transition-opacity editorial-interactive-card shadow-xs"
          >
            <Clock className="w-4 h-4" />
            <span>{copy.dashboard.startFocusBtn}</span>
          </Link>
          <Link
            to="/app/wellbeing"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-[15px] font-medium rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#24231F] hover:bg-[#F2E8C8]/40 transition-colors editorial-interactive-card"
          >
            <Heart className="w-4 h-4 text-[#A87B65]" />
            <span>{todayCheckin ? copy.dashboard.updateCheckinBtn : copy.dashboard.dailyCheckinBtn}</span>
          </Link>
        </div>
      </div>

      {actionError && (
        <FeedbackBanner tone="error" message={actionError} onDismiss={() => setActionError(null)} language={language} />
      )}
      {actionMsg && (
        <FeedbackBanner tone="success" message={actionMsg} onDismiss={() => setActionMsg(null)} language={language} />
      )}

      {/* ========================================================== */}
      {/* 2. STATISTIC METRIC BLOCKS (WITH ANIMATED COUNT-UP) */}
      {/* ========================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <EditorialCard className="editorial-interactive-card">
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.dashboard.cardPlannedTitle}</p>
          <p className="mt-2 font-editorial text-3xl tabular-nums">
            <AnimatedNumber value={workload.todayPlannedMinutes} /> {copy.common.minuteUnitShort}
          </p>
          <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
            {formatTemplate(copy.dashboard.cardCapacityOf, {
              utilization: formatPercent(workload.todayUtilizationPercent, language),
              capacity: formatMinutes(workload.dailyAvailableMinutes, language, copy.common.minuteUnitShort),
            })}
          </p>
        </EditorialCard>

        <EditorialCard className="editorial-interactive-card">
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.dashboard.cardFocusTitle}</p>
          <p className="mt-2 font-editorial text-3xl tabular-nums">
            <AnimatedNumber value={Number((focusMetrics.totalFocusMinutes / 60).toFixed(1))} decimals={1} /> {copy.common.hourUnitShort}
          </p>
          <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
            <AnimatedNumber value={focusMetrics.completedSessions} /> {copy.dashboard.cardCompletedSuffix} ·{' '}
            {formatPercent(focusMetrics.completionRatePercent, language)} {copy.dashboard.cardRateSuffix}
          </p>
        </EditorialCard>

        <EditorialCard className="editorial-interactive-card">
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.dashboard.cardRevisionTitle}</p>
          <p className="mt-2 font-editorial text-3xl tabular-nums">
            <AnimatedNumber value={dueRevisions.length} />
          </p>
          <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA]">
            {dueRevisions.length === 1 ? copy.dashboard.cardTopicSingular : copy.dashboard.cardTopicPlural}
          </p>
        </EditorialCard>

        <EditorialCard warm className="editorial-interactive-card">
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.dashboard.cardWellbeingTitle}</p>
          <p className="mt-2 font-editorial text-3xl">
            {todayCheckin ? formatMood(todayCheckin.mood, copy) : copy.dashboard.cardWellbeingOptional}
          </p>
          <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
            {todayCheckin
              ? `${copy.dashboard.cardWellbeingEnergy} ${formatNumber(todayCheckin.energyLevel, language)}/${formatNumber(5, language)} · ${copy.dashboard.cardWellbeingStress} ${formatNumber(todayCheckin.stressLevel, language)}/${formatNumber(5, language)}`
              : copy.dashboard.cardWellbeingNone}
          </p>
        </EditorialCard>
      </div>

      {/* ========================================================== */}
      {/* 3. TODAY'S STUDY JOURNAL (SECTION A) */}
      {/* ========================================================== */}
      <section className="bg-[#F2E8C8]/35 dark:bg-[#2A2823] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs editorial-interactive-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8D99C] dark:bg-[#3F3C34] text-xs font-semibold text-[#24231F] dark:text-[#FAF8F1]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Personal Study Journal</span>
            </div>
            <h2 className="font-editorial text-3xl sm:text-4xl text-[#24231F] dark:text-[#FAF8F1]">
              Today’s Study Journal
            </h2>
            <p className="text-body-standard text-[#5C584D] dark:text-[#C8C0AA]">
              Your actual recorded study hours, covered chapters, and completed academic milestones for today.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] bg-white dark:bg-[#24231F] px-3 py-2 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34]">
            <Calendar className="w-4 h-4 text-[#24231F] dark:text-[#E8D99C]" />
            <span>{formattedDate}</span>
          </div>
        </div>

        {/* 4 Cards: Studied Today, Completed Today, Today's Study Time, Remaining Work */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* A. Studied Today */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-3">
            <h3 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">Studied Today</h3>
            {todaysFocusSessions.length === 0 ? (
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] leading-relaxed">
                No focus study sessions completed yet today. Start a timer in Focus Lab to log study records.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {todaysFocusSessions.map((fs) => (
                  <div key={fs.id} className="p-2.5 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9]/50 text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold">
                      <span>{subjectIconMap.get(fs.subjectId)} {subjectMap.get(fs.subjectId) || 'Study'}</span>
                      <span className="font-mono text-[#24231F] dark:text-[#E8D99C]">{fs.actualMinutes}m</span>
                    </div>
                    <p className="text-[11px] text-[#5C584D] dark:text-[#C8C0AA]">
                      {fs.mode} · Completed
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* B. Completed Today */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-3">
            <h3 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">Completed Today</h3>
            {completedTodayTasks.length === 0 ? (
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] leading-relaxed">
                No tasks checked off today yet. Click check on tasks below when finished.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {completedTodayTasks.map((t) => (
                  <div key={t.id} className="flex items-center gap-2 text-xs p-2 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9]/40">
                    <CheckSquare className="w-4 h-4 text-[#24231F] dark:text-[#E8D99C] shrink-0" />
                    <span className="truncate line-through text-[#5C584D]">{t.title}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* C. Actual Study Time */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-3">
            <h3 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">Actual Study Time</h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#D8D0B9]/40">
                <span className="text-[#5C584D] dark:text-[#C8C0AA]">Actual Duration</span>
                <span className="font-bold tabular-nums text-sm text-[#24231F] dark:text-[#FAF8F1]">
                  {formatHours(todayActualStudyMinutes, language, 'h')}
                </span>
              </div>
              <div className="flex items-center justify-between pb-1.5 border-b border-[#D8D0B9]/40">
                <span className="text-[#5C584D] dark:text-[#C8C0AA]">Completed Sessions</span>
                <span className="font-bold tabular-nums">{todaysFocusSessions.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5C584D] dark:text-[#C8C0AA]">Planned Load</span>
                <span className="font-bold tabular-nums text-[#5C584D]">
                  {formatMinutes(workload.todayPlannedMinutes, language, 'm')}
                </span>
              </div>
            </div>
          </div>

          {/* D. Remaining Work */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-3">
            <h3 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">Remaining Work</h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#D8D0B9]/40">
                <span className="text-[#5C584D] dark:text-[#C8C0AA]">Unfinished Tasks</span>
                <span className="font-bold tabular-nums">{unfinishedTasks.length} tasks</span>
              </div>
              <div className="flex items-center justify-between pb-1.5 border-b border-[#D8D0B9]/40">
                <span className="text-[#5C584D] dark:text-[#C8C0AA]">Upcoming Deadlines</span>
                <span className="font-bold tabular-nums">{upcomingDeadlines.length} due</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5C584D] dark:text-[#C8C0AA]">Today's Routine</span>
                <span className="font-bold tabular-nums">
                  {todayScheduledRoutine?.studySessions?.length || 0} sessions
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Daily Reflection & Today's Timeline Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-[#D8D0B9]/50 dark:border-[#3F3C34]">
          {/* Daily Reflection Note */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-3">
            <h3 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#24231F] dark:text-[#E8D99C]" />
              <span>Daily Study Reflection</span>
            </h3>

            {studyReflectionsByDate[todayKey] && !editingReflection ? (
              <div className="p-4 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9]/60 space-y-2">
                <p className="text-[15px] italic text-[#34322D] dark:text-[#FAF8F1] leading-relaxed">
                  "{studyReflectionsByDate[todayKey]}"
                </p>
                <div className="flex items-center justify-between text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                  <span>Saved for {formattedDate}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setJournalReflectionText(studyReflectionsByDate[todayKey] || '');
                      setEditingReflection(true);
                    }}
                    className="font-semibold underline hover:text-[#24231F]"
                  >
                    Edit Note
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <textarea
                  rows={2}
                  placeholder="Record a thought on what worked well, what was challenging, or how focused you felt today..."
                  value={journalReflectionText}
                  onChange={(e) => setJournalReflectionText(e.target.value)}
                  className="w-full p-3 text-[15px] rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] text-[#24231F] dark:text-[#FAF8F1] resize-none focus:outline-none focus:ring-1 focus:ring-[#24231F]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveReflection()}
                    disabled={savingReflection || !journalReflectionText.trim()}
                    className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 disabled:opacity-40 transition-opacity"
                  >
                    Save Reflection Note
                  </button>
                  {editingReflection && studyReflectionsByDate[todayKey] && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReflection(false);
                        setJournalReflectionText('');
                      }}
                      className="px-3.5 py-2 text-xs font-medium rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34]"
                    >
                      {copy.common.cancel}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Today's Chronological Timeline */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-3">
            <h3 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#24231F] dark:text-[#E8D99C]" />
              <span>Today’s Activity Timeline</span>
            </h3>

            {todayTimeline.length === 0 ? (
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                No recorded study milestones today yet. Start a session or check off a task to view the timeline.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                {todayTimeline.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 p-2.5 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9]/40 text-xs">
                    <span className="font-mono text-[11px] font-semibold text-[#5C584D] dark:text-[#C8C0AA] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 shrink-0">
                      {item.time}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-[#24231F] dark:text-[#FAF8F1] truncate">{item.title}</p>
                      <p className="text-[11px] text-[#5C584D] dark:text-[#C8C0AA]">{item.subtitle}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ========================================================== */}
      {/* 4. MY STUDY HISTORY & INTERACTIVE GRAPHS (SECTION 3 & 4) */}
      {/* ========================================================== */}
      <section className="bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-2xl p-6 sm:p-8 space-y-8 shadow-xs editorial-interactive-card">
        {/* Section Header & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F2E8C8] dark:bg-[#3F3C34] text-xs font-semibold text-[#24231F] dark:text-[#FAF8F1]">
              <History className="w-3.5 h-3.5" />
              <span>Comprehensive Academic Analytics</span>
            </div>
            <h2 className="font-editorial text-3xl sm:text-4xl text-[#24231F] dark:text-[#FAF8F1]">
              My Study History
            </h2>
            <p className="text-body-standard text-[#5C584D] dark:text-[#C8C0AA]">
              Explore your actual study patterns across days, weeks, months, or all time with genuine recorded data.
            </p>
          </div>

          {/* Interactive Filters Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-[#5C584D] dark:text-[#C8C0AA]" />
              <select
                value={historyRange}
                onChange={(e) => setHistoryRange(e.target.value as HistoricalDateRange)}
                aria-label="Filter study history by date range"
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] text-[#24231F] dark:text-[#FAF8F1]"
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="last_7_days">Last 7 Days</option>
                <option value="last_30_days">Last 30 Days</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="last_3_months">Last 3 Months</option>
                <option value="last_6_months">Last 6 Months</option>
                <option value="this_year">This Year</option>
                <option value="all_time">All Time</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>

            {historyRange === 'custom' && (
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                />
                <span>to</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                />
              </div>
            )}

            <select
              value={selectedSubjectFilter}
              onChange={(e) => setSelectedSubjectFilter(e.target.value)}
              aria-label="Filter study history by subject"
              className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] text-[#24231F] dark:text-[#FAF8F1]"
            >
              <option value="all">All Subjects</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.icon || '📖'} {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Historical Summary Metric Pill Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34]">
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">Total Recorded Duration</p>
            <p className="font-editorial text-2xl mt-1 tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
              <AnimatedNumber value={historyTotals.hours} decimals={1} /> hrs
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34]">
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">Completed Focus Sessions</p>
            <p className="font-editorial text-2xl mt-1 tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
              <AnimatedNumber value={historyTotals.sessions} />
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34]">
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">Tasks Finished In Range</p>
            <p className="font-editorial text-2xl mt-1 tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
              <AnimatedNumber value={historyTotals.completedTasksCount} />
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34]">
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">Active Subjects Covered</p>
            <p className="font-editorial text-2xl mt-1 tabular-nums text-[#24231F] dark:text-[#FAF8F1]">
              <AnimatedNumber value={subjectDistributionData.length} />
            </p>
          </div>
        </div>

        {/* Graph 1: STUDY TIME HISTORY & Graph 2: WHERE YOUR STUDY TIME WENT */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-4">
          {/* Graph 1: Time Series Area Chart */}
          <div className="p-6 rounded-2xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] space-y-4">
            <div>
              <h3 className="font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1]">
                Study Time Over History
              </h3>
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                Daily actual study duration trend over the selected date range.
              </p>
            </div>
            <StudyTimeHistoryChart data={dailyHistoryData} />
          </div>

          {/* Graph 2: Subject Distribution Doughnut */}
          <div className="p-6 rounded-2xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] space-y-4">
            <div>
              <h3 className="font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1]">
                Where Your Study Time Went
              </h3>
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                Proportional breakdown of verified study time across your subjects.
              </p>
            </div>
            <SubjectDistributionChart data={subjectDistributionData} />
          </div>
        </div>

        {/* Graph 3: DAILY STUDY RHYTHM & Graph 4: ACADEMIC JOURNEY */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-4">
          {/* Graph 3: Daily Rhythm Bar Chart */}
          <div className="p-6 rounded-2xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] space-y-4">
            <div>
              <h3 className="font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1]">
                Your Daily Study Rhythm
              </h3>
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                Recent daily study volume comparison across recorded sessions.
              </p>
            </div>
            <DailyRhythmChart data={dailyHistoryData} />
          </div>

          {/* Graph 4: Academic Journey Comparison */}
          <div className="p-6 rounded-2xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] space-y-4">
            <div>
              <h3 className="font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1]">
                Your Academic Journey
              </h3>
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                Period-over-period consistency and verified task completion milestones.
              </p>
            </div>
            <AcademicJourneyChart focusSessions={subjectFilteredFocusSessions} tasks={tasks} language={language} />
          </div>
        </div>

        {/* Graph 5: ACADEMIC ACTIVITY CALENDAR (Heatmap Matrix) */}
        <div className="p-6 rounded-2xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] space-y-4 pt-4">
          <div>
            <h3 className="font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1]">
              Academic Activity Calendar
            </h3>
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
              Visual intensity matrix reflecting recorded focus sessions and completed tasks over the last 12 weeks.
            </p>
          </div>
          <StudyActivityHeatmap days={heatmapDays} />
        </div>
      </section>

      {/* ========================================================== */}
      {/* 5. PRESERVED EXISTING WORKSPACE: TODAY'S TASKS & DEADLINES */}
      {/* ========================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Today's Tasks & Upcoming Deadlines */}
        <div className="lg:col-span-7 space-y-6">
          <EditorialCard className="editorial-interactive-card">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
              <h2 className="font-editorial text-2xl">{copy.dashboard.todaysTasksTitle}</h2>
              <Link
                to="/app/planner"
                className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline underline-offset-4"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{copy.dashboard.manageInPlanner}</span>
              </Link>
            </div>

            {todaysTasks.length === 0 ? (
              <div className="pt-5">
                <EmptyState
                  title={copy.dashboard.noTasksTodayTitle}
                  description={copy.dashboard.noTasksTodayDesc}
                />
              </div>
            ) : (
              <div className="divide-y divide-[#D8D0B9] dark:divide-[#3F3C34] mt-2">
                {todaysTasks.map((task) => {
                  const done = task.status === 'completed';
                  return (
                    <div key={task.id} className="py-3.5 flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => void handleToggleTaskDone(task.id)}
                        className="flex items-start gap-3 text-left min-w-0 flex-1"
                      >
                        <span
                          className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                            done
                              ? 'bg-[#24231F] border-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:border-[#E8D99C] dark:text-[#24231F]'
                              : 'border-[#24231F] dark:border-[#D8D0B9]'
                          }`}
                        >
                          {done && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <div className="min-w-0">
                          <p className={`text-[15px] font-medium ${done ? 'line-through text-[#5C584D]' : ''}`}>
                            {task.title}
                          </p>
                          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                            {subjectMap.get(task.subjectId) || copy.common.general} ·{' '}
                            {formatTaskPriority(task.priority, copy)} {copy.dashboard.prioritySuffix} ·{' '}
                            {copy.dashboard.duePrefix} {formatLocalizedDate(task.dueDate, language, 'short')}
                          </p>
                        </div>
                      </button>
                      <span className="text-xs font-medium tabular-nums text-[#5C584D] dark:text-[#C8C0AA] shrink-0">
                        {formatMinutes(task.estimatedMinutes, language, copy.common.minuteUnitShort)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </EditorialCard>

          <EditorialCard className="editorial-interactive-card">
            <div className="flex items-center justify-between pb-4 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
              <h2 className="font-editorial text-2xl">{copy.dashboard.upcomingDeadlinesTitle}</h2>
              <Link to="/app/planner" className="text-xs font-medium hover:underline underline-offset-4">
                {copy.dashboard.fullCalendarLink}
              </Link>
            </div>
            {upcomingDeadlines.length === 0 ? (
              <p className="pt-4 text-[15px] text-[#5C584D] dark:text-[#C8C0AA]">{copy.dashboard.noUpcomingDeadlines}</p>
            ) : (
              <div className="divide-y divide-[#D8D0B9] dark:divide-[#3F3C34] mt-2">
                {upcomingDeadlines.map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-4 text-[15px]">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{item.title}</p>
                      <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                        {subjectMap.get(item.subjectId) || copy.common.general} · {formatTaskKind(item.kind, copy)}
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums shrink-0">
                      {formatLocalizedDate(item.dueDate, language, 'short')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </EditorialCard>
        </div>

        {/* Right 5 Cols: Weekly Insights, Habit Progress & Due Revision */}
        <div className="lg:col-span-5 space-y-6">
          <EditorialCard warm className="editorial-interactive-card">
            <h2 className="font-editorial text-2xl">{copy.dashboard.weeklyInsightsTitle}</h2>
            <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.dashboard.weeklyInsightsSubtitle}</p>
            <div className="mt-4 space-y-3">
              {recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="p-4 rounded-lg bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] space-y-2"
                >
                  <p className="text-[15px] font-semibold">{rec.title}</p>
                  <p className="text-[15px] leading-relaxed text-[#34322D] dark:text-[#C8C0AA]">{rec.explanation}</p>
                  {rec.proposedTaskId && rec.proposedDate ? (
                    <button
                      type="button"
                      onClick={() => void handleApproveProposal(rec.proposedTaskId, rec.proposedDate)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold underline underline-offset-4"
                    >
                      <span>
                        {copy.dashboard.approvePrefix} {rec.actionLabel}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : rec.actionTarget ? (
                    <Link
                      to={`/app/${rec.actionTarget}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold underline underline-offset-4"
                    >
                      <span>{rec.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  ) : null}
                </div>
              ))}
            </div>
          </EditorialCard>

          <EditorialCard className="editorial-interactive-card">
            <div className="flex items-center justify-between pb-3 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
              <h2 className="font-editorial text-xl">{copy.dashboard.habitProgressTitle}</h2>
              <Link to="/app/habits" className="text-xs font-medium hover:underline underline-offset-4">
                {copy.dashboard.habitStudioLink}
              </Link>
            </div>
            {habitSummaries.length === 0 ? (
              <p className="pt-4 text-[15px] text-[#5C584D] dark:text-[#C8C0AA]">{copy.dashboard.noHabitsHint}</p>
            ) : (
              <div className="mt-3 space-y-3">
                {habitSummaries.slice(0, 4).map((h) => (
                  <div key={h.habitId} className="space-y-1">
                    <div className="flex items-center justify-between text-[15px]">
                      <span className="font-medium truncate">{h.title}</span>
                      <span className="tabular-nums text-[#5C584D] dark:text-[#C8C0AA]">
                        {formatNumber(h.completedLast7Days, language)}/{formatNumber(h.targetDaysPerWeek, language)}{' '}
                        {copy.dashboard.daysProgressSuffix}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[#F2E8C8] dark:bg-[#2E2C26] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#24231F] dark:bg-[#E8D99C]"
                        style={{ width: `${h.weeklyAdherencePercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </EditorialCard>

          <EditorialCard className="editorial-interactive-card">
            <div className="flex items-center justify-between pb-3 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
              <h2 className="font-editorial text-xl">{copy.dashboard.upcomingRevisionTitle}</h2>
              <Link to="/app/revision" className="text-xs font-medium hover:underline underline-offset-4">
                {copy.dashboard.revisionLabLink}
              </Link>
            </div>
            {dueRevisions.length === 0 ? (
              <p className="pt-4 text-[15px] text-[#5C584D] dark:text-[#C8C0AA]">{copy.dashboard.noDueRevisionHint}</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {dueRevisions.slice(0, 3).map((rev) => (
                  <div key={rev.id} className="flex items-center justify-between gap-3 text-[15px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <BookOpenCheck className="w-4 h-4 shrink-0" />
                      <span className="font-medium truncate">{rev.topic}</span>
                    </div>
                    <span className="tabular-nums text-[#5C584D] dark:text-[#C8C0AA] shrink-0">
                      {copy.dashboard.duePrefix} {formatLocalizedDate(rev.nextReviewDate, language, 'short')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </EditorialCard>
        </div>
      </div>

      <DailyProgressPopupModal
        open={motivationModalOpen}
        result={motivationPopupResult}
        completedItems={dailyProgress.completedItems}
        totalItems={dailyProgress.totalItems}
        usedFocusFallback={usedFocusFallback}
        uidScope={uid ?? 'guest'}
        language={language}
        onDrawAnotherQuote={() => openDailyMotivationPopup(dailyProgress.percent)}
        onClose={() => setMotivationModalOpen(false)}
      />
    </div>
  );
};
