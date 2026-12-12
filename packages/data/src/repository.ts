import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  Timestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CollectionName,
  Exam,
  FocusSession,
  Habit,
  HabitLog,
  NotificationSettings,
  RevisionPlan,
  StudyTask,
  Subject,
  UserPreferences,
  UserProfile,
  WeekRoutine,
  WellbeingCheckin,
} from '../../core/src';
import { auth, db, handleFirestoreError, isOfflineOrUnavailableError, OperationType } from './firebaseClient';
import { clearLocalUserRecords, localDb, type StudyCakeLocalDb } from './localDb';
import {
  enqueueSyncOperation,
  flushSyncQueue,
  generateEntityId,
  getActiveSyncOwner,
  markSyncCloudReachability,
} from './syncEngine';

class CloudOfflineError extends Error {
  constructor() {
    super('Cloud Firestore is currently offline');
    this.name = 'CloudOfflineError';
  }
}

export interface WorkspaceSnapshot {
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
}

function normalizeRemoteRecord<T>(data: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    out[k] = v instanceof Timestamp ? v.toDate().toISOString() : v;
  }
  return out as T;
}

async function fetchOwnedCollection<T>(col: CollectionName, field: 'ownerId' | 'uid', uid: string): Promise<T[]> {
  if (!db) return [];
  try {
    const q = query(collection(db, col), where(field, '==', uid), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => normalizeRemoteRecord<T>(d.data() as Record<string, unknown>));
  } catch (err) {
    if (isOfflineOrUnavailableError(err)) {
      throw new CloudOfflineError();
    }
    handleFirestoreError(err, OperationType.LIST, col);
  }
}

async function fetchOwnedDoc<T>(col: CollectionName, docId: string): Promise<T | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, col, docId));
    if (!snap.exists()) return null;
    return normalizeRemoteRecord<T>(snap.data() as Record<string, unknown>);
  } catch (err) {
    if (isOfflineOrUnavailableError(err)) {
      throw new CloudOfflineError();
    }
    handleFirestoreError(err, OperationType.GET, `${col}/${docId}`);
  }
}

export async function loadLocalSnapshot(
  uid: string,
  dbInstance: StudyCakeLocalDb = localDb
): Promise<WorkspaceSnapshot> {
  const [
    profile,
    preferences,
    notificationSettings,
    weekRoutine,
    subjects,
    tasks,
    focusSessions,
    wellbeingCheckins,
    habits,
    habitLogs,
    exams,
    revisionPlans,
  ] = await Promise.all([
    dbInstance.users.get(uid).then((r) => r ?? null),
    dbInstance.preferences.get(uid).then((r) => r ?? null),
    dbInstance.notificationSettings.get(uid).then((r) => r ?? null),
    dbInstance.weekRoutines.get(uid).then((r) => r ?? null),
    dbInstance.subjects.where('ownerId').equals(uid).toArray(),
    dbInstance.tasks.where('ownerId').equals(uid).toArray(),
    dbInstance.focusSessions.where('ownerId').equals(uid).toArray(),
    dbInstance.wellbeingCheckins.where('ownerId').equals(uid).toArray(),
    dbInstance.habits.where('ownerId').equals(uid).toArray(),
    dbInstance.habitLogs.where('ownerId').equals(uid).toArray(),
    dbInstance.exams.where('ownerId').equals(uid).toArray(),
    dbInstance.revisionPlans.where('ownerId').equals(uid).toArray(),
  ]);

  return {
    profile,
    preferences,
    notificationSettings,
    weekRoutine,
    subjects,
    tasks,
    focusSessions,
    wellbeingCheckins,
    habits,
    habitLogs,
    exams,
    revisionPlans,
  };
}

export interface CloudSyncResult {
  snapshot: WorkspaceSnapshot;
  cloudChecked: boolean;
  error?: string;
}

