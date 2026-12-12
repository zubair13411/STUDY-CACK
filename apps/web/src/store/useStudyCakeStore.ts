import { create } from 'zustand';
import type {
  AppLanguage,
  AppTheme,
  DayRoutineEntry,
  Exam,
  FocusSession,
  Habit,
  HabitLog,
  NotificationSettings,
  RevisionPlan,
  StudyTask,
  Subject,
  SyncConflict,
  SyncStatus,
  UserPreferences,
  UserProfile,
  WeekDayKey,
  WeekRoutine,
  WellbeingCheckin,
} from '@/packages/core/src';
import {
  flushSyncQueue,
  loadLocalSnapshot,
  localDb,
  resolveSyncConflict,
  retryFailedSyncOperations,
  setActiveSyncOwner,
  studyCakeRepo,
  subscribeSyncStatus,
  syncFromCloudWithStatus,
  type WorkspaceSnapshot,
} from '@/packages/data/src';

export type CloudCheckStatus = 'idle' | 'checked' | 'offline_unverified' | 'error';

export function buildDefaultWeekRoutineDays(): Record<WeekDayKey, DayRoutineEntry> {
  return {
    saturday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    sunday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    monday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    tuesday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    wednesday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    thursday: { school: { enabled: true, startTime: '08:00', endTime: '14:00', institutionName: '' }, studySessions: [] },
    friday: { school: { enabled: false, startTime: '08:00', endTime: '12:00', institutionName: 'Rest / Jummah' }, studySessions: [] },
  };
}

interface StudyCakeState {
  authReady: boolean;
  uid: string | null;
  email: string | null;
  emailVerified: boolean;
  dataLoading: boolean;
  dataError: string | null;
  cloudCheckStatus: CloudCheckStatus;

  syncStatus: SyncStatus;
  pendingSyncCount: number;
  conflicts: SyncConflict[];
  syncError: string | null;

  profile: UserProfile | null;
  preferences: UserPreferences | null;
  notificationSettings: NotificationSettings | null;
  weekRoutine: WeekRoutine | null;
  subjects: Subject[];
  tasks: StudyTask[];
  focusSessions: FocusSession[];
  wellbeingCheckins: WellbeingCheckin[];
  habits: Habit[];
  habitLogs: HabitLog[];
  exams: Exam[];
  revisionPlans: RevisionPlan[];
  completedRoutineIdsByDate: Record<string, string[]>;
  studyReflectionsByDate: Record<string, string>;

  language: AppLanguage;
  theme: AppTheme;

  setAuthSession: (session: {
    authReady: boolean;
    uid: string | null;
    email: string | null;
    emailVerified: boolean;
  }) => void;
  setLanguage: (lang: AppLanguage) => void;
  setTheme: (theme: AppTheme) => void;
  refreshWorkspace: (uid: string) => Promise<void>;
  hydrateFromLocalSnapshot: (uid: string) => Promise<void>;
  triggerSync: () => Promise<void>;
  retrySync: () => Promise<void>;
  resolveConflict: (conflictId: string, resolution: 'keep_local' | 'accept_remote' | 'merge') => Promise<void>;
  clearWorkspace: () => void;

