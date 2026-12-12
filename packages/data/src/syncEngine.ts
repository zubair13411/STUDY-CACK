import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import type {
  CollectionName,
  SyncConflict,
  SyncErrorClassification,
  SyncQueueItem,
  SyncStatus,
} from '../../core/src';
import { auth, db, isOfflineOrUnavailableError } from './firebaseClient';
import { localDb, type StudyCakeLocalDb } from './localDb';

const COLLECTION_PRIORITY: Record<CollectionName, number> = {
  users: 1,
  preferences: 2,
  notificationSettings: 3,
  notificationDevices: 4,
  subjects: 5,
  habits: 6,
  tasks: 7,
  focusSessions: 8,
  wellbeingCheckins: 9,
  habitLogs: 10,
  exams: 11,
  revisionPlans: 12,
  weekRoutines: 13,
};

const MAX_BACKOFF_MS = 300_000;
const BASE_BACKOFF_MS = 1_000;
const MAX_LEDGER_ENTRIES_PER_USER = 500;

export interface SyncTransportAdapter {
  isConfigured(): boolean;
  isOnline(): boolean;
  getCurrentUser(): { uid: string; emailVerified: boolean } | null;
  getRemoteDoc(collection: CollectionName, docId: string): Promise<{ exists: boolean; data?: Record<string, unknown> }>;
  createRemoteDoc(collection: CollectionName, docId: string, data: Record<string, unknown>): Promise<void>;
  updateRemoteDoc(collection: CollectionName, docId: string, patch: Record<string, unknown>): Promise<void>;
  deleteRemoteDoc(collection: CollectionName, docId: string): Promise<void>;
}

