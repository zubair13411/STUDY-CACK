import Dexie, { type Table, type Transaction } from 'dexie';
import type {
  CollectionName,
  Exam,
  FocusSession,
  Habit,
  HabitLog,
  NotificationCategory,
  NotificationSettings,
  QuarantinedSyncOperation,
  RevisionPlan,
  StudyTask,
  Subject,
  SyncConflict,
  SyncLedgerEntry,
  SyncQueueItem,
  UserPreferences,
  UserProfile,
  WeekRoutine,
  WellbeingCheckin,
} from '../../core/src';

export interface LocalNotificationDeviceRecord {
  deviceId: string;
  ownerId: string;
  platform: 'web' | 'android';
  token: string;
  active: boolean;
  permissionState: 'granted' | 'denied' | 'default' | 'prompt';
  timezone: string;
  locale: 'en' | 'bn';
  appVersion: string;
  updatedAt: string;
  createdAt: string;
  version: number;
}

export interface LocalNotificationHistoryEntry {
  id: string;
  ownerId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  route: string;
  deliveredAtIso: string;
  channel: 'web_notification' | 'fcm_web' | 'android_local' | 'android_fcm' | 'in_app_fallback';
  read: boolean;
}

const SINGLE_USER_DOC_COLLECTIONS = new Set<string>(['users', 'preferences', 'notificationSettings', 'weekRoutines']);
const KNOWN_ENTITY_TABLES = new Set<string>([
  'users',
  'subjects',
  'tasks',
  'focusSessions',
  'wellbeingCheckins',
  'habits',
  'habitLogs',
  'exams',
  'revisionPlans',
  'preferences',
  'notificationSettings',
  'weekRoutines',
]);