export async function syncFromCloudWithStatus(uid: string): Promise<CloudSyncResult> {
  const user = auth?.currentUser;
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  if (!db || !user || !user.emailVerified || user.uid !== uid || !isOnline) {
    return { snapshot: await loadLocalSnapshot(uid), cloudChecked: false };
  }

  await flushSyncQueue({ ownerUid: uid });

  const activeOwnerBeforeFetch = getActiveSyncOwner();
  if (activeOwnerBeforeFetch !== null && activeOwnerBeforeFetch !== uid) {
    return { snapshot: await loadLocalSnapshot(uid), cloudChecked: false };
  }

  let remoteData: [
    UserProfile | null,
    UserPreferences | null,
    NotificationSettings | null,
    WeekRoutine | null,
    Subject[],
    StudyTask[],
    FocusSession[],
    WellbeingCheckin[],
    Habit[],
    HabitLog[],
    Exam[],
    RevisionPlan[],
  ];

  try {
    remoteData = await Promise.all([
      fetchOwnedDoc<UserProfile>('users', uid),
      fetchOwnedDoc<UserPreferences>('preferences', uid),
      fetchOwnedDoc<NotificationSettings>('notificationSettings', uid),
      fetchOwnedDoc<WeekRoutine>('weekRoutines', uid),
      fetchOwnedCollection<Subject>('subjects', 'ownerId', uid),
      fetchOwnedCollection<StudyTask>('tasks', 'ownerId', uid),
      fetchOwnedCollection<FocusSession>('focusSessions', 'ownerId', uid),
      fetchOwnedCollection<WellbeingCheckin>('wellbeingCheckins', 'ownerId', uid),
      fetchOwnedCollection<Habit>('habits', 'ownerId', uid),
      fetchOwnedCollection<HabitLog>('habitLogs', 'ownerId', uid),
      fetchOwnedCollection<Exam>('exams', 'ownerId', uid),
      fetchOwnedCollection<RevisionPlan>('revisionPlans', 'ownerId', uid),
    ]);
  } catch (err) {
    if (err instanceof CloudOfflineError || isOfflineOrUnavailableError(err)) {
      markSyncCloudReachability(false);
      return {
        snapshot: await loadLocalSnapshot(uid),
        cloudChecked: false,
        error: err instanceof Error ? err.message : 'Cloud unreachable',
      };
    }
    throw err;
  }

  const activeOwnerAfterFetch = getActiveSyncOwner();
  if ((activeOwnerAfterFetch !== null && activeOwnerAfterFetch !== uid) || auth?.currentUser?.uid !== uid) {
    return { snapshot: await loadLocalSnapshot(uid), cloudChecked: false };
  }

  markSyncCloudReachability(true);

  const [
    profile,
    preferences,
    notificationSettings,
    weekRoutine,
    subjects,
    tasks,
    focusSessions,
    wellbeingCheckins,
    habits,
    habitLogs,
    exams,
    revisionPlans,
  ] = remoteData;

  const [ownerPending, ownerConflicts] = await Promise.all([
    localDb.syncQueue.where('ownerId').equals(uid).toArray(),
    localDb.syncConflicts.where('ownerId').equals(uid).toArray(),
  ]);
  const protectedIds = new Set<string>([
    ...ownerPending.map((q) => `${q.collection}:${q.docId}`),
    ...ownerConflicts.map((c) => `${c.collection}:${c.docId}`),
  ]);

  if (profile && !protectedIds.has(`users:${uid}`)) await localDb.users.put(profile);
  if (preferences && !protectedIds.has(`preferences:${uid}`)) await localDb.preferences.put(preferences);
  if (notificationSettings && !protectedIds.has(`notificationSettings:${uid}`)) {
    await localDb.notificationSettings.put(notificationSettings);
  }
  if (weekRoutine && !protectedIds.has(`weekRoutines:${uid}`)) {
    await localDb.weekRoutines.put(weekRoutine);
  }

  const bulkMerge = async <T extends { id: string; ownerId: string }>(col: CollectionName, items: T[]) => {
    const table = localDb.table<T, string>(col);
    for (const item of items) {
      if (item.ownerId !== uid) continue;
      if (!protectedIds.has(`${col}:${item.id}`)) {
        await table.put(item);
      }
    }
  };

  await Promise.all([
    bulkMerge('subjects', subjects),
    bulkMerge('tasks', tasks),
    bulkMerge('focusSessions', focusSessions),
    bulkMerge('wellbeingCheckins', wellbeingCheckins),
    bulkMerge('habits', habits),
    bulkMerge('habitLogs', habitLogs),
    bulkMerge('exams', exams),
    bulkMerge('revisionPlans', revisionPlans),
  ]);

  return { snapshot: await loadLocalSnapshot(uid), cloudChecked: true };
}