const defaultFirestoreTransport: SyncTransportAdapter = {
  isConfigured() {
    return Boolean(db);
  },
  isOnline() {
    return typeof navigator === 'undefined' ? true : navigator.onLine;
  },
  getCurrentUser() {
    const u = auth?.currentUser;
    if (!u) return null;
    return { uid: u.uid, emailVerified: u.emailVerified };
  },
  async getRemoteDoc(collection, docId) {
    if (!db) throw new Error('Firestore unavailable');
    const snap = await getDoc(doc(db, collection, docId));
    if (!snap.exists()) return { exists: false };
    return { exists: true, data: serializeRemoteDoc(snap.data() as Record<string, unknown>) };
  },
  async createRemoteDoc(collection, docId, data) {
    if (!db) throw new Error('Firestore unavailable');
    await setDoc(doc(db, collection, docId), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  },
  async updateRemoteDoc(collection, docId, patch) {
    if (!db) throw new Error('Firestore unavailable');
    await updateDoc(doc(db, collection, docId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  },
  async deleteRemoteDoc(collection, docId) {
    if (!db) throw new Error('Firestore unavailable');
    await deleteDoc(doc(db, collection, docId));
  },
};

let activeTransport: SyncTransportAdapter = defaultFirestoreTransport;
let activeDb: StudyCakeLocalDb = localDb;

type SyncListener = (
  status: SyncStatus,
  pendingCount: number,
  conflicts: SyncConflict[],
  lastError: string | null
) => void;
const listeners = new Set<SyncListener>();

let activeOwnerUid: string | null = null;
let sessionGeneration = 0;
let currentStatus: SyncStatus = typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced';
let currentError: string | null = null;
let cloudUnreachable = false;
let isFlushing = false;
let activeFlushPromise: Promise<void> | null = null;
let pendingFlushRescan = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

export function setSyncRuntimeForTesting(opts: {
  transport?: SyncTransportAdapter;
  dbInstance?: StudyCakeLocalDb;
}): void {
  if (opts.transport) activeTransport = opts.transport;
  if (opts.dbInstance) activeDb = opts.dbInstance;
}

export function resetSyncRuntime(): void {
  activeTransport = defaultFirestoreTransport;
  activeDb = localDb;
  clearRetryTimer();
  activeOwnerUid = null;
  sessionGeneration += 1;
  currentError = null;
  cloudUnreachable = false;
  isFlushing = false;
  activeFlushPromise = null;
  pendingFlushRescan = false;
}

function clearRetryTimer(): void {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

export function getActiveSyncOwner(): string | null {
  return activeOwnerUid;
}

export function setActiveSyncOwner(uid: string | null): void {
  if (activeOwnerUid === uid) return;
  activeOwnerUid = uid;
  sessionGeneration += 1;
  clearRetryTimer();
  isFlushing = false;
  activeFlushPromise = null;
  pendingFlushRescan = false;
  currentError = null;
  cloudUnreachable = false;
  void emitStatus();
}

export function markSyncCloudReachability(reachable: boolean): void {
  cloudUnreachable = !reachable;
  void emitStatus();
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  listeners.add(listener);
  void emitStatus();
  return () => {
    listeners.delete(listener);
  };
}

export async function emitStatus(): Promise<void> {
  const uid = activeOwnerUid ?? activeTransport.getCurrentUser()?.uid ?? null;
  let pendingCount = 0;
  let conflicts: SyncConflict[] = [];
  let permanentFailures = 0;

  if (uid) {
    const [queueItems, userConflicts] = await Promise.all([
      activeDb.syncQueue.where('ownerId').equals(uid).toArray(),
      activeDb.syncConflicts.where('ownerId').equals(uid).toArray(),
    ]);
    pendingCount = queueItems.filter((item) => item.status !== 'permanent_failed').length;
    permanentFailures = queueItems.filter((item) => item.status === 'permanent_failed').length;
    conflicts = userConflicts;
  }

  if (!activeTransport.isOnline() || cloudUnreachable) {
    currentStatus = 'offline';
  } else if (isFlushing) {
    currentStatus = 'syncing';
  } else if (pendingCount > 0) {
    currentStatus = 'pending';
  } else if (currentError && !isOfflineOrUnavailableError(new Error(currentError)) && !String(currentError).includes('unauthenticated')) {
    currentStatus = 'failed';
  } else {
    currentStatus = 'synced';
  }

  for (const l of listeners) {
    l(currentStatus, pendingCount, conflicts, currentError);
  }
}

export function generateOperationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function generateEntityId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function serializeRemoteDoc(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v instanceof Timestamp) {
      out[k] = v.toDate().toISOString();
    } else if (v && typeof v === 'object' && 'toDate' in v && typeof (v as { toDate: () => Date }).toDate === 'function') {
      out[k] = (v as { toDate: () => Date }).toDate().toISOString();
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function classifySyncError(error: unknown): {
  code: SyncErrorClassification;
  transient: boolean;
  message: string;
} {
  const rawCode = String((error as { code?: string } | null)?.code ?? '').toLowerCase();
  const message = error instanceof Error ? error.message : String(error);
  const lowerMsg = message.toLowerCase();

  if (rawCode.includes('permission-denied') || lowerMsg.includes('permission_denied') || lowerMsg.includes('missing or insufficient permissions')) {
    return { code: 'permission_denied', transient: false, message };
  }
  if (rawCode.includes('unauthenticated') || lowerMsg.includes('unauthenticated')) {
    return { code: 'unauthenticated', transient: false, message };
  }
  if (rawCode.includes('invalid-argument') || rawCode.includes('failed-precondition') || lowerMsg.includes('invalid-argument')) {
    return { code: 'invalid_argument', transient: false, message };
  }
  if (rawCode.includes('not-found') || lowerMsg.includes('not-found')) {
    return { code: 'not_found', transient: false, message };
  }
  if (
    isOfflineOrUnavailableError(error) ||
    rawCode.includes('unavailable') ||
    rawCode.includes('deadline-exceeded') ||
    rawCode.includes('aborted') ||
    rawCode.includes('resource-exhausted') ||
    lowerMsg.includes('timeout') ||
    lowerMsg.includes('network')
  ) {
    return {
      code: rawCode.includes('unavailable') ? 'firestore_unavailable' : 'temporary_network',
      transient: true,
      message,
    };
  }
  return { code: 'unknown', transient: true, message };
}

export function computeBackoffDelayMs(retryCount: number, jitterSeed = Math.random()): number {
  const exponent = Math.min(Math.max(0, retryCount), 8);
  const exponential = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, exponent));
  const jitter = Math.floor(Math.max(0, Math.min(1, jitterSeed)) * 500);
  return Math.min(MAX_BACKOFF_MS, exponential + jitter);
}

function arePayloadsMeaningfullyEqual(
  a: Record<string, unknown> | null,
  b: Record<string, unknown> | undefined
): boolean {
  if (!a || !b) return false;
  const ignore = new Set(['createdAt', 'updatedAt', 'version']);
  const keysA = Object.keys(a).filter((k) => !ignore.has(k));
  const keysB = Object.keys(b).filter((k) => !ignore.has(k));
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) return false;
  }
  return true;
}

function stripImmutableFields(collection: CollectionName, payload: Record<string, unknown>): Record<string, unknown> {
  const patch: Record<string, unknown> = { ...payload };
  delete patch.createdAt;
  delete patch.updatedAt;
  delete patch.id;
  delete patch.ownerId;
  delete patch.uid;
  delete patch.deviceId;
  if (collection === 'users') {
    delete patch.email;
    delete patch.acceptedTermsAt;
  }
  if (collection === 'habitLogs') {
    delete patch.habitId;
    delete patch.dateKey;
  }
  if (collection === 'notificationDevices') {
    delete patch.platform;
  }
  return patch;
}

async function pruneOldLedgerEntries(ownerId: string): Promise<void> {
  const entries = await activeDb.syncLedger.where('ownerId').equals(ownerId).sortBy('completedAtIso');
  if (entries.length <= MAX_LEDGER_ENTRIES_PER_USER) return;
  const toDelete = entries.slice(0, entries.length - MAX_LEDGER_ENTRIES_PER_USER).map((e) => e.operationId);
  await activeDb.syncLedger.bulkDelete(toDelete);
}

export interface EnqueueOperationInput {
  ownerId: string;
  collection: CollectionName;
  docId: string;
  action: 'upsert' | 'delete';
  payload: Record<string, unknown> | null;
  expectedVersion: number;
  autoFlush?: boolean;
}

export async function enqueueSyncOperation(item: EnqueueOperationInput): Promise<void> {
  if (!item.ownerId || item.ownerId.trim().length === 0) {
    throw new Error('Cannot enqueue sync operation without explicit ownerId');
  }

  const ownerId = item.ownerId.trim();
  const existingForDoc = await activeDb.syncQueue
    .where('ownerId')
    .equals(ownerId)
    .filter((q) => q.collection === item.collection && q.docId === item.docId)
    .toArray();

  if (existingForDoc.length > 0 && item.action === 'upsert') {
    const oldest = existingForDoc[0];
    const hasProcessing = existingForDoc.some((q) => q.status === 'processing');
    for (const duplicate of existingForDoc) {
      if (duplicate.operationId !== oldest.operationId || hasProcessing) {
        await activeDb.syncQueue.delete(duplicate.operationId);
      }
    }
    await activeDb.syncQueue.put({
      ownerId,
      collection: item.collection,
      docId: item.docId,
      action: 'upsert',
      payload: item.payload,
      expectedVersion: oldest.expectedVersion,
      operationId: hasProcessing ? generateOperationId() : oldest.operationId,
      createdAtIso: oldest.createdAtIso,
      retryCount: 0,
      status: 'pending',
      nextAttemptAt: undefined,
      lastAttemptAt: undefined,
      errorCode: undefined,
      lastError: undefined,
    });
  } else if (item.action === 'delete') {
    // If the document was only created locally (expectedVersion === 0) and never reached Firestore,
    // remove the pending upsert cleanly instead of sending a doomed deleteDoc on a missing remote document.
    const hadUnsyncedCreate =
      existingForDoc.length > 0 && existingForDoc.every((q) => q.action === 'upsert' && q.expectedVersion === 0);

    for (const old of existingForDoc) {
      await activeDb.syncQueue.delete(old.operationId);
    }

    if (!hadUnsyncedCreate) {
      await activeDb.syncQueue.put({
        ownerId,
        collection: item.collection,
        docId: item.docId,
        action: 'delete',
        payload: null,
        expectedVersion: item.expectedVersion,
        operationId: generateOperationId(),
        createdAtIso: new Date().toISOString(),
        retryCount: 0,
        status: 'pending',
      });
    }
  } else {
    await activeDb.syncQueue.put({
      ownerId,
      collection: item.collection,
      docId: item.docId,
      action: 'upsert',
      payload: item.payload,
      expectedVersion: item.expectedVersion,
      operationId: generateOperationId(),
      createdAtIso: new Date().toISOString(),
      retryCount: 0,
      status: 'pending',
    });
  }

  currentError = null;
  await emitStatus();
  if (item.autoFlush !== false) {
    void flushSyncQueue();
  }
}

function getOperationSortRank(item: SyncQueueItem): number {
  const priority = COLLECTION_PRIORITY[item.collection] ?? 50;
  if (item.action === 'upsert') {
    return priority; // Parents created/updated first (1..12)
  }
  return 100 + (20 - priority); // Children deleted before parents (108..119)
}

function scheduleRetryTimer(earliestNextAttemptMs: number, expectedGeneration: number): void {
  clearRetryTimer();
  const delay = Math.max(250, Math.min(MAX_BACKOFF_MS, earliestNextAttemptMs - Date.now()));
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (expectedGeneration === sessionGeneration && activeTransport.isOnline()) {
      void flushSyncQueue();
    }
  }, delay);
}

