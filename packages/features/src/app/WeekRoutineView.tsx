import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Clock,
  Plus,
  Trash2,
  Save,
  Check,
  BookOpen,
  Bell,
  Volume2,
  Sparkles,
  School,
  Award,
  Pencil,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import {
  buildDailyMotivationPopup,
  calculateDailyProgressPercentage,
  formatNumber,
  formatPercent,
  formatTemplate,
  formatTimeString,
  getZonedDateAndDay,
  t,
  type DailyMotivationResult,
  type WeekDayKey,
  type WeekRoutine,
  type RoutineStudySession,
  type DaySchoolSchedule,
} from '../../../core/src';
import {
  detectDeviceTimezone,
  getNotificationCapabilities,
  getRoutineAlarmsOverrideQuietHours,
  isHHMMWithinQuietRange,
  playSingleReminderChime,
  registerNotificationDeviceForUser,
  requestPlatformNotificationPermission,
  subscribePlatformPermissionChanges,
  syncDeviceScheduledNotifications,
  triggerNotificationSweepNow,
  unlockAlarmAudio,
  type NotificationPlatformCapabilities,
} from '../../../notifications/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';
import { DailyProgressPopupModal } from './DailyProgressPopupModal';

const WEEK_DAYS: WeekDayKey[] = [
  'saturday',
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
];

const EMOJI_OPTIONS = ['🧬', '⚛️', '🧪', '📐', '📖', '✍️', '💻', '🧾', '💰', '📊', '🏛️', '🔬', '🌍', '🎨', '🎵'];

type DaysMap = Record<WeekDayKey, { school: DaySchoolSchedule; studySessions: RoutineStudySession[] }>;

function createDefaultDays(): DaysMap {
  return {
    saturday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    sunday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    monday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    tuesday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    wednesday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    thursday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    friday: { school: { enabled: false, startTime: '08:00', endTime: '12:00', institutionName: '' }, studySessions: [] },
  };
}