export async function syncFromCloud(uid: string): Promise<WorkspaceSnapshot> {
  const result = await syncFromCloudWithStatus(uid);
  return result.snapshot;
}

async function getProtectedEntitySet(uid: string): Promise<Set<string>> {
  const [ownerPending, ownerConflicts] = await Promise.all([
    localDb.syncQueue.where('ownerId').equals(uid).toArray(),
    localDb.syncConflicts.where('ownerId').equals(uid).toArray(),
  ]);
  return new Set<string>([
    ...ownerPending.map((q) => `${q.collection}:${q.docId}`),
    ...ownerConflicts.map((c) => `${c.collection}:${c.docId}`),
  ]);
}

export function subscribeToCloudWorkspace(
  uid: string,
  onRemoteUpdate: () => void,
  onError?: (err: unknown) => void
): () => void {
  const user = auth?.currentUser;
  if (!db || !uid || !user || user.uid !== uid || !user.emailVerified) {
    return () => {};
  }

  let disposed = false;
  let notifyTimer: ReturnType<typeof setTimeout> | null = null;
  const unsubscribes: Unsubscribe[] = [];

  const scheduleNotify = () => {
    if (disposed) return;
    if (notifyTimer !== null) clearTimeout(notifyTimer);
    notifyTimer = setTimeout(() => {
      notifyTimer = null;
      if (!disposed) onRemoteUpdate();
    }, 120);
  };

  const handleSnapshotError = (path: string, operation: OperationType) => (err: unknown) => {
    if (disposed) return;
    if (isOfflineOrUnavailableError(err)) {
      markSyncCloudReachability(false);
      return;
    }
    try {
      handleFirestoreError(err, operation, path);
    } catch (wrapped) {
      onError?.(wrapped);
    }
  };

  const watchSingleton = <T extends { uid: string }>(col: 'users' | 'preferences' | 'notificationSettings' | 'weekRoutines') => {
    const unsub = onSnapshot(
      doc(db!, col, uid),
      (snap) => {
        if (disposed || snap.metadata.hasPendingWrites || !snap.exists()) return;
        void (async () => {
          const protectedIds = await getProtectedEntitySet(uid);
          if (disposed || protectedIds.has(`${col}:${uid}`)) return;
          const record = normalizeRemoteRecord<T>(snap.data() as Record<string, unknown>);
          await localDb.table<T, string>(col).put(record);
          markSyncCloudReachability(true);
          scheduleNotify();
        })();
      },
      handleSnapshotError(`${col}/${uid}`, OperationType.GET)
    );
    unsubscribes.push(unsub);
  };

  const watchOwnedCollection = <T extends { id: string; ownerId: string }>(col: CollectionName) => {
    const q = query(collection(db!, col), where('ownerId', '==', uid), limit(250));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (disposed || snap.metadata.hasPendingWrites) return;
        void (async () => {
          const protectedIds = await getProtectedEntitySet(uid);
          if (disposed) return;
          const table = localDb.table<T, string>(col);
          for (const d of snap.docs) {
            const record = normalizeRemoteRecord<T>(d.data() as Record<string, unknown>);
            if (record.ownerId !== uid) continue;
            if (!protectedIds.has(`${col}:${record.id}`)) {
              await table.put(record);
            }
          }
          markSyncCloudReachability(true);
          scheduleNotify();
        })();
      },
      handleSnapshotError(col, OperationType.LIST)
    );
    unsubscribes.push(unsub);
  };

  watchSingleton<UserProfile>('users');
  watchSingleton<UserPreferences>('preferences');
  watchSingleton<NotificationSettings>('notificationSettings');
  watchSingleton<WeekRoutine>('weekRoutines');
  watchOwnedCollection<Subject>('subjects');
  watchOwnedCollection<StudyTask>('tasks');
  watchOwnedCollection<FocusSession>('focusSessions');
  watchOwnedCollection<WellbeingCheckin>('wellbeingCheckins');
  watchOwnedCollection<Habit>('habits');
  watchOwnedCollection<HabitLog>('habitLogs');
  watchOwnedCollection<Exam>('exams');
  watchOwnedCollection<RevisionPlan>('revisionPlans');

  return () => {
    disposed = true;
    if (notifyTimer !== null) {
      clearTimeout(notifyTimer);
      notifyTimer = null;
    }
    for (const unsub of unsubscribes) {
      unsub();
    }
  };
}