export async function flushSyncQueue(options?: {
  force?: boolean;
  ownerUid?: string;
  nowMs?: number;
}): Promise<void> {
  if (activeFlushPromise) {
    pendingFlushRescan = true;
    await activeFlushPromise;
    if (!options?.force) return;
  }

  pendingFlushRescan = false;

  const run = async () => {
    if (!activeTransport.isOnline()) {
      await emitStatus();
      return;
    }

    const user = activeTransport.getCurrentUser();
    const targetUid = options?.ownerUid ?? activeOwnerUid ?? user?.uid ?? null;
    if (!activeTransport.isConfigured() || !user || !user.emailVerified || !targetUid || user.uid !== targetUid) {
      await emitStatus();
      return;
    }

    if (activeOwnerUid === null) {
      activeOwnerUid = targetUid;
    }

    const startGen = sessionGeneration;
    const startUid = targetUid;
    const nowMs = options?.nowMs ?? Date.now();

    const allOwnerQueue = await activeDb.syncQueue.where('ownerId').equals(startUid).toArray();
    const dueItems = allOwnerQueue.filter((item) => {
      if (item.status === 'permanent_failed' && !options?.force) return false;
      if (!options?.force && item.nextAttemptAt) {
        const dueAt = Date.parse(item.nextAttemptAt);
        if (Number.isFinite(dueAt) && dueAt > nowMs) {
          return false;
        }
      }
      return true;
    });

    if (dueItems.length === 0) {
      const waitingRetry = allOwnerQueue
        .filter((i) => i.status === 'failed' && i.nextAttemptAt)
        .map((i) => Date.parse(i.nextAttemptAt!))
        .filter((ms) => Number.isFinite(ms) && ms > nowMs);
      if (waitingRetry.length > 0 && typeof window !== 'undefined') {
        scheduleRetryTimer(Math.min(...waitingRetry), startGen);
      }
      await emitStatus();
      return;
    }

    isFlushing = true;
    if (options?.force) {
      currentError = null;
    }
    cloudUnreachable = false;
    await emitStatus();

    const sorted = [...dueItems].sort(
      (a, b) => getOperationSortRank(a) - getOperationSortRank(b) || a.createdAtIso.localeCompare(b.createdAtIso)
    );

    const isContextStillValid = (itemOwnerId: string): boolean => {
      const currentUser = activeTransport.getCurrentUser();
      return (
        startGen === sessionGeneration &&
        activeOwnerUid === startUid &&
        Boolean(currentUser && currentUser.uid === startUid && currentUser.emailVerified) &&
        itemOwnerId === startUid
      );
    };

    try {
      const finalizeSucceededUpsert = async (item: SyncQueueItem, completedVersion: number) => {
        await activeDb.syncLedger.put({
          operationId: item.operationId,
          ownerId: item.ownerId,
          collection: item.collection,
          docId: item.docId,
          action: 'upsert',
          completedVersion,
          completedAtIso: new Date().toISOString(),
        });
        await activeDb.syncQueue.delete(item.operationId);
        // If a newer local edit superseded this op while it was in-flight, advance its expectedVersion
        const newerRows = await activeDb.syncQueue
          .where('ownerId')
          .equals(startUid)
          .filter((q) => q.collection === item.collection && q.docId === item.docId && q.operationId !== item.operationId)
          .toArray();
        for (const newer of newerRows) {
          if (newer.expectedVersion < completedVersion) {
            await activeDb.syncQueue.update(newer.operationId, {
              expectedVersion: completedVersion,
            });
          }
        }
      };

      const passQueue = async (itemsToRun: SyncQueueItem[]): Promise<boolean> => {
        const sortedPass = [...itemsToRun].sort(
          (a, b) => getOperationSortRank(a) - getOperationSortRank(b) || a.createdAtIso.localeCompare(b.createdAtIso)
        );

        for (const item of sortedPass) {
          if (!isContextStillValid(item.ownerId)) {
            return false;
          }

          // Verify idempotency ledger
          const alreadyApplied = await activeDb.syncLedger.get(item.operationId);
          if (alreadyApplied && alreadyApplied.ownerId === startUid) {
            await activeDb.syncQueue.delete(item.operationId);
            continue;
          }

          const currentQueued = await activeDb.syncQueue.get(item.operationId);
          if (!currentQueued) {
            continue;
          }

          await activeDb.syncQueue.update(item.operationId, {
            status: 'processing',
            lastAttemptAt: new Date().toISOString(),
          });

          const handleOperationFailure = async (err: unknown): Promise<'abort_offline' | 'continue'> => {
            const classified = classifySyncError(err);
            const nowIso = new Date().toISOString();

            if (!isContextStillValid(item.ownerId)) {
              return 'abort_offline';
            }

            const stillInQueue = await activeDb.syncQueue.get(item.operationId);
            if (!stillInQueue) {
              return 'continue';
            }

            if (classified.transient) {
              const nextRetry = stillInQueue.retryCount + 1;
              const nextAttemptIso = new Date(Date.now() + computeBackoffDelayMs(nextRetry)).toISOString();
              await activeDb.syncQueue.update(item.operationId, {
                status: 'failed',
                retryCount: nextRetry,
                lastAttemptAt: nowIso,
                nextAttemptAt: nextAttemptIso,
                errorCode: classified.code,
                lastError: classified.message,
              });
              if (classified.code === 'temporary_network' || classified.code === 'firestore_unavailable') {
                cloudUnreachable = true;
                return 'abort_offline';
              }
              currentError = classified.message;
              return 'continue';
            }

            // Permanent failure (permission_denied, invalid_argument, etc.) or unauthenticated
            await activeDb.syncQueue.update(item.operationId, {
              status: classified.code === 'unauthenticated' ? 'failed' : 'permanent_failed',
              retryCount: stillInQueue.retryCount + 1,
              lastAttemptAt: nowIso,
              nextAttemptAt: undefined,
              errorCode: classified.code,
              lastError: classified.message,
            });
            currentError = classified.message;
            return classified.code === 'unauthenticated' ? 'abort_offline' : 'continue';
          };

          if (item.action === 'delete') {
            try {
              await activeTransport.deleteRemoteDoc(item.collection, item.docId);
              if (!isContextStillValid(item.ownerId)) return false;
              await activeDb.syncLedger.put({
                operationId: item.operationId,
                ownerId: item.ownerId,
                collection: item.collection,
                docId: item.docId,
                action: 'delete',
                completedVersion: item.expectedVersion,
                completedAtIso: new Date().toISOString(),
              });
              await activeDb.syncQueue.delete(item.operationId);
            } catch (err) {
              const classified = classifySyncError(err);
              if (classified.code === 'not_found') {
                await activeDb.syncLedger.put({
                  operationId: item.operationId,
                  ownerId: item.ownerId,
                  collection: item.collection,
                  docId: item.docId,
                  action: 'delete',
                  completedVersion: item.expectedVersion,
                  completedAtIso: new Date().toISOString(),
                });
                await activeDb.syncQueue.delete(item.operationId);
                continue;
              }
              const outcome = await handleOperationFailure(err);
              if (outcome === 'abort_offline') return false;
            }
            continue;
          }

          if (!item.payload) {
            await activeDb.syncQueue.delete(item.operationId);
            continue;
          }

          let remoteSnap: { exists: boolean; data?: Record<string, unknown> };
          try {
            remoteSnap = await activeTransport.getRemoteDoc(item.collection, item.docId);
          } catch (err) {
            const outcome = await handleOperationFailure(err);
            if (outcome === 'abort_offline') return false;
            continue;
          }

          if (!isContextStillValid(item.ownerId)) return false;

          if (remoteSnap.exists && remoteSnap.data) {
            const remoteData = remoteSnap.data;
            const remoteOwner =
              typeof remoteData.ownerId === 'string'
                ? remoteData.ownerId
                : typeof remoteData.uid === 'string'
                  ? remoteData.uid
                  : null;

            if (remoteOwner && remoteOwner !== startUid) {
              await handleOperationFailure({
                code: 'permission-denied',
                message: 'Remote record ownership mismatch during flush',
              });
              continue;
            }

            const remoteVersion = typeof remoteData.version === 'number' ? remoteData.version : 1;

            if (remoteVersion > item.expectedVersion) {
              if (arePayloadsMeaningfullyEqual(item.payload, remoteData)) {
                await finalizeSucceededUpsert(item, remoteVersion);
                continue;
              }

              const conflictId = `${startUid}_${item.collection}_${item.docId}`;
              await activeDb.syncConflicts.put({
                id: conflictId,
                ownerId: startUid,
                collection: item.collection,
                docId: item.docId,
                localPayload: item.payload,
                remotePayload: remoteData,
                baseVersion: item.expectedVersion,
                detectedAtIso: new Date().toISOString(),
              });
              await activeDb.syncQueue.delete(item.operationId);
              continue;
            }

            if (item.collection === 'focusSessions') {
              await finalizeSucceededUpsert(item, remoteVersion);
              continue;
            }

            const updatePayload = stripImmutableFields(item.collection, item.payload);
            try {
              await activeTransport.updateRemoteDoc(item.collection, item.docId, updatePayload);
              if (!isContextStillValid(item.ownerId)) return false;
              const nextCompletedVer =
                typeof item.payload.version === 'number' ? item.payload.version : remoteVersion + 1;
              await finalizeSucceededUpsert(item, nextCompletedVer);
            } catch (err) {
              const outcome = await handleOperationFailure(err);
              if (outcome === 'abort_offline') return false;
            }
          } else {
            try {
              await activeTransport.createRemoteDoc(item.collection, item.docId, item.payload);
              if (!isContextStillValid(item.ownerId)) return false;
              const createdVer = typeof item.payload.version === 'number' ? item.payload.version : 1;
              await finalizeSucceededUpsert(item, createdVer);
            } catch (err) {
              const outcome = await handleOperationFailure(err);
              if (outcome === 'abort_offline') return false;
            }
          }
        }
        return true;
      };

      let nextBatch = sorted;
      for (let pass = 0; pass < 8; pass += 1) {
        const shouldContinue = await passQueue(nextBatch);
        if (!shouldContinue) break;

        if (!pendingFlushRescan) {
          const remaining = await activeDb.syncQueue.where('ownerId').equals(startUid).toArray();
          const remainingPending = remaining.filter((item) => item.status === 'pending');
          if (remainingPending.length === 0) break;
          nextBatch = remainingPending;
        } else {
          pendingFlushRescan = false;
          const remaining = await activeDb.syncQueue.where('ownerId').equals(startUid).toArray();
          const remainingDue = remaining.filter((item) => {
            if (item.status === 'permanent_failed' && !options?.force) return false;
            if (item.status === 'failed' && item.nextAttemptAt && !options?.force) {
              const dueAt = Date.parse(item.nextAttemptAt);
              if (Number.isFinite(dueAt) && dueAt > Date.now()) return false;
            }
            return true;
          });
          if (remainingDue.length === 0) break;
          nextBatch = remainingDue;
        }
      }

      await pruneOldLedgerEntries(startUid);
    } finally {
      isFlushing = false;
      await emitStatus();
    }
  };

  const promise = run().finally(() => {
    if (activeFlushPromise === promise) {
      activeFlushPromise = null;
    }
  });
  activeFlushPromise = promise;
  await promise;
}