async function resolveOwnerForLegacyRow(
  tx: Transaction,
  collection: string,
  docId: string,
  candidates: Array<Record<string, unknown> | null | undefined>
): Promise<string | null> {
  for (const cand of candidates) {
    if (!cand) continue;
    if (typeof cand.ownerId === 'string' && cand.ownerId.trim().length > 0) {
      return cand.ownerId.trim();
    }
    if (typeof cand.uid === 'string' && cand.uid.trim().length > 0) {
      return cand.uid.trim();
    }
  }

  if (SINGLE_USER_DOC_COLLECTIONS.has(collection) && typeof docId === 'string' && docId.trim().length > 0) {
    return docId.trim();
  }

  if (KNOWN_ENTITY_TABLES.has(collection) && typeof docId === 'string' && docId.trim().length > 0) {
    try {
      const existingRecord = (await tx.table(collection).get(docId)) as Record<string, unknown> | undefined;
      if (existingRecord) {
        if (typeof existingRecord.ownerId === 'string' && existingRecord.ownerId.trim().length > 0) {
          return existingRecord.ownerId.trim();
        }
        if (typeof existingRecord.uid === 'string' && existingRecord.uid.trim().length > 0) {
          return existingRecord.uid.trim();
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

export class StudyCakeLocalDb extends Dexie {
  users!: Table<UserProfile, string>;
  subjects!: Table<Subject, string>;
  tasks!: Table<StudyTask, string>;
  focusSessions!: Table<FocusSession, string>;
  wellbeingCheckins!: Table<WellbeingCheckin, string>;
  habits!: Table<Habit, string>;
  habitLogs!: Table<HabitLog, string>;
  exams!: Table<Exam, string>;
  revisionPlans!: Table<RevisionPlan, string>;
  preferences!: Table<UserPreferences, string>;
  notificationSettings!: Table<NotificationSettings, string>;
  weekRoutines!: Table<WeekRoutine, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  syncConflicts!: Table<SyncConflict, string>;
  syncLedger!: Table<SyncLedgerEntry, string>;
  quarantinedSyncOps!: Table<QuarantinedSyncOperation, string>;
  notificationDevices!: Table<LocalNotificationDeviceRecord, string>;
  notificationHistory!: Table<LocalNotificationHistoryEntry, string>;

  constructor(databaseName = 'StudyCakeDB_v1') {
    super(databaseName);

    this.version(1).stores({
      users: 'uid',
      subjects: 'id, ownerId',
      tasks: 'id, ownerId, dueDate, scheduledDate, status',
      focusSessions: 'id, ownerId, dateKey, subjectId',
      wellbeingCheckins: 'id, ownerId, dateKey',
      habits: 'id, ownerId',
      habitLogs: 'id, ownerId, habitId, dateKey',
      exams: 'id, ownerId, examDate',
      revisionPlans: 'id, ownerId, nextReviewDate, subjectId',
      preferences: 'uid',
      notificationSettings: 'uid',
      syncQueue: 'operationId, collection, docId, createdAtIso',
      syncConflicts: 'id, collection, docId',
    });

    this.version(2)
      .stores({
        users: 'uid',
        subjects: 'id, ownerId',
        tasks: 'id, ownerId, dueDate, scheduledDate, status',
        focusSessions: 'id, ownerId, dateKey, subjectId',
        wellbeingCheckins: 'id, ownerId, dateKey',
        habits: 'id, ownerId',
        habitLogs: 'id, ownerId, habitId, dateKey',
        exams: 'id, ownerId, examDate',
        revisionPlans: 'id, ownerId, nextReviewDate, subjectId',
        preferences: 'uid',
        notificationSettings: 'uid',
        syncQueue: 'operationId, ownerId, collection, docId, status, nextAttemptAt, createdAtIso',
        syncConflicts: 'id, ownerId, collection, docId',
        syncLedger: 'operationId, ownerId, [collection+docId], completedAtIso',
        quarantinedSyncOps: 'operationId, quarantinedAtIso',
        notificationDevices: 'deviceId, ownerId, platform, active',
        notificationHistory: 'id, ownerId, deliveredAtIso',
      })
      .upgrade(async (tx) => {
        const now = new Date().toISOString();
        const quarantineTable = tx.table<QuarantinedSyncOperation, string>('quarantinedSyncOps');
        const queueTable = tx.table<Record<string, unknown>, string>('syncQueue');
        const conflictTable = tx.table<Record<string, unknown>, string>('syncConflicts');

        const queueRows = await queueTable.toArray();
        for (const row of queueRows) {
          const collection = String(row.collection ?? '');
          const docId = String(row.docId ?? '');
          const payload = (row.payload as Record<string, unknown> | null) ?? null;
          const resolvedOwner = await resolveOwnerForLegacyRow(tx, collection, docId, [row, payload]);

          if (resolvedOwner) {
            await queueTable.put({
              ...row,
              ownerId: resolvedOwner,
              status: typeof row.status === 'string' ? row.status : 'pending',
            });
          } else {
            const operationId = String(row.operationId ?? `legacy_q_${Math.random().toString(36).slice(2, 10)}`);
            await quarantineTable.put({
              operationId,
              originalRecord: { ...row },
              reason: 'unresolvable_owner_in_v1_migration',
              quarantinedAtIso: now,
            });
            if (typeof row.operationId === 'string') {
              await queueTable.delete(row.operationId);
            }
          }
        }

        const conflictRows = await conflictTable.toArray();
        for (const row of conflictRows) {
          const collection = String(row.collection ?? '');
          const docId = String(row.docId ?? '');
          const localPayload = (row.localPayload as Record<string, unknown> | undefined) ?? undefined;
          const remotePayload = (row.remotePayload as Record<string, unknown> | undefined) ?? undefined;
          const resolvedOwner = await resolveOwnerForLegacyRow(tx, collection, docId, [
            row,
            localPayload,
            remotePayload,
          ]);

          if (resolvedOwner) {
            await conflictTable.put({
              ...row,
              ownerId: resolvedOwner,
            });
          } else {
            const conflictKey = String(row.id ?? Math.random().toString(36).slice(2, 10));
            await quarantineTable.put({
              operationId: `conflict_${conflictKey}`,
              originalRecord: { ...row },
              reason: 'unresolvable_conflict_owner_in_v1_migration',
              quarantinedAtIso: now,
            });
            if (typeof row.id === 'string') {
              await conflictTable.delete(row.id);
            }
          }
        }
      });

    this.version(3).stores({
      users: 'uid',
      subjects: 'id, ownerId',
      tasks: 'id, ownerId, dueDate, scheduledDate, status',
      focusSessions: 'id, ownerId, dateKey, subjectId',
      wellbeingCheckins: 'id, ownerId, dateKey',
      habits: 'id, ownerId',
      habitLogs: 'id, ownerId, habitId, dateKey',
      exams: 'id, ownerId, examDate',
      revisionPlans: 'id, ownerId, nextReviewDate, subjectId',
      preferences: 'uid',
      notificationSettings: 'uid',
      weekRoutines: 'uid',
      syncQueue: 'operationId, ownerId, collection, docId, status, nextAttemptAt, createdAtIso',
      syncConflicts: 'id, ownerId, collection, docId',
      syncLedger: 'operationId, ownerId, [collection+docId], completedAtIso',
      quarantinedSyncOps: 'operationId, quarantinedAtIso',
      notificationDevices: 'deviceId, ownerId, platform, active',
      notificationHistory: 'id, ownerId, deliveredAtIso',
    });
  }
}

export const localDb = new StudyCakeLocalDb();

export async function clearLocalUserRecords(uid: string, dbInstance: StudyCakeLocalDb = localDb): Promise<void> {
  if (!uid) return;
  await Promise.all([
    dbInstance.users.where('uid').equals(uid).delete(),
    dbInstance.subjects.where('ownerId').equals(uid).delete(),
    dbInstance.tasks.where('ownerId').equals(uid).delete(),
    dbInstance.focusSessions.where('ownerId').equals(uid).delete(),
    dbInstance.wellbeingCheckins.where('ownerId').equals(uid).delete(),
    dbInstance.habits.where('ownerId').equals(uid).delete(),
    dbInstance.habitLogs.where('ownerId').equals(uid).delete(),
    dbInstance.exams.where('ownerId').equals(uid).delete(),
    dbInstance.revisionPlans.where('ownerId').equals(uid).delete(),
    dbInstance.preferences.where('uid').equals(uid).delete(),
    dbInstance.notificationSettings.where('uid').equals(uid).delete(),
    dbInstance.weekRoutines.where('uid').equals(uid).delete(),
    dbInstance.syncQueue.where('ownerId').equals(uid).delete(),
    dbInstance.syncConflicts.where('ownerId').equals(uid).delete(),
    dbInstance.syncLedger.where('ownerId').equals(uid).delete(),
    dbInstance.notificationDevices.where('ownerId').equals(uid).delete(),
    dbInstance.notificationHistory.where('ownerId').equals(uid).delete(),
  ]);
}

export async function getQuarantinedSyncOps(
  dbInstance: StudyCakeLocalDb = localDb
): Promise<QuarantinedSyncOperation[]> {
  return dbInstance.quarantinedSyncOps.toArray();
}

export async function discardQuarantinedSyncOp(
  operationId: string,
  dbInstance: StudyCakeLocalDb = localDb
): Promise<void> {
  await dbInstance.quarantinedSyncOps.delete(operationId);
}

export async function getOwnedTableCollectionCount(
  collection: CollectionName,
  ownerId: string,
  dbInstance: StudyCakeLocalDb = localDb
): Promise<number> {
  if (SINGLE_USER_DOC_COLLECTIONS.has(collection)) {
    return dbInstance.table(collection).where('uid').equals(ownerId).count();
  }
  return dbInstance.table(collection).where('ownerId').equals(ownerId).count();
}