async function saveRecord<T extends Record<string, unknown>>(
  col: CollectionName,
  docId: string,
  record: T,
  previousVersion: number,
  ownerId: string,
  dbInstance: StudyCakeLocalDb = localDb
): Promise<T> {
  await dbInstance.table(col).put(record);
  await enqueueSyncOperation({
    ownerId,
    collection: col,
    docId,
    action: 'upsert',
    payload: record,
    expectedVersion: previousVersion,
  });
  return record;
}

async function removeRecord(
  col: CollectionName,
  docId: string,
  explicitOwnerId?: string,
  dbInstance: StudyCakeLocalDb = localDb
): Promise<void> {
  const existing = (await dbInstance.table(col).get(docId)) as Record<string, unknown> | undefined;
  const resolvedOwner =
    explicitOwnerId ??
    (typeof existing?.ownerId === 'string'
      ? existing.ownerId
      : typeof existing?.uid === 'string'
        ? existing.uid
        : getActiveSyncOwner() ?? auth?.currentUser?.uid);

  if (!resolvedOwner) {
    throw new Error(`Cannot remove ${col}/${docId} without resolved ownerId`);
  }

  const expectedVersion = typeof existing?.version === 'number' ? existing.version : 1;
  await dbInstance.table(col).delete(docId);
  await enqueueSyncOperation({
    ownerId: resolvedOwner,
    collection: col,
    docId,
    action: 'delete',
    payload: null,
    expectedVersion,
  });
}