export async function retryFailedSyncOperations(ownerId: string): Promise<void> {
  const items = await activeDb.syncQueue.where('ownerId').equals(ownerId).toArray();
  const nowIso = new Date().toISOString();
  for (const item of items) {
    if (item.status === 'failed' || item.status === 'permanent_failed') {
      await activeDb.syncQueue.update(item.operationId, {
        status: 'pending',
        nextAttemptAt: nowIso,
        errorCode: undefined,
        lastError: undefined,
      });
    }
  }
  currentError = null;
  await flushSyncQueue({ force: true, ownerUid: ownerId });
}

export function buildMergedConflictPayload(
  localPayload: Record<string, unknown>,
  remotePayload: Record<string, unknown>
): Record<string, unknown> {
  const remoteVersion = typeof remotePayload.version === 'number' ? remotePayload.version : 1;
  const merged: Record<string, unknown> = { ...remotePayload };

  for (const [key, localVal] of Object.entries(localPayload)) {
    if (key === 'version' || key === 'updatedAt' || key === 'createdAt' || key === 'ownerId' || key === 'uid' || key === 'id') {
      continue;
    }
    const remoteVal = remotePayload[key];
    if (
      (key === 'notes' || key === 'journalNote' || key === 'targetReadinessNote') &&
      typeof localVal === 'string' &&
      typeof remoteVal === 'string' &&
      localVal.trim() &&
      remoteVal.trim() &&
      localVal.trim() !== remoteVal.trim()
    ) {
      merged[key] = `${remoteVal.trim()}\n\n${localVal.trim()}`.slice(0, 1400);
    } else if (typeof localVal === 'string' && localVal.trim().length > 0 && (!remoteVal || remoteVal === '')) {
      merged[key] = localVal;
    } else if (localVal !== undefined && localVal !== remoteVal) {
      merged[key] = localVal;
    }
  }

  merged.version = remoteVersion + 1;
  merged.updatedAt = new Date().toISOString();
  return merged;
}