  // Domain mutations
  saveProfile: (profile: UserProfile) => Promise<void>;
  savePreferences: (prefs: UserPreferences) => Promise<void>;
  saveNotificationSettings: (settings: NotificationSettings) => Promise<void>;
  saveWeekRoutine: (routine: WeekRoutine) => Promise<void>;
  addSubject: (input: Omit<Subject, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>) => Promise<Subject>;
  updateSubject: (existing: Subject, patch: Partial<Subject>) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  addTask: (input: Omit<StudyTask, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>) => Promise<StudyTask>;
  updateTask: (existing: StudyTask, patch: Partial<StudyTask>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  logFocusSession: (input: Omit<FocusSession, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>) => Promise<FocusSession>;
  saveWellbeingCheckin: (existing: WellbeingCheckin | null, input: Omit<WellbeingCheckin, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  deleteWellbeingCheckin: (id: string) => Promise<void>;
  addHabit: (input: Omit<Habit, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  toggleHabitCompletion: (habitId: string, dateKey: string) => Promise<void>;
  addExam: (input: Omit<Exam, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  deleteExam: (id: string) => Promise<void>;
  addRevisionPlan: (input: Omit<RevisionPlan, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateRevisionPlan: (existing: RevisionPlan, patch: Partial<RevisionPlan>) => Promise<void>;
  deleteRevisionPlan: (id: string) => Promise<void>;
  toggleRoutineSessionDone: (dateKey: string, sessionId: string) => Promise<void>;
  saveStudyReflection: (dateKey: string, text: string) => Promise<void>;
}

const ROUTINE_DONE_KEY_PREFIX = 'study_cake_routine_completed_';
const REFLECTIONS_KEY_PREFIX = 'study_cake_reflections_';

function loadCompletedRoutineMap(uid: string | null): Record<string, string[]> {
  if (!uid || typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${ROUTINE_DONE_KEY_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

function saveCompletedRoutineMap(uid: string | null, map: Record<string, string[]>): void {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${ROUTINE_DONE_KEY_PREFIX}${uid}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function loadReflectionsMap(uid: string | null): Record<string, string> {
  if (!uid || typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${REFLECTIONS_KEY_PREFIX}${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    }
    const legacy = localStorage.getItem('study_cake_reflections');
    if (legacy) {
      const parsed = JSON.parse(legacy);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    }
    return {};
  } catch {
    return {};
  }
}

function saveReflectionsMap(uid: string | null, map: Record<string, string>): void {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${REFLECTIONS_KEY_PREFIX}${uid}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function mergeRoutineProgressMaps(
  uid: string | null,
  weekRoutine: WeekRoutine | null
): {
  completedRoutineIdsByDate: Record<string, string[]>;
  studyReflectionsByDate: Record<string, string>;
} {
  const localCompleted = loadCompletedRoutineMap(uid);
  const remoteCompleted = weekRoutine?.completedByDate ?? {};
  const completedRoutineIdsByDate: Record<string, string[]> =
    Object.keys(remoteCompleted).length > 0 ? { ...localCompleted, ...remoteCompleted } : localCompleted;

  const localReflections = loadReflectionsMap(uid);
  const remoteReflections = weekRoutine?.reflectionsByDate ?? {};
  const studyReflectionsByDate: Record<string, string> =
    Object.keys(remoteReflections).length > 0 ? { ...localReflections, ...remoteReflections } : localReflections;

  if (uid) {
    saveCompletedRoutineMap(uid, completedRoutineIdsByDate);
    saveReflectionsMap(uid, studyReflectionsByDate);
  }
  return { completedRoutineIdsByDate, studyReflectionsByDate };
}

function applyThemeToDocument(theme: AppTheme) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

function applyLanguageToDocument(lang: AppLanguage) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.classList.toggle('lang-bn', lang === 'bn');
}

const inFlightRefresh = new Map<string, Promise<void>>();

export const useStudyCakeStore = create<StudyCakeState>((set, get) => {
  // Wire sync listener once
  subscribeSyncStatus((syncStatus, pendingSyncCount, conflicts, syncError) => {
    set({ syncStatus, pendingSyncCount, conflicts, syncError });
  });

  const storedTheme = (typeof localStorage !== 'undefined' ? localStorage.getItem('sc_theme') : null) as AppTheme | null;
  const storedLang = (typeof localStorage !== 'undefined' ? localStorage.getItem('sc_lang') : null) as AppLanguage | null;
  const initialTheme: AppTheme = storedTheme === 'dark' ? 'dark' : 'light';
  const initialLang: AppLanguage = storedLang === 'bn' ? 'bn' : 'en';
  applyThemeToDocument(initialTheme);
  applyLanguageToDocument(initialLang);

  const applyWorkspaceSnapshot = (uid: string, snap: WorkspaceSnapshot, cloudCheckStatus: CloudCheckStatus) => {
    const lang = snap.preferences?.language ?? get().language;
    const theme = snap.preferences?.theme ?? get().theme;
    applyLanguageToDocument(lang);
    applyThemeToDocument(theme);
    const { completedRoutineIdsByDate, studyReflectionsByDate } = mergeRoutineProgressMaps(uid, snap.weekRoutine);
    set({
      ...snap,
      language: lang,
      theme,
      completedRoutineIdsByDate,
      studyReflectionsByDate,
      cloudCheckStatus,
      dataLoading: false,
    });
  };

  return {
    authReady: false,
    uid: null,
    email: null,
    emailVerified: false,
    dataLoading: false,
    dataError: null,
    cloudCheckStatus: 'idle',

    syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced',
    pendingSyncCount: 0,
    conflicts: [],
    syncError: null,

    profile: null,
    preferences: null,
    notificationSettings: null,
    weekRoutine: null,
    subjects: [],
    tasks: [],
    focusSessions: [],
    wellbeingCheckins: [],
    habits: [],
    habitLogs: [],
    exams: [],
    revisionPlans: [],
    completedRoutineIdsByDate: {},
    studyReflectionsByDate: {},

    language: initialLang,
    theme: initialTheme,

    setAuthSession: (session) => {
      const prevUid = get().uid;
      const isSwitchingUser = Boolean(session.uid && prevUid !== session.uid);
      setActiveSyncOwner(session.uid);
      set({
        ...session,
        dataLoading: session.uid ? (isSwitchingUser ? true : get().dataLoading) : false,
        cloudCheckStatus: session.uid && prevUid === session.uid ? get().cloudCheckStatus : 'idle',
        completedRoutineIdsByDate: loadCompletedRoutineMap(session.uid),
        studyReflectionsByDate: loadReflectionsMap(session.uid),
      });
    },

    setLanguage: (lang) => {
      if (typeof localStorage !== 'undefined') localStorage.setItem('sc_lang', lang);
      applyLanguageToDocument(lang);
      set({ language: lang });
      const { uid, preferences, profile } = get();
      if (uid && (preferences || profile)) {
        const now = new Date().toISOString();
        const prevVersion = preferences?.version ?? 0;
        const updated: UserPreferences = preferences
          ? {
              ...preferences,
              language: lang,
              version: prevVersion + 1,
              updatedAt: now,
            }
          : {
              uid,
              language: lang,
              theme: get().theme,
              reducedMotion: false,
              wellbeingTrackingEnabled: true,
              defaultFocusMinutes: 25,
              defaultBreakMinutes: 5,
              version: 1,
              createdAt: now,
              updatedAt: now,
            };
        set({ preferences: updated });
        void studyCakeRepo.savePreferences(updated, prevVersion).catch(() => undefined);
      }
    },

    setTheme: (theme) => {
      if (typeof localStorage !== 'undefined') localStorage.setItem('sc_theme', theme);
      applyThemeToDocument(theme);
      set({ theme });
      const { uid, preferences, profile } = get();
      if (uid && (preferences || profile)) {
        const now = new Date().toISOString();
        const prevVersion = preferences?.version ?? 0;
        const updated: UserPreferences = preferences
          ? {
              ...preferences,
              theme,
              version: prevVersion + 1,
              updatedAt: now,
            }
          : {
              uid,
              language: get().language,
              theme,
              reducedMotion: false,
              wellbeingTrackingEnabled: true,
              defaultFocusMinutes: 25,
              defaultBreakMinutes: 5,
              version: 1,
              createdAt: now,
              updatedAt: now,
            };
        set({ preferences: updated });
        void studyCakeRepo.savePreferences(updated, prevVersion).catch(() => undefined);
      }
    },

    refreshWorkspace: async (uid) => {
      const existing = inFlightRefresh.get(uid);
      if (existing) {
        return existing;
      }

      const task = (async () => {
        try {
          // Load local cache immediately for instant zero-latency open
          const localSnap = await loadLocalSnapshot(uid);
          if (get().uid !== uid) return;
          const localProgress = mergeRoutineProgressMaps(uid, localSnap.weekRoutine);
          set({
            ...localSnap,
            completedRoutineIdsByDate: localProgress.completedRoutineIdsByDate,
            studyReflectionsByDate: localProgress.studyReflectionsByDate,
            language: localSnap.preferences?.language ?? get().language,
            theme: localSnap.preferences?.theme ?? get().theme,
            dataLoading: false,
            dataError: null,
          });

          // Sync from cloud in background without blocking UI
          setTimeout(async () => {
            try {
              const cloudResult = await syncFromCloudWithStatus(uid);
              if (get().uid !== uid) return;
              applyWorkspaceSnapshot(
                uid,
                cloudResult.snapshot,
                cloudResult.cloudChecked ? 'checked' : 'offline_unverified'
              );
            } catch {
              // Background sync failure handled silently
            }
          }, 10);
        } catch (err) {
          if (get().uid !== uid) return;
          set({
            dataLoading: false,
            dataError: err instanceof Error ? err.message : 'Unable to load workspace data',
          });
        } finally {
          inFlightRefresh.delete(uid);
        }
      })();

      inFlightRefresh.set(uid, task);
      return task;
    },

    hydrateFromLocalSnapshot: async (uid) => {
      if (get().uid !== uid) return;
      const snap = await loadLocalSnapshot(uid);
      if (get().uid !== uid) return;
      applyWorkspaceSnapshot(uid, snap, get().cloudCheckStatus === 'idle' ? 'checked' : get().cloudCheckStatus);
    },

    triggerSync: async () => {
      const uid = get().uid;
      if (!uid) return;
      await retryFailedSyncOperations(uid);
      await get().refreshWorkspace(uid);
    },

    retrySync: async () => {
      const uid = get().uid;
      if (!uid) return;
      await retryFailedSyncOperations(uid);
      await get().refreshWorkspace(uid);
    },

    resolveConflict: async (conflictId, resolution) => {
      await resolveSyncConflict(conflictId, resolution);
      const uid = get().uid;
      if (uid) {
        const snap = await loadLocalSnapshot(uid);
        const progress = mergeRoutineProgressMaps(uid, snap.weekRoutine);
        set({
          ...snap,
          completedRoutineIdsByDate: progress.completedRoutineIdsByDate,
          studyReflectionsByDate: progress.studyReflectionsByDate,
        });
      }
    },

    clearWorkspace: () => {
      setActiveSyncOwner(null);
      set({
        uid: null,
        email: null,
        emailVerified: false,
        dataLoading: false,
        cloudCheckStatus: 'idle',
        profile: null,
        preferences: null,
        notificationSettings: null,
        weekRoutine: null,
        subjects: [],
        tasks: [],
        focusSessions: [],
        wellbeingCheckins: [],
        habits: [],
        habitLogs: [],
        exams: [],
        revisionPlans: [],
        completedRoutineIdsByDate: {},
        studyReflectionsByDate: {},
        dataError: null,
      });
    },

    saveProfile: async (profile) => {
      const existing = get().profile ?? (await localDb.users.get(profile.uid)) ?? null;
      const prev = existing?.version ?? 0;
      const now = new Date().toISOString();
      const record: UserProfile = {
        ...profile,
        createdAt: existing?.createdAt || profile.createdAt || now,
        updatedAt: now,
        version: prev + 1,
      };
      const saved = await studyCakeRepo.saveUserProfile(record, prev);
      set({ profile: saved, cloudCheckStatus: 'checked' });
    },

    savePreferences: async (prefs) => {
      const existing = get().preferences ?? (await localDb.preferences.get(prefs.uid)) ?? null;
      const prev = existing?.version ?? 0;
      const now = new Date().toISOString();
      const record: UserPreferences = {
        ...prefs,
        createdAt: existing?.createdAt || prefs.createdAt || now,
        updatedAt: now,
        version: prev + 1,
      };
      const saved = await studyCakeRepo.savePreferences(record, prev);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('sc_lang', saved.language);
        localStorage.setItem('sc_theme', saved.theme);
      }
      applyLanguageToDocument(saved.language);
      applyThemeToDocument(saved.theme);
      set({ preferences: saved, language: saved.language, theme: saved.theme });
    },

    saveNotificationSettings: async (settings) => {
      const existing =
        get().notificationSettings ?? (await localDb.notificationSettings.get(settings.uid)) ?? null;
      const prev = existing?.version ?? 0;
      const now = new Date().toISOString();
      const record: NotificationSettings = {
        ...settings,
        createdAt: existing?.createdAt || settings.createdAt || now,
        updatedAt: now,
        version: prev + 1,
      };
      const saved = await studyCakeRepo.saveNotificationSettings(record, prev);
      set({ notificationSettings: saved });
    },

    saveWeekRoutine: async (routine) => {
      const existing = get().weekRoutine ?? (await localDb.weekRoutines.get(routine.uid)) ?? null;
      const prev = existing?.version ?? 0;
      const now = new Date().toISOString();
      const completedByDate = routine.completedByDate ?? existing?.completedByDate ?? get().completedRoutineIdsByDate;
      const reflectionsByDate = routine.reflectionsByDate ?? existing?.reflectionsByDate ?? get().studyReflectionsByDate;
      const record: WeekRoutine = {
        ...routine,
        completedByDate,
        reflectionsByDate,
        createdAt: existing?.createdAt || routine.createdAt || now,
        updatedAt: now,
        version: prev + 1,
      };
      const saved = await studyCakeRepo.saveWeekRoutine(record, prev);
      saveCompletedRoutineMap(saved.uid, completedByDate);
      saveReflectionsMap(saved.uid, reflectionsByDate);
      set({
        weekRoutine: saved,
        completedRoutineIdsByDate: completedByDate,
        studyReflectionsByDate: reflectionsByDate,
      });
    },

    addSubject: async (input) => {
      const uid = get().uid;
      if (!uid) throw new Error('Not signed in');
      const created = await studyCakeRepo.createSubject(uid, input);
      set((s) => ({ subjects: [...s.subjects, created] }));
      return created;
    },

    updateSubject: async (existing, patch) => {
      const latest = get().subjects.find((s) => s.id === existing.id) ?? existing;
      const updated = await studyCakeRepo.updateSubject(latest, patch);
      set((s) => ({ subjects: s.subjects.map((x) => (x.id === updated.id ? updated : x)) }));
    },

    deleteSubject: async (id) => {
      await studyCakeRepo.deleteSubject(id);
      set((s) => ({
        subjects: s.subjects.filter((x) => x.id !== id),
        tasks: s.tasks.map((t) => (t.subjectId === id ? { ...t, subjectId: '' } : t)),
        exams: s.exams.map((e) => (e.subjectId === id ? { ...e, subjectId: '' } : e)),
        revisionPlans: s.revisionPlans.map((r) => (r.subjectId === id ? { ...r, subjectId: '' } : r)),
      }));
    },

    addTask: async (input) => {
      const uid = get().uid;
      if (!uid) throw new Error('Not signed in');
      const created = await studyCakeRepo.createTask(uid, input);
      set((s) => ({ tasks: [...s.tasks, created] }));
      return created;
    },

    updateTask: async (existing, patch) => {
      const latest = get().tasks.find((t) => t.id === existing.id) ?? existing;
      const updated = await studyCakeRepo.updateTask(latest, patch);
      set((s) => ({ tasks: s.tasks.map((x) => (x.id === updated.id ? updated : x)) }));
    },

    deleteTask: async (id) => {
      await studyCakeRepo.deleteTask(id);
      set((s) => ({ tasks: s.tasks.filter((x) => x.id !== id) }));
    },

    logFocusSession: async (input) => {
      const uid = get().uid;
      if (!uid) throw new Error('Not signed in');
      const created = await studyCakeRepo.createFocusSession(uid, input);
      set((s) => ({ focusSessions: [created, ...s.focusSessions] }));
      return created;
    },

    saveWellbeingCheckin: async (existing, input) => {
      const uid = get().uid;
      if (!uid) throw new Error('Not signed in');
      const latest = existing ? get().wellbeingCheckins.find((w) => w.id === existing.id) ?? existing : null;
      const saved = await studyCakeRepo.upsertWellbeingCheckin(uid, latest, input);
      set((s) => ({
        wellbeingCheckins: latest
          ? s.wellbeingCheckins.map((x) => (x.id === saved.id ? saved : x))
          : [saved, ...s.wellbeingCheckins],
      }));
    },

    deleteWellbeingCheckin: async (id) => {
      await studyCakeRepo.deleteWellbeingCheckin(id);
      set((s) => ({ wellbeingCheckins: s.wellbeingCheckins.filter((x) => x.id !== id) }));
    },

    addHabit: async (input) => {
      const uid = get().uid;
      if (!uid) throw new Error('Not signed in');
      const created = await studyCakeRepo.createHabit(uid, input);
      set((s) => ({ habits: [...s.habits, created] }));
    },

    deleteHabit: async (id) => {
      await studyCakeRepo.deleteHabit(id);
      set((s) => ({
        habits: s.habits.filter((x) => x.id !== id),
        habitLogs: s.habitLogs.filter((l) => l.habitId !== id),
      }));
    },

    toggleHabitCompletion: async (habitId, dateKey) => {
      const uid = get().uid;
      if (!uid) throw new Error('Not signed in');
      const existing = get().habitLogs.find((l) => l.habitId === habitId && l.dateKey === dateKey) ?? null;
      const saved = await studyCakeRepo.toggleHabitLog(uid, habitId, dateKey, existing);
      set((s) => ({
        habitLogs: existing
          ? s.habitLogs.map((l) => (l.id === saved.id ? saved : l))
          : [...s.habitLogs, saved],
      }));
    },

    addExam: async (input) => {
      const uid = get().uid;
      if (!uid) throw new Error('Not signed in');
      const created = await studyCakeRepo.createExam(uid, input);
      set((s) => ({ exams: [...s.exams, created] }));
    },

    deleteExam: async (id) => {
      await studyCakeRepo.deleteExam(id);
      set((s) => ({ exams: s.exams.filter((x) => x.id !== id) }));
    },

    addRevisionPlan: async (input) => {
      const uid = get().uid;
      if (!uid) throw new Error('Not signed in');
      const created = await studyCakeRepo.createRevisionPlan(uid, input);
      set((s) => ({ revisionPlans: [...s.revisionPlans, created] }));
    },

    updateRevisionPlan: async (existing, patch) => {
      const latest = get().revisionPlans.find((r) => r.id === existing.id) ?? existing;
      const updated = await studyCakeRepo.updateRevisionPlan(latest, patch);
      set((s) => ({ revisionPlans: s.revisionPlans.map((x) => (x.id === updated.id ? updated : x)) }));
    },

    deleteRevisionPlan: async (id) => {
      await studyCakeRepo.deleteRevisionPlan(id);
      set((s) => ({ revisionPlans: s.revisionPlans.filter((x) => x.id !== id) }));
    },

    toggleRoutineSessionDone: async (dateKey, sessionId) => {
      const uid = get().uid;
      const currentMap = get().completedRoutineIdsByDate;
      const currentList = currentMap[dateKey] ?? [];
      const exists = currentList.includes(sessionId);
      const nextList = exists ? currentList.filter((id) => id !== sessionId) : [...currentList, sessionId];
      const nextMap = { ...currentMap, [dateKey]: nextList };
      saveCompletedRoutineMap(uid, nextMap);
      set({ completedRoutineIdsByDate: nextMap });

      if (uid) {
        const existingRoutine = get().weekRoutine ?? (await localDb.weekRoutines.get(uid)) ?? null;
        const now = new Date().toISOString();
        const routineToSave: WeekRoutine = existingRoutine
          ? {
              ...existingRoutine,
              completedByDate: nextMap,
              reflectionsByDate: existingRoutine.reflectionsByDate ?? get().studyReflectionsByDate,
            }
          : {
              uid,
              days: buildDefaultWeekRoutineDays(),
              completedByDate: nextMap,
              reflectionsByDate: get().studyReflectionsByDate,
              version: 1,
              createdAt: now,
              updatedAt: now,
            };
        await get().saveWeekRoutine(routineToSave);
      }
    },

    saveStudyReflection: async (dateKey, text) => {
      const uid = get().uid;
      const trimmed = text.trim();
      const nextMap = { ...get().studyReflectionsByDate };
      if (trimmed) {
        nextMap[dateKey] = trimmed;
      } else {
        delete nextMap[dateKey];
      }
      saveReflectionsMap(uid, nextMap);
      set({ studyReflectionsByDate: nextMap });

      if (uid) {
        const existingRoutine = get().weekRoutine ?? (await localDb.weekRoutines.get(uid)) ?? null;
        const now = new Date().toISOString();
        const routineToSave: WeekRoutine = existingRoutine
          ? {
              ...existingRoutine,
              completedByDate: existingRoutine.completedByDate ?? get().completedRoutineIdsByDate,
              reflectionsByDate: nextMap,
            }
          : {
              uid,
              days: buildDefaultWeekRoutineDays(),
              completedByDate: get().completedRoutineIdsByDate,
              reflectionsByDate: nextMap,
              version: 1,
              createdAt: now,
              updatedAt: now,
            };
        await get().saveWeekRoutine(routineToSave);
      }
    },
  };
});