export const studyCakeRepo = {
  saveUserProfile(profile: UserProfile, prevVersion = 0) {
    return saveRecord(
      'users',
      profile.uid,
      profile as unknown as Record<string, unknown>,
      prevVersion,
      profile.uid
    ) as unknown as Promise<UserProfile>;
  },
  savePreferences(prefs: UserPreferences, prevVersion = 0) {
    return saveRecord(
      'preferences',
      prefs.uid,
      prefs as unknown as Record<string, unknown>,
      prevVersion,
      prefs.uid
    ) as unknown as Promise<UserPreferences>;
  },
  saveNotificationSettings(settings: NotificationSettings, prevVersion = 0) {
    return saveRecord(
      'notificationSettings',
      settings.uid,
      settings as unknown as Record<string, unknown>,
      prevVersion,
      settings.uid
    ) as unknown as Promise<NotificationSettings>;
  },
  saveWeekRoutine(routine: WeekRoutine, prevVersion = 0) {
    return saveRecord(
      'weekRoutines',
      routine.uid,
      routine as unknown as Record<string, unknown>,
      prevVersion,
      routine.uid
    ) as unknown as Promise<WeekRoutine>;
  },
  async createSubject(ownerId: string, input: Omit<Subject, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>): Promise<Subject> {
    const now = new Date().toISOString();
    const record: Subject = {
      ...input,
      id: generateEntityId('sub'),
      ownerId,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('subjects', record.id, record as unknown as Record<string, unknown>, 0, ownerId);
    return record;
  },
  async updateSubject(existing: Subject, patch: Partial<Subject>): Promise<Subject> {
    const updated: Subject = {
      ...existing,
      ...patch,
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('subjects', updated.id, updated as unknown as Record<string, unknown>, existing.version, existing.ownerId);
    return updated;
  },
  async deleteSubject(id: string, ownerId?: string) {
    const existing = await localDb.subjects.get(id);
    const resolvedOwner = ownerId ?? existing?.ownerId ?? getActiveSyncOwner() ?? auth?.currentUser?.uid;
    if (resolvedOwner) {
      const now = new Date().toISOString();
      const [tasks, exams, plans] = await Promise.all([
        localDb.tasks.where('ownerId').equals(resolvedOwner).filter((t) => t.subjectId === id).toArray(),
        localDb.exams.where('ownerId').equals(resolvedOwner).filter((e) => e.subjectId === id).toArray(),
        localDb.revisionPlans.where('ownerId').equals(resolvedOwner).filter((r) => r.subjectId === id).toArray(),
      ]);
      for (const t of tasks) {
        const updated: StudyTask = { ...t, subjectId: '', version: t.version + 1, updatedAt: now };
        await saveRecord('tasks', t.id, updated as unknown as Record<string, unknown>, t.version, resolvedOwner);
      }
      for (const e of exams) {
        const updated: Exam = { ...e, subjectId: '', version: e.version + 1, updatedAt: now };
        await saveRecord('exams', e.id, updated as unknown as Record<string, unknown>, e.version, resolvedOwner);
      }
      for (const r of plans) {
        const updated: RevisionPlan = { ...r, subjectId: '', version: r.version + 1, updatedAt: now };
        await saveRecord('revisionPlans', r.id, updated as unknown as Record<string, unknown>, r.version, resolvedOwner);
      }
    }
    await removeRecord('subjects', id, resolvedOwner ?? undefined);
  },
  async createTask(ownerId: string, input: Omit<StudyTask, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>): Promise<StudyTask> {
    const now = new Date().toISOString();
    const record: StudyTask = {
      ...input,
      id: generateEntityId('tsk'),
      ownerId,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('tasks', record.id, record as unknown as Record<string, unknown>, 0, ownerId);
    return record;
  },
  async updateTask(existing: StudyTask, patch: Partial<StudyTask>): Promise<StudyTask> {
    const updated: StudyTask = {
      ...existing,
      ...patch,
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('tasks', updated.id, updated as unknown as Record<string, unknown>, existing.version, existing.ownerId);
    return updated;
  },
  deleteTask(id: string, ownerId?: string) {
    return removeRecord('tasks', id, ownerId);
  },
  async createFocusSession(ownerId: string, input: Omit<FocusSession, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>): Promise<FocusSession> {
    const now = new Date().toISOString();
    const record: FocusSession = {
      ...input,
      id: generateEntityId('foc'),
      ownerId,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('focusSessions', record.id, record as unknown as Record<string, unknown>, 0, ownerId);
    return record;
  },
  async upsertWellbeingCheckin(
    ownerId: string,
    existing: WellbeingCheckin | null,
    input: Omit<WellbeingCheckin, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>
  ): Promise<WellbeingCheckin> {
    const now = new Date().toISOString();
    if (existing) {
      const updated: WellbeingCheckin = {
        ...existing,
        ...input,
        version: existing.version + 1,
        updatedAt: now,
      };
      await saveRecord('wellbeingCheckins', updated.id, updated as unknown as Record<string, unknown>, existing.version, ownerId);
      return updated;
    }
    const created: WellbeingCheckin = {
      ...input,
      id: generateEntityId('wb'),
      ownerId,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('wellbeingCheckins', created.id, created as unknown as Record<string, unknown>, 0, ownerId);
    return created;
  },
  deleteWellbeingCheckin(id: string, ownerId?: string) {
    return removeRecord('wellbeingCheckins', id, ownerId);
  },
  async createHabit(ownerId: string, input: Omit<Habit, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>): Promise<Habit> {
    const now = new Date().toISOString();
    const record: Habit = {
      ...input,
      id: generateEntityId('hab'),
      ownerId,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('habits', record.id, record as unknown as Record<string, unknown>, 0, ownerId);
    return record;
  },
  async deleteHabit(id: string, ownerId?: string) {
    const existing = await localDb.habits.get(id);
    const resolvedOwner = ownerId ?? existing?.ownerId ?? getActiveSyncOwner() ?? auth?.currentUser?.uid;
    if (resolvedOwner) {
      const childLogs = await localDb.habitLogs
        .where('habitId')
        .equals(id)
        .filter((l) => l.ownerId === resolvedOwner)
        .toArray();
      for (const log of childLogs) {
        await removeRecord('habitLogs', log.id, resolvedOwner);
      }
    }
    await removeRecord('habits', id, resolvedOwner ?? undefined);
  },
  async toggleHabitLog(ownerId: string, habitId: string, dateKey: string, existing: HabitLog | null): Promise<HabitLog> {
    const now = new Date().toISOString();
    if (existing) {
      const updated: HabitLog = {
        ...existing,
        completed: !existing.completed,
        version: existing.version + 1,
        updatedAt: now,
      };
      await saveRecord('habitLogs', updated.id, updated as unknown as Record<string, unknown>, existing.version, ownerId);
      return updated;
    }
    const created: HabitLog = {
      id: `${habitId}_${dateKey}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
      ownerId,
      habitId,
      dateKey,
      completed: true,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('habitLogs', created.id, created as unknown as Record<string, unknown>, 0, ownerId);
    return created;
  },
  async createExam(ownerId: string, input: Omit<Exam, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>): Promise<Exam> {
    const now = new Date().toISOString();
    const record: Exam = {
      ...input,
      id: generateEntityId('exm'),
      ownerId,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('exams', record.id, record as unknown as Record<string, unknown>, 0, ownerId);
    return record;
  },
  deleteExam(id: string, ownerId?: string) {
    return removeRecord('exams', id, ownerId);
  },
  async createRevisionPlan(ownerId: string, input: Omit<RevisionPlan, 'id' | 'ownerId' | 'version' | 'createdAt' | 'updatedAt'>): Promise<RevisionPlan> {
    const now = new Date().toISOString();
    const record: RevisionPlan = {
      ...input,
      id: generateEntityId('rev'),
      ownerId,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('revisionPlans', record.id, record as unknown as Record<string, unknown>, 0, ownerId);
    return record;
  },
  async updateRevisionPlan(existing: RevisionPlan, patch: Partial<RevisionPlan>): Promise<RevisionPlan> {
    const updated: RevisionPlan = {
      ...existing,
      ...patch,
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('revisionPlans', updated.id, updated as unknown as Record<string, unknown>, existing.version, existing.ownerId);
    return updated;
  },
  deleteRevisionPlan(id: string, ownerId?: string) {
    return removeRecord('revisionPlans', id, ownerId);
  },
  async exportUserData(uid: string): Promise<string> {
    const snapshot = await loadLocalSnapshot(uid);
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        product: 'STUDY CAKE',
        ...snapshot,
      },
      null,
      2
    );
  },
  async deleteAllUserData(uid: string): Promise<void> {
    const snapshot = await loadLocalSnapshot(uid);
    const user = auth?.currentUser;

    if (db && user && user.uid === uid && user.emailVerified && (typeof navigator === 'undefined' || navigator.onLine)) {
      const queueDelete = async (col: CollectionName, id: string) => {
        await deleteDoc(doc(db!, col, id)).catch((err) => {
          if (isOfflineOrUnavailableError(err)) {
            markSyncCloudReachability(false);
            return;
          }
          handleFirestoreError(err, OperationType.DELETE, `${col}/${id}`);
        });
      };

      const userDevices = await localDb.notificationDevices.where('ownerId').equals(uid).toArray();

      // Child-first remote deletions
      await Promise.all([
        ...snapshot.habitLogs.map((l) => queueDelete('habitLogs', l.id)),
        ...snapshot.tasks.map((t) => queueDelete('tasks', t.id)),
        ...snapshot.focusSessions.map((f) => queueDelete('focusSessions', f.id)),
        ...snapshot.wellbeingCheckins.map((w) => queueDelete('wellbeingCheckins', w.id)),
        ...snapshot.exams.map((e) => queueDelete('exams', e.id)),
        ...snapshot.revisionPlans.map((r) => queueDelete('revisionPlans', r.id)),
        ...userDevices.map((d) => queueDelete('notificationDevices', d.deviceId)),
      ]);
      await Promise.all([
        ...snapshot.habits.map((h) => queueDelete('habits', h.id)),
        ...snapshot.subjects.map((s) => queueDelete('subjects', s.id)),
      ]);
      await Promise.all([
        queueDelete('preferences', uid),
        queueDelete('notificationSettings', uid),
        queueDelete('weekRoutines', uid),
        queueDelete('users', uid),
      ]);
    }

    await clearLocalUserRecords(uid);

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(`sc_pending_name_${uid}`);
        window.localStorage.removeItem(`study_cake_reflections_${uid}`);
        window.localStorage.removeItem(`study_cake_routine_completed_${uid}`);
        window.localStorage.removeItem(`study_cake_saved_quotes_${uid}`);
        for (const tier of ['celebration', 'momentum', 'compassion']) {
          window.localStorage.removeItem(`study_cake_quote_deck_${uid}_${tier}`);
          window.localStorage.removeItem(`study_cake_last_quote_${uid}_${tier}`);
        }
        for (const bracket of ['peak', 'excellence', 'strong_finish', 'steady_build', 'slow_start', 'fresh_slate']) {
          window.localStorage.removeItem(`study_cake_emoji_idx_${uid}_${bracket}`);
        }
      } catch {
        // Safe fallback
      }
    }
  },
};