export async function resolveSyncConflict(
  conflictId: string,
  resolution: 'keep_local' | 'accept_remote' | 'merge',
  customMergedPayload?: Record<string, unknown>
): Promise<void> {
  const conflict = await activeDb.syncConflicts.get(conflictId);
  if (!conflict) return;

  const ownerId =
    conflict.ownerId ||
    String(conflict.localPayload.ownerId ?? conflict.localPayload.uid ?? conflict.docId);

  const remoteVersion =
    typeof conflict.remotePayload.version === 'number' ? conflict.remotePayload.version : 1;

  const table = activeDb.table(conflict.collection);

  if (resolution === 'accept_remote') {
    await table.put(conflict.remotePayload);
    await activeDb.syncConflicts.delete(conflictId);
    await emitStatus();
    return;
  }

  const nextPayload: Record<string, unknown> =
    resolution === 'merge'
      ? {
          ...(customMergedPayload ?? buildMergedConflictPayload(conflict.localPayload, conflict.remotePayload)),
          version: remoteVersion + 1,
          updatedAt: new Date().toISOString(),
        }
      : {
          ...conflict.localPayload,
          version: remoteVersion + 1,
          updatedAt: new Date().toISOString(),
        };

  await table.put(nextPayload);
  await activeDb.syncConflicts.delete(conflictId);
  await enqueueSyncOperation({
    ownerId,
    collection: conflict.collection,
    docId: conflict.docId,
    action: 'upsert',
    payload: nextPayload,
    expectedVersion: remoteVersion,
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    currentError = null;
    cloudUnreachable = false;
    void flushSyncQueue();
  });
  window.addEventListener('offline', () => {
    clearRetryTimer();
    void emitStatus();
  });
}