function addOneHour(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '17:00';
  const nextH = (h + 1) % 24;
  return `${String(nextH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const WeekRoutineView: React.FC = () => {
  const {
    uid,
    language,
    profile,
    weekRoutine,
    subjects,
    tasks,
    focusSessions,
    habits,
    habitLogs,
    revisionPlans,
    completedRoutineIdsByDate,
    notificationSettings,
    saveWeekRoutine,
    saveNotificationSettings,
    addSubject,
    toggleRoutineSessionDone,
  } = useStudyCakeStore();

  const copy = t(language);
  const rCopy = copy.routine;

  const deviceTz = useMemo(() => detectDeviceTimezone(), []);
  const zonedToday = getZonedDateAndDay(new Date(), notificationSettings?.timezone || deviceTz);
  const todayDayKey = zonedToday.dayKey;
  const todayDateKey = zonedToday.dateKey;
  const [activeDay, setActiveDay] = useState<WeekDayKey>(todayDayKey);
  const [daysState, setDaysState] = useState<DaysMap>(() => weekRoutine?.days ?? createDefaultDays());

  const [saving, setSaving] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [notifCaps, setNotifCaps] = useState<NotificationPlatformCapabilities | null>(null);

  // Serialized save queue + debounced text input tracking so edits never race or get lost on unmount
  const latestDaysRef = useRef<DaysMap>(daysState);
  latestDaysRef.current = daysState;
  const dirtyPendingRef = useRef(false);
  const schoolTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modal / Form state for adding or editing study session
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessionSubjectId, setSessionSubjectId] = useState('');
  const [sessionStart, setSessionStart] = useState('16:00');
  const [sessionEnd, setSessionEnd] = useState('17:30');
  const [sessionChapter, setSessionChapter] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionReminder, setSessionReminder] = useState<number>(10);
  const [sessionAlarm, setSessionAlarm] = useState(true);
  const [sessionFormError, setSessionFormError] = useState<string | null>(null);

  // Subject Library Modal state
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubIcon, setNewSubIcon] = useState('📖');
  const [subjectFormError, setSubjectFormError] = useState<string | null>(null);
  const [creatingSubject, setCreatingSubject] = useState(false);

  // Algorithmic Daily Progress Popup state
  const [motivationModalOpen, setMotivationModalOpen] = useState(false);
  const [motivationResult, setMotivationResult] = useState<DailyMotivationResult | null>(null);

  useEffect(() => {
    void getNotificationCapabilities().then(setNotifCaps);
    return subscribePlatformPermissionChanges(setNotifCaps);
  }, []);

  useEffect(() => {
    if (weekRoutine && weekRoutine.days && !dirtyPendingRef.current) {
      setDaysState(weekRoutine.days);
      latestDaysRef.current = weekRoutine.days;
    }
  }, [weekRoutine]);

  useEffect(() => {
    if (subjects.length > 0 && !sessionSubjectId && !editingSessionId) {
      setSessionSubjectId(subjects[0].id);
    }
  }, [subjects, sessionSubjectId, editingSessionId]);

  const showTimedFeedback = useCallback((tone: 'success' | 'error', message: string) => {
    setFeedback({ tone, message });
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setFeedback(null), 4000);
  }, []);

  const persistDays = useCallback(
    async (nextDays: DaysMap, toastMessage?: string) => {
      const activeUid = useStudyCakeStore.getState().uid;
      if (!activeUid) return;

      dirtyPendingRef.current = true;
      setSaving(true);
      setAutoSaveState('saving');

      const job = saveQueueRef.current.then(async () => {
        const latestState = useStudyCakeStore.getState();
        const existingRoutine = latestState.weekRoutine;
        const now = new Date().toISOString();
        const payload: WeekRoutine = {
          version: existingRoutine ? existingRoutine.version + 1 : 1,
          createdAt: existingRoutine?.createdAt || now,
          updatedAt: now,
          uid: activeUid,
          days: nextDays,
          completedByDate: existingRoutine?.completedByDate ?? latestState.completedRoutineIdsByDate,
          reflectionsByDate: existingRoutine?.reflectionsByDate ?? latestState.studyReflectionsByDate,
        };
        await saveWeekRoutine(payload);
      });

      saveQueueRef.current = job.catch(() => {
        // Keep queue alive after error
      });

      try {
        await job;
        dirtyPendingRef.current = false;
        setAutoSaveState('saved');
        if (toastMessage) {
          showTimedFeedback('success', toastMessage);
        }
      } catch (err) {
        dirtyPendingRef.current = false;
        setAutoSaveState('idle');
        showTimedFeedback('error', err instanceof Error ? err.message : copy.common.syncFailed);
      } finally {
        setSaving(false);
      }
    },
    [saveWeekRoutine, showTimedFeedback, copy.common.syncFailed]
  );

  // Flush debounced school text edits if user navigates away before 450ms timer completes
  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      if (schoolTimerRef.current) {
        clearTimeout(schoolTimerRef.current);
        schoolTimerRef.current = null;
        void persistDays(latestDaysRef.current);
      }
    };
  }, [persistDays]);

  const handleSaveRoutine = async () => {
    if (!uid) return;
    if (schoolTimerRef.current) {
      clearTimeout(schoolTimerRef.current);
      schoolTimerRef.current = null;
    }
    await persistDays(latestDaysRef.current, rCopy.savedToast);
  };

  const openAddSessionModal = () => {
    unlockAlarmAudio();
    setEditingSessionId(null);
    setSessionSubjectId(subjects[0]?.id ?? '');
    setSessionStart('16:00');
    setSessionEnd('17:30');
    setSessionChapter('');
    setSessionNotes('');
    setSessionReminder(10);
    setSessionAlarm(true);
    setSessionFormError(null);
    setShowSessionModal(true);
  };

  const openEditSessionModal = (session: RoutineStudySession) => {
    unlockAlarmAudio();
    setEditingSessionId(session.id);
    setSessionSubjectId(session.subjectId);
    setSessionStart(session.startTime);
    setSessionEnd(session.endTime);
    setSessionChapter(session.chapterName);
    setSessionNotes(session.notes);
    setSessionReminder(session.reminderMinutesBefore);
    setSessionAlarm(session.alarmEnabled);
    setSessionFormError(null);
    setShowSessionModal(true);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAlarmAudio();
    setSessionFormError(null);

    if (!sessionStart || !sessionEnd || sessionEnd <= sessionStart) {
      setSessionFormError(rCopy.invalidTimeOrder);
      return;
    }

    const existingList = daysState[activeDay].studySessions;
    const isEditing = Boolean(editingSessionId);
    const updatedSession: RoutineStudySession = {
      id: editingSessionId ?? `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      subjectId: sessionSubjectId,
      startTime: sessionStart,
      endTime: sessionEnd,
      chapterName: sessionChapter.trim() || copy.common.generalStudy,
      notes: sessionNotes.trim(),
      reminderMinutesBefore: sessionReminder,
      alarmEnabled: sessionAlarm,
    };

    const nextSessions = isEditing
      ? existingList.map((s) => (s.id === editingSessionId ? updatedSession : s))
      : [...existingList, updatedSession];
    nextSessions.sort((a, b) => a.startTime.localeCompare(b.startTime));

    const nextDays: DaysMap = {
      ...daysState,
      [activeDay]: {
        ...daysState[activeDay],
        studySessions: nextSessions,
      },
    };

    dirtyPendingRef.current = true;
    latestDaysRef.current = nextDays;
    setDaysState(nextDays);
    setShowSessionModal(false);
    setEditingSessionId(null);
    setSessionChapter('');
    setSessionNotes('');
    await persistDays(nextDays, rCopy.savedToast);
    const latest = useStudyCakeStore.getState();
    if (latest.uid) {
      await syncDeviceScheduledNotifications({
        uid: latest.uid,
        tasks: latest.tasks,
        revisionPlans: latest.revisionPlans,
        weekRoutine: latest.weekRoutine,
        subjects: latest.subjects,
        settings: latest.notificationSettings,
        language: latest.language,
        completedRoutineIdsByDate: latest.completedRoutineIdsByDate,
      });
      await triggerNotificationSweepNow();
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    const nextDays: DaysMap = {
      ...daysState,
      [activeDay]: {
        ...daysState[activeDay],
        studySessions: daysState[activeDay].studySessions.filter((s) => s.id !== sessionId),
      },
    };
    dirtyPendingRef.current = true;
    latestDaysRef.current = nextDays;
    setDaysState(nextDays);
    await persistDays(nextDays, rCopy.savedToast);
  };

  const handleUpdateSchool = (patch: Partial<DaySchoolSchedule>, immediate = false) => {
    const nextDays: DaysMap = {
      ...daysState,
      [activeDay]: {
        ...daysState[activeDay],
        school: {
          ...daysState[activeDay].school,
          ...patch,
        },
      },
    };
    dirtyPendingRef.current = true;
    latestDaysRef.current = nextDays;
    setDaysState(nextDays);

    if (schoolTimerRef.current) {
      clearTimeout(schoolTimerRef.current);
      schoolTimerRef.current = null;
    }

    if (immediate) {
      void persistDays(nextDays);
    } else {
      schoolTimerRef.current = setTimeout(() => {
        schoolTimerRef.current = null;
        void persistDays(latestDaysRef.current);
      }, 450);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubjectFormError(null);
    if (!newSubName.trim()) {
      setSubjectFormError(copy.validation.subjectNameRequired);
      return;
    }
    setCreatingSubject(true);
    try {
      const created = await addSubject({
        name: newSubName.trim(),
        code: newSubCode.trim() || newSubName.trim().slice(0, 3).toUpperCase(),
        colorToken: 'butter',
        weeklyTargetMinutes: 200,
        archived: false,
        icon: newSubIcon,
      });
      setSessionSubjectId(created.id);
      setNewSubName('');
      setNewSubCode('');
      setShowSubjectModal(false);
      showTimedFeedback('success', formatTemplate(copy.planner.subjectAddedMsg, { name: created.name }));
    } catch (err) {
      setSubjectFormError(err instanceof Error ? err.message : copy.planner.subjectSaveError);
    } finally {
      setCreatingSubject(false);
    }
  };

  const resolvePermissionError = (caps: NotificationPlatformCapabilities | null) => {
    if (caps?.blockReason === 'iframe_blocked') return copy.notifications.enableIframeMsg;
    if (caps?.blockReason === 'ios_install_required') return copy.notifications.enableIosInstallMsg;
    if (caps?.blockReason === 'insecure_context') return copy.notifications.enableInsecureMsg;
    return copy.notifications.enableDeniedMsg;
  };

  const handleEnableAlarmPermission = async () => {
    unlockAlarmAudio();
    try {
      const perm = await requestPlatformNotificationPermission();
      const latestCaps = await getNotificationCapabilities();
      setNotifCaps(latestCaps);
      if (uid) {
        await registerNotificationDeviceForUser({
          uid,
          language,
          timezone: notificationSettings?.timezone,
        });
      }
      if (perm === 'granted') {
        showTimedFeedback('success', copy.notifications.enableSuccessLocal);
      } else if (perm === 'denied' || latestCaps.blockReason) {
        showTimedFeedback('error', resolvePermissionError(latestCaps));
      }
    } catch (err) {
      showTimedFeedback('error', err instanceof Error ? err.message : copy.notifications.enableDismissedMsg);
    }
  };

  const handleSyncTimezoneToDevice = async () => {
    if (!uid || !notificationSettings) return;
    try {
      const now = new Date().toISOString();
      await saveNotificationSettings({
        ...notificationSettings,
        timezone: deviceTz,
        version: notificationSettings.version + 1,
        updatedAt: now,
      });
      showTimedFeedback('success', copy.notifications.savedMsg);
    } catch (err) {
      showTimedFeedback('error', err instanceof Error ? err.message : copy.common.syncFailed);
    }
  };

  const handleTestAlarmSound = () => {
    playSingleReminderChime();
    showTimedFeedback('success', copy.notifications.testSentInApp);
  };

  const activeDayData = daysState[activeDay];
  const activeDayName = rCopy.dayNames[activeDay] || activeDay;
  const isViewingToday = activeDay === todayDayKey;

  const todayCompletedIds = completedRoutineIdsByDate[todayDateKey] ?? [];
  const todaySessions = daysState[todayDayKey].studySessions;
  const completedTodaySessionsCount = todaySessions.filter((s) => todayCompletedIds.includes(s.id)).length;
  const todaysTasks = tasks.filter(
    (tItem) =>
      tItem.scheduledDate === todayDateKey ||
      (tItem.dueDate === todayDateKey && tItem.status !== 'completed')
  );
  const completedTodaysTasksCount = todaysTasks.filter((tItem) => tItem.status === 'completed').length;
  const focusMinutesToday = focusSessions
    .filter((f) => f.dateKey === todayDateKey && f.outcome === 'completed')
    .reduce((acc, cur) => acc + (cur.actualMinutes || cur.plannedMinutes || 0), 0);

  const dailyProgress = calculateDailyProgressPercentage({
    routineSessionsCount: todaySessions.length,
    completedRoutineSessionsCount: completedTodaySessionsCount,
    tasksCount: todaysTasks.length,
    completedTasksCount: completedTodaysTasksCount,
    focusMinutesToday,
    dailyCapacityMinutes: profile?.dailyAvailableMinutes ?? 180,
  });
  const usedFocusFallback =
    todaySessions.length === 0 && todaysTasks.length === 0 && focusMinutesToday > 0;

  const openDailyMotivationPopup = (
    percentOverride?: number,
    completedIdsOverride?: string[]
  ) => {
    const pct = percentOverride ?? dailyProgress.percent;
    setMotivationResult(
      buildDailyMotivationPopup({
        percent: pct,
        language,
        uidScope: uid ?? 'guest',
        studentName: profile?.fullName,
        algorithmic: {
          todayKey: todayDateKey,
          hourOfDay: new Date().getHours(),
          routineSessions: todaySessions,
          completedRoutineSessionIds: completedIdsOverride ?? todayCompletedIds,
          todaysTasks,
          allTasks: tasks,
          focusSessions,
          dailyCapacityMinutes: profile?.dailyAvailableMinutes ?? 180,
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

  const handleToggleTodaySession = async (sessionId: string) => {
    const wasDone = todayCompletedIds.includes(sessionId);
    try {
      await toggleRoutineSessionDone(todayDateKey, sessionId);
      if (!wasDone) {
        const nextIds = [...todayCompletedIds, sessionId];
        const nextDoneCount = completedTodaySessionsCount + 1;
        const nextProgress = calculateDailyProgressPercentage({
          routineSessionsCount: todaySessions.length,
          completedRoutineSessionsCount: nextDoneCount,
          tasksCount: todaysTasks.length,
          completedTasksCount: completedTodaysTasksCount,
          focusMinutesToday,
          dailyCapacityMinutes: profile?.dailyAvailableMinutes ?? 180,
        });
        const crossedCelebration =
          (dailyProgress.percent < 90 && nextProgress.percent >= 90) ||
          (dailyProgress.percent < 100 && nextProgress.percent === 100);
        const crossedMomentum = dailyProgress.percent < 30 && nextProgress.percent >= 30 && nextProgress.percent < 90;
        if (crossedCelebration || crossedMomentum) {
          openDailyMotivationPopup(nextProgress.percent, nextIds);
        }
      }
    } catch (err) {
      showTimedFeedback('error', err instanceof Error ? err.message : copy.common.syncFailed);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-fadeIn">
      {/* Header Banner */}
      <div className="bg-[#F2E8C8]/60 dark:bg-[#2A2823] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-2xl p-6 sm:p-8 flex flex-col xl:flex-row items-start xl:items-center justify-between gap-6 shadow-sm">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8D99C] dark:bg-[#3F3C34] text-xs font-semibold text-[#24231F] dark:text-[#FAF8F1]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{rCopy.eyebrow}</span>
            </div>
            {autoSaveState !== 'idle' && (
              <span className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">
                {autoSaveState === 'saving' ? rCopy.savingAuto : rCopy.savedAuto}
              </span>
            )}
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl text-[#24231F] dark:text-[#FAF8F1]">
            {rCopy.title}
          </h1>
          <p className="text-sm text-[#5C584D] dark:text-[#C8C0AA] max-w-2xl leading-relaxed">
            {rCopy.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => openDailyMotivationPopup()}
            className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#E8D99C] text-[#24231F] dark:bg-[#3F3C34] dark:text-[#FAF8F1] hover:opacity-90 transition-opacity flex items-center gap-2 border border-[#D8D0B9] dark:border-[#524E44] shadow-xs"
          >
            <Award className="w-4 h-4 text-[#A87B65] dark:text-[#E8D99C]" />
            <span>{copy.motivation.checkProgressBtn}</span>
            <span className="px-1.5 py-0.5 rounded-full bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] text-[10px] font-bold tabular-nums">
              {formatPercent(dailyProgress.percent, language)}
            </span>
          </button>
          <button
            type="button"
            onClick={handleTestAlarmSound}
            className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#E8D99C]/50 dark:hover:bg-[#35322B] transition-colors flex items-center gap-2"
          >
            <Volume2 className="w-4 h-4" />
            <span>{rCopy.testAlarmBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubjectFormError(null);
              setShowSubjectModal(true);
            }}
            className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#E8D99C]/50 dark:hover:bg-[#35322B] transition-colors flex items-center gap-2"
          >
            <BookOpen className="w-4 h-4" />
            <span>{rCopy.addSubjectBtn}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveRoutine()}
            className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 transition-opacity flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            {saving ? <Clock className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{rCopy.saveRoutine}</span>
          </button>
        </div>
      </div>

      {notifCaps && notifCaps.permissionState !== 'granted' && (
        <div className="p-4 rounded-xl bg-[#FAF8F1] dark:bg-[#24231F] border border-[#C9B368] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start sm:items-center gap-2.5 text-[#24231F] dark:text-[#FAF8F1]">
            <Bell className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0 text-[#A87B65]" />
            <span>
              {notifCaps.blockReason
                ? resolvePermissionError(notifCaps)
                : rCopy.enableAlarmPermsBanner}
            </span>
          </div>
          {notifCaps.blockReason === 'iframe_blocked' && typeof window !== 'undefined' ? (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] shrink-0 self-start sm:self-auto"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{copy.notifications.openNewTabBtn}</span>
            </a>
          ) : notifCaps.blockReason === null && notifCaps.permissionState !== 'unsupported' ? (
            <button
              type="button"
              onClick={() => void handleEnableAlarmPermission()}
              className="px-3.5 py-2 font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] shrink-0 self-start sm:self-auto"
            >
              {copy.notifications.enableBtn}
            </button>
          ) : null}
        </div>
      )}

      {uid && notificationSettings?.timezone && notificationSettings.timezone !== deviceTz && (
        <div className="p-4 rounded-xl bg-[#FAF8F1] dark:bg-[#24231F] border border-[#C9B368] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <span className="text-[#24231F] dark:text-[#FAF8F1]">
            {formatTemplate(copy.notifications.timezoneMismatchNotice, {
              saved: notificationSettings.timezone,
              device: deviceTz,
            })}
          </span>
          <button
            type="button"
            onClick={() => void handleSyncTimezoneToDevice()}
            className="px-3.5 py-2 font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] shrink-0 self-start sm:self-auto"
          >
            {copy.notifications.syncDeviceTimezoneBtn}
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium flex items-center gap-3 animate-fadeIn ${
            feedback.tone === 'error'
              ? 'bg-[#F8EAE6] dark:bg-[#3A221D] border-[#C98A7A] text-[#5C2318] dark:text-[#F6D6CE]'
              : 'bg-[#E8D99C]/40 border-[#24231F]/20 text-[#24231F] dark:text-[#FAF8F1]'
          }`}
        >
          {feedback.tone === 'error' ? (
            <AlertCircle className="w-5 h-5 shrink-0" />
          ) : (
            <Check className="w-5 h-5 shrink-0 text-[#24231F] dark:text-[#E8D99C]" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Day Selector Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none flex-1 min-w-0">
          {WEEK_DAYS.map((day) => {
            const isActive = day === activeDay;
            const isToday = day === todayDayKey;
            const label = rCopy.dayNames[day] || day;
            const sessionCount = daysState[day].studySessions.length;
            const hasSchool = daysState[day].school.enabled;

            return (
              <button
                key={day}
                type="button"
                onClick={() => setActiveDay(day)}
                className={`px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all shrink-0 flex items-center gap-2 border ${
                  isActive
                    ? 'bg-[#24231F] text-[#FAF8F1] border-[#24231F] dark:bg-[#E8D99C] dark:text-[#24231F] dark:border-[#E8D99C] shadow-sm'
                    : 'bg-[#F2E8C8]/30 dark:bg-[#24231F] text-[#34322D] dark:text-[#C8C0AA] border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#E8D99C]/40 dark:hover:bg-[#2E2C26]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 opacity-75" />
                <span>{label}</span>
                {isToday && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full uppercase tracking-wider ${
                      isActive
                        ? 'bg-[#E8D99C] text-[#24231F] dark:bg-[#24231F] dark:text-[#FAF8F1]'
                        : 'bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]'
                    }`}
                  >
                    {language === 'bn' ? 'আজ' : 'Today'}
                  </span>
                )}
                {(sessionCount > 0 || hasSchool) && !isToday && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-[#E8D99C] dark:bg-[#24231F]' : 'bg-[#24231F] dark:bg-[#E8D99C]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {activeDay !== todayDayKey && (
          <button
            type="button"
            onClick={() => setActiveDay(todayDayKey)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-[#E8D99C]/60 dark:bg-[#3F3C34] text-[#24231F] dark:text-[#FAF8F1] hover:bg-[#E8D99C] dark:hover:bg-[#4E4A40] transition-colors shrink-0 shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#A87B65]" />
            <span>{language === 'bn' ? 'আজকের দিনে যান' : 'Jump to Today'}</span>
          </button>
        )}
      </div>

      {/* Main Routine Editor for Active Day */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Study Sessions & School Schedule */}
        <div className="lg:col-span-2 space-y-6">
          {/* School / College Schedule Card */}
          <div className="bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-[#E8D99C]/40 dark:bg-[#3F3C34] text-[#24231F] dark:text-[#E8D99C]">
                  <School className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">
                    {rCopy.schoolScheduleTitle}
                  </h2>
                  <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                    {activeDayName} institution timetable
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeDayData.school.enabled}
                  onChange={(e) => handleUpdateSchool({ enabled: e.target.checked }, true)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-[#D8D0B9] peer-focus:outline-none rounded-full peer dark:bg-[#3F3C34] peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#24231F] dark:peer-checked:bg-[#E8D99C]"></div>
                <span className="ml-3 text-xs font-medium text-[#24231F] dark:text-[#FAF8F1]">
                  {rCopy.schoolEnabled}
                </span>
              </label>
            </div>

            {activeDayData.school.enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#D8D0B9]/50 dark:border-[#3F3C34] animate-fadeIn">
                <div>
                  <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                    {rCopy.startTime}
                  </label>
                  <input
                    type="time"
                    value={activeDayData.school.startTime}
                    onChange={(e) => handleUpdateSchool({ startTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                    {rCopy.endTime}
                  </label>
                  <input
                    type="time"
                    value={activeDayData.school.endTime}
                    onChange={(e) => handleUpdateSchool({ endTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                    {rCopy.institutionName}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Campus / College"
                    value={activeDayData.school.institutionName || ''}
                    onChange={(e) => handleUpdateSchool({ institutionName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] text-sm font-medium"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Home Study Sessions Card */}
          <div className="bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-2xl p-6 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-[#E8D99C]/40 dark:bg-[#3F3C34] text-[#24231F] dark:text-[#E8D99C]">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">
                    {rCopy.homeStudyTitle} ({activeDayName})
                  </h2>
                  <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                    Structured preparation & revision blocks
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={openAddSessionModal}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 transition-opacity flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>{rCopy.addSession}</span>
              </button>
            </div>

            {activeDayData.studySessions.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl p-6">
                <Clock className="w-8 h-8 mx-auto text-[#5C584D] dark:text-[#C8C0AA] opacity-40 mb-3" />
                <p className="text-sm font-medium text-[#5C584D] dark:text-[#C8C0AA]">
                  {rCopy.noSessionsToday}
                </p>
                <button
                  type="button"
                  onClick={openAddSessionModal}
                  className="mt-4 px-4 py-2 text-xs font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#E8D99C]/40"
                >
                  {rCopy.addSession}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {isViewingToday && (
                  <div className="p-3.5 rounded-xl bg-[#F2E8C8]/45 dark:bg-[#2F2C25] border border-[#D8D0B9]/80 dark:border-[#3F3C34] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#24231F] dark:text-[#FAF8F1]">
                      {formatTemplate(rCopy.completedTodaySummary, {
                        done: formatNumber(completedTodaySessionsCount, language),
                        total: formatNumber(todaySessions.length, language),
                        percent: formatPercent(dailyProgress.percent, language),
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => openDailyMotivationPopup()}
                      className="text-xs font-bold underline underline-offset-4 text-[#24231F] dark:text-[#E8D99C] self-start sm:self-auto"
                    >
                      {copy.motivation.checkProgressBtn}
                    </button>
                  </div>
                )}

                {activeDayData.studySessions.map((session) => {
                  const subject = subjects.find((s) => s.id === session.subjectId);
                  const subName = subject?.name || copy.common.generalStudy;
                  const subIcon = subject?.icon || '📖';
                  const isDoneToday = isViewingToday && todayCompletedIds.includes(session.id);

                  return (
                    <div
                      key={session.id}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-colors ${
                        isDoneToday
                          ? 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/20'
                          : 'border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1]/50 dark:bg-[#1B1A17]/50 hover:border-[#24231F]/30 dark:hover:border-[#E8D99C]/40'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        {isViewingToday && (
                          <button
                            type="button"
                            onClick={() => void handleToggleTodaySession(session.id)}
                            aria-label={`${rCopy.markSessionDone}: ${subName}`}
                            className={`mt-2 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
                              isDoneToday
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-[#5C584D] dark:border-[#C8C0AA] hover:border-[#24231F] dark:hover:border-[#E8D99C]'
                            }`}
                          >
                            {isDoneToday && <Check className="w-4 h-4" />}
                          </button>
                        )}
                        <div className="w-10 h-10 rounded-xl bg-[#E8D99C]/50 dark:bg-[#3F3C34] flex items-center justify-center text-xl shrink-0">
                          {subIcon}
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[#F2E8C8] dark:bg-[#333029] text-[#24231F] dark:text-[#E8D99C]">
                              {session.startTime} – {session.endTime}
                            </span>
                            <span
                              className={`text-sm font-bold ${
                                isDoneToday
                                  ? 'line-through text-[#5C584D] dark:text-[#9E9580]'
                                  : 'text-[#24231F] dark:text-[#FAF8F1]'
                              }`}
                            >
                              {subName}
                            </span>
                            {isDoneToday && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px] font-bold">
                                {rCopy.sessionDoneLabel}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-[#34322D] dark:text-[#C8C0AA]">
                            {session.chapterName}
                          </p>
                          {session.notes && (
                            <p className="text-xs text-[#5C584D] dark:text-[#9E9580] italic">
                              "{session.notes}"
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <div className="flex items-center gap-2 text-xs text-[#5C584D] dark:text-[#C8C0AA] mr-1">
                          {session.reminderMinutesBefore > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Bell className="w-3.5 h-3.5" />
                              <span>{session.reminderMinutesBefore}m</span>
                            </span>
                          )}
                          {session.alarmEnabled && (
                            <Volume2 className="w-3.5 h-3.5 text-[#24231F] dark:text-[#E8D99C]" />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditSessionModal(session)}
                          aria-label={rCopy.editSessionAria}
                          className="p-2 rounded-lg text-[#5C584D] hover:text-[#24231F] dark:hover:text-[#FAF8F1] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSession(session.id)}
                          aria-label={rCopy.deleteSessionAria}
                          className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Col: Quick Overview & Tips */}
        <div className="space-y-6">
          <div className="bg-[#F2E8C8]/40 dark:bg-[#2A2823] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-2xl p-6 space-y-4">
            <h3 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">
              Weekly Rhythm Tip
            </h3>
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA] leading-relaxed">
              Balancing your school timetable with deliberate home study blocks prevents end-of-term burnout. Keep your hardest analytical subjects during peak alertness hours.
            </p>
            <div className="pt-3 border-t border-[#D8D0B9]/50 dark:border-[#3F3C34] space-y-2">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-[#5C584D] dark:text-[#C8C0AA]">Total Days Configured</span>
                <span className="font-bold text-[#24231F] dark:text-[#FAF8F1]">7 Days</span>
              </div>
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-[#5C584D] dark:text-[#C8C0AA]">Subjects in Library</span>
                <span className="font-bold text-[#24231F] dark:text-[#FAF8F1]">{subjects.length} Subjects</span>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-2xl p-6 space-y-4">
            <h3 className="font-editorial text-lg text-[#24231F] dark:text-[#FAF8F1]">
              Subject Quick Library
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {subjects.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between p-2.5 rounded-xl border border-[#D8D0B9]/60 dark:border-[#3F3C34] text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-base">{sub.icon || '📖'}</span>
                    <span className="font-semibold text-[#24231F] dark:text-[#FAF8F1]">{sub.name}</span>
                  </div>
                  <span className="text-[10px] text-[#5C584D] dark:text-[#C8C0AA] px-2 py-0.5 rounded bg-[#FAF8F1] dark:bg-[#1B1A17]">
                    {sub.code}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Study Session Modal */}
      {showSessionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
          <div className="bg-[#FAF8F1] dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-xl space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1]">
                {editingSessionId ? rCopy.editSession : rCopy.addSession} ({activeDayName})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowSessionModal(false);
                  setEditingSessionId(null);
                  setSessionFormError(null);
                }}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]"
              >
                {copy.common.close}
              </button>
            </div>

            <form onSubmit={handleSaveSession} className="space-y-4">
              {sessionFormError && (
                <div className="p-3 rounded-lg bg-[#F8EAE6] dark:bg-[#3A221D] border border-[#C98A7A] text-xs font-medium text-[#5C2318] dark:text-[#F6D6CE]">
                  {sessionFormError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                  {rCopy.subjectLabel}
                </label>
                <select
                  value={sessionSubjectId}
                  onChange={(e) => setSessionSubjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] text-sm font-medium"
                >
                  <option value="">{rCopy.generalStudyOption}</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.icon || '📖'} {sub.name} ({sub.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                    {rCopy.startTime}
                  </label>
                  <input
                    type="time"
                    required
                    value={sessionStart}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSessionStart(val);
                      if (!editingSessionId && val && sessionEnd <= val) {
                        setSessionEnd(addOneHour(val));
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                    {rCopy.endTime}
                  </label>
                  <input
                    type="time"
                    required
                    value={sessionEnd}
                    onChange={(e) => setSessionEnd(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] text-sm font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                  {rCopy.chapterLabel}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Chapter 4: Quadratic Equations"
                  value={sessionChapter}
                  onChange={(e) => setSessionChapter(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                  {rCopy.notesLabel}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Solve exercises 4.1 & 4.2"
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] text-sm font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                    {rCopy.reminderLabel}
                  </label>
                  <select
                    value={sessionReminder}
                    onChange={(e) => setSessionReminder(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] text-sm font-medium"
                  >
                    {[0, 5, 10, 15, 30].map((m) => (
                      <option key={m} value={m}>
                        {rCopy.remindMinutes[m] || `${m}m`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center pt-6">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sessionAlarm}
                      onChange={(e) => setSessionAlarm(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-[#D8D0B9] rounded-full peer dark:bg-[#3F3C34] peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#24231F] dark:peer-checked:bg-[#E8D99C]"></div>
                    <span className="ml-3 text-xs font-semibold text-[#24231F] dark:text-[#FAF8F1]">
                      {rCopy.alarmLabel}
                    </span>
                  </label>
                </div>
              </div>

              {sessionAlarm &&
                notificationSettings?.quietHoursEnabled &&
                !getRoutineAlarmsOverrideQuietHours() &&
                isHHMMWithinQuietRange(
                  sessionStart,
                  notificationSettings.quietStart,
                  notificationSettings.quietEnd,
                  true
                ) && (
                  <div className="p-3 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#C9B368] text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                    {formatTemplate(copy.notifications.quietHoursSessionNotice, {
                      start: formatTimeString(notificationSettings.quietStart, language),
                      end: formatTimeString(notificationSettings.quietEnd, language),
                    })}
                  </div>
                )}

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#D8D0B9]/50 dark:border-[#3F3C34]">
                <button
                  type="button"
                  onClick={() => {
                    setShowSessionModal(false);
                    setEditingSessionId(null);
                    setSessionFormError(null);
                  }}
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34]"
                >
                  {copy.common.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                >
                  {editingSessionId ? rCopy.saveSessionBtn : rCopy.addSession}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subject Library Modal */}
      {showSubjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
          <div className="bg-[#FAF8F1] dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-2xl max-w-md w-full p-6 sm:p-8 shadow-xl space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1]">
                {rCopy.addSubjectBtn}
              </h3>
              <button
                type="button"
                onClick={() => setShowSubjectModal(false)}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]"
              >
                {copy.common.close}
              </button>
            </div>

            <form onSubmit={handleCreateSubject} className="space-y-4">
              {subjectFormError && (
                <div className="p-3 rounded-lg bg-[#F8EAE6] dark:bg-[#3A221D] border border-[#C98A7A] text-xs font-medium text-[#5C2318] dark:text-[#F6D6CE]">
                  {subjectFormError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                  {rCopy.subjectLabel}
                </label>
                <input
                  type="text"
                  required
                  placeholder={rCopy.subjectNamePlaceholder}
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                  {rCopy.subjectCodeLabel}
                </label>
                <input
                  type="text"
                  placeholder={rCopy.subjectCodePlaceholder}
                  value={newSubCode}
                  onChange={(e) => setNewSubCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5C584D] dark:text-[#C8C0AA] mb-1.5">
                  {rCopy.selectIcon}
                </label>
                <div className="flex flex-wrap gap-2">
                  {EMOJI_OPTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setNewSubIcon(emoji)}
                      className={`w-10 h-10 rounded-xl text-lg flex items-center justify-center border transition-all ${
                        newSubIcon === emoji
                          ? 'border-[#24231F] dark:border-[#E8D99C] bg-[#E8D99C]/40 dark:bg-[#3F3C34] scale-105'
                          : 'border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#D8D0B9]/50 dark:border-[#3F3C34]">
                <button
                  type="button"
                  onClick={() => setShowSubjectModal(false)}
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34]"
                >
                  {copy.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={creatingSubject}
                  className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] disabled:opacity-50"
                >
                  {rCopy.saveSubjectBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DailyProgressPopupModal
        open={motivationModalOpen}
        result={motivationResult}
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
