import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CollectionName, StudyTask, Subject } from '../../packages/core/src';
import {
  clearLocalUserRecords,
  discardQuarantinedSyncOp,
  getQuarantinedSyncOps,
  StudyCakeLocalDb,
} from '../../packages/data/src/localDb';
import {
  computeBackoffDelayMs,
  enqueueSyncOperation,
  flushSyncQueue,
  resetSyncRuntime,
  resolveSyncConflict,
  retryFailedSyncOperations,
  setActiveSyncOwner,
  setSyncRuntimeForTesting,
  type SyncTransportAdapter,
} from '../../packages/data/src/syncEngine';

interface MockRemoteStore {
  user: { uid: string; emailVerified: boolean } | null;
  online: boolean;
  configured: boolean;
  docs: Map<string, Record<string, unknown>>;
  callLog: string[];
  failNextOpWith?: unknown;
  onBeforeCall?: (op: string) => Promise<void> | void;
}

function createMockTransport(state: MockRemoteStore): SyncTransportAdapter {
  const key = (c: CollectionName, id: string) => `${c}/${id}`;
  return {
    isConfigured: () => state.configured,
    isOnline: () => state.online,
    getCurrentUser: () => state.user,
    async getRemoteDoc(c, id) {
      await state.onBeforeCall?.(`get:${c}/${id}`);
      state.callLog.push(`get:${c}/${id}`);
      if (state.failNextOpWith) {
        const err = state.failNextOpWith;
        state.failNextOpWith = undefined;
        throw err;
      }
      const existing = state.docs.get(key(c, id));
      return existing ? { exists: true, data: { ...existing } } : { exists: false };
    },
    async createRemoteDoc(c, id, data) {
      await state.onBeforeCall?.(`create:${c}/${id}`);
      state.callLog.push(`create:${c}/${id}`);
      if (state.failNextOpWith) {
        const err = state.failNextOpWith;
        state.failNextOpWith = undefined;
        throw err;
      }
      state.docs.set(key(c, id), { ...data });
    },
    async updateRemoteDoc(c, id, patch) {
      await state.onBeforeCall?.(`update:${c}/${id}`);
      state.callLog.push(`update:${c}/${id}`);
      if (state.failNextOpWith) {
        const err = state.failNextOpWith;
        state.failNextOpWith = undefined;
        throw err;
      }
      const prev = state.docs.get(key(c, id)) ?? {};
      state.docs.set(key(c, id), { ...prev, ...patch });
    },
    async deleteRemoteDoc(c, id) {
      await state.onBeforeCall?.(`delete:${c}/${id}`);
      state.callLog.push(`delete:${c}/${id}`);
      if (state.failNextOpWith) {
        const err = state.failNextOpWith;
        state.failNextOpWith = undefined;
        throw err;
      }
      state.docs.delete(key(c, id));
    },
  };
}

let dbCounter = 0;

describe('Phase 1 — Offline Synchronization & Multi-Account Isolation', () => {
  let db: StudyCakeLocalDb;
  let dbName: string;
  let remote: MockRemoteStore;

  beforeEach(async () => {
    dbCounter += 1;
    dbName = `StudyCakeTestDB_${Date.now()}_${dbCounter}`;
    db = new StudyCakeLocalDb(dbName);
    await db.open();
    remote = {
      user: { uid: 'userA', emailVerified: true },
      online: true,
      configured: true,
      docs: new Map(),
      callLog: [],
    };
    resetSyncRuntime();
    setSyncRuntimeForTesting({ transport: createMockTransport(remote), dbInstance: db });
    setActiveSyncOwner('userA');
  });

  afterEach(async () => {
    resetSyncRuntime();
    await db.delete();
  });

  it('migrates v1 IndexedDB records cleanly: resolves ownerId where determinable and quarantines unresolvable rows', async () => {
    const legacyDbName = `LegacyStudyCake_${Date.now()}_${dbCounter}`;
    const legacyV1 = new Dexie(legacyDbName);
    legacyV1.version(1).stores({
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
    await legacyV1.open();

    await legacyV1.table('tasks').put({
      id: 'tsk_known',
      ownerId: 'userA',
      subjectId: '',
      title: 'Known task',
      notes: '',
      kind: 'task',
      priority: 'medium',
      status: 'todo',
      dueDate: '2026-12-10',
      scheduledDate: '2026-12-10',
      estimatedMinutes: 30,
      recurrence: 'none',
      version: 1,
      createdAt: '2026-12-09T00:00:00Z',
      updatedAt: '2026-12-09T00:00:00Z',
    });

    await legacyV1.table('syncQueue').bulkPut([
      {
        operationId: 'op_from_table',
        collection: 'tasks',
        docId: 'tsk_known',
        action: 'delete',
        payload: null,
        expectedVersion: 1,
        createdAtIso: '2026-12-09T00:00:00Z',
        retryCount: 0,
      },
      {
        operationId: 'op_from_payload',
        collection: 'subjects',
        docId: 'sub_1',
        action: 'upsert',
        payload: { id: 'sub_1', ownerId: 'userB', name: 'Physics' },
        expectedVersion: 0,
        createdAtIso: '2026-12-09T00:01:00Z',
        retryCount: 0,
      },
      {
        operationId: 'op_orphaned_unknown',
        collection: 'tasks',
        docId: 'missing_doc_99',
        action: 'delete',
        payload: null,
        expectedVersion: 1,
        createdAtIso: '2026-12-09T00:02:00Z',
        retryCount: 0,
      },
    ]);

    await legacyV1.table('syncConflicts').put({
      id: 'mystery_conflict',
      collection: 'tasks',
      docId: 'missing_doc_conflict',
      localPayload: { title: 'No owner' },
      remotePayload: { title: 'Also no owner' },
      detectedAtIso: '2026-12-09T00:03:00Z',
    });

    legacyV1.close();

    const upgraded = new StudyCakeLocalDb(legacyDbName);
    await upgraded.open();

    const queue = await upgraded.syncQueue.toArray();
    expect(queue.map((q) => [q.operationId, q.ownerId]).sort()).toEqual([
      ['op_from_payload', 'userB'],
      ['op_from_table', 'userA'],
    ]);

    const conflicts = await upgraded.syncConflicts.toArray();
    expect(conflicts).toHaveLength(0);

    const quarantined = await getQuarantinedSyncOps(upgraded);
    expect(quarantined.map((q) => q.operationId).sort()).toEqual([
      'conflict_mystery_conflict',
      'op_orphaned_unknown',
    ]);

    await discardQuarantinedSyncOp('op_orphaned_unknown', upgraded);
    expect(await getQuarantinedSyncOps(upgraded)).toHaveLength(1);

    await upgraded.delete();
  });

  it('syncs offline edits upon reconnect and prevents duplicate writes using persistent idempotency ledger', async () => {
    remote.online = false;
    const task: StudyTask = {
      id: 'tsk_offline_1',
      ownerId: 'userA',
      subjectId: '',
      title: 'Organic Chemistry Notes',
      notes: '',
      kind: 'task',
      priority: 'high',
      status: 'todo',
      dueDate: '2026-12-12',
      scheduledDate: '2026-12-11',
      estimatedMinutes: 45,
      recurrence: 'none',
      version: 1,
      createdAt: '2026-12-09T01:00:00Z',
      updatedAt: '2026-12-09T01:00:00Z',
    };
    await db.tasks.put(task);
    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'tasks',
      docId: task.id,
      action: 'upsert',
      payload: { ...task },
      expectedVersion: 0,
      autoFlush: false,
    });

    await flushSyncQueue({ ownerUid: 'userA' });
    expect(remote.docs.size).toBe(0);
    expect(await db.syncQueue.count()).toBe(1);

    remote.online = true;
    await flushSyncQueue({ ownerUid: 'userA' });

    expect(remote.docs.get('tasks/tsk_offline_1')).toMatchObject({ title: 'Organic Chemistry Notes' });
    expect(await db.syncQueue.count()).toBe(0);
    const ledger = await db.syncLedger.where('ownerId').equals('userA').toArray();
    expect(ledger).toHaveLength(1);

    // Re-enqueuing same operationId scenario via manual replay check: create entry in queue matching ledger opId
    await db.syncQueue.put({
      operationId: ledger[0].operationId,
      ownerId: 'userA',
      collection: 'tasks',
      docId: task.id,
      action: 'upsert',
      payload: { ...task },
      expectedVersion: 0,
      createdAtIso: '2026-12-09T01:00:00Z',
      retryCount: 0,
      status: 'pending',
    });

    const beforeCalls = remote.callLog.length;
    await flushSyncQueue({ ownerUid: 'userA' });
    expect(remote.callLog.length).toBe(beforeCalls); // Skipped duplicate remote call!
    expect(await db.syncQueue.count()).toBe(0);
  });

  it('short-circuits offline create followed by offline delete without calling remote deleteDoc', async () => {
    remote.online = false;
    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'tasks',
      docId: 'tsk_temp',
      action: 'upsert',
      payload: { id: 'tsk_temp', ownerId: 'userA', title: 'Draft' },
      expectedVersion: 0,
      autoFlush: false,
    });
    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'tasks',
      docId: 'tsk_temp',
      action: 'delete',
      payload: null,
      expectedVersion: 1,
      autoFlush: false,
    });

    expect(await db.syncQueue.count()).toBe(0);
    remote.online = true;
    await flushSyncQueue({ ownerUid: 'userA' });
    expect(remote.callLog).toHaveLength(0);
  });

  it('isolates accounts strictly on clearLocalUserRecords, queue flush, and mid-flush switch', async () => {
    remote.online = false;

    const subjectA: Subject = {
      id: 'sub_a',
      ownerId: 'userA',
      name: 'User A Math',
      code: 'MTH',
      colorToken: 'butter',
      weeklyTargetMinutes: 120,
      archived: false,
      version: 1,
      createdAt: '2026-12-09T00:00:00Z',
      updatedAt: '2026-12-09T00:00:00Z',
    };
    const subjectB: Subject = {
      ...subjectA,
      id: 'sub_b',
      ownerId: 'userB',
      name: 'User B Biology',
    };

    await db.subjects.bulkPut([subjectA, subjectB]);
    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'subjects',
      docId: 'sub_a',
      action: 'upsert',
      payload: { ...subjectA },
      expectedVersion: 0,
      autoFlush: false,
    });
    await enqueueSyncOperation({
      ownerId: 'userB',
      collection: 'subjects',
      docId: 'sub_b',
      action: 'upsert',
      payload: { ...subjectB },
      expectedVersion: 0,
      autoFlush: false,
    });

    // Clearing User A preserves User B completely
    await clearLocalUserRecords('userA', db);
    expect(await db.subjects.get('sub_a')).toBeUndefined();
    expect(await db.subjects.get('sub_b')).toBeDefined();
    expect(await db.syncQueue.where('ownerId').equals('userA').count()).toBe(0);
    expect(await db.syncQueue.where('ownerId').equals('userB').count()).toBe(1);

    // Re-add User A queued op, then simulate User B flush: User A op stays untouched
    await db.subjects.put(subjectA);
    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'subjects',
      docId: 'sub_a',
      action: 'upsert',
      payload: { ...subjectA },
      expectedVersion: 0,
      autoFlush: false,
    });

    remote.online = true;
    remote.user = { uid: 'userB', emailVerified: true };
    setActiveSyncOwner('userB');
    await flushSyncQueue({ ownerUid: 'userB' });

    expect(remote.docs.has('subjects/sub_b')).toBe(true);
    expect(remote.docs.has('subjects/sub_a')).toBe(false);
    expect(await db.syncQueue.where('ownerId').equals('userA').count()).toBe(1);

    // Mid-flush cancellation: start User A flush, switch to User B before write completes
    remote.user = { uid: 'userA', emailVerified: true };
    setActiveSyncOwner('userA');
    remote.onBeforeCall = async () => {
      remote.user = { uid: 'userB', emailVerified: true };
      setActiveSyncOwner('userB');
    };
    await flushSyncQueue({ ownerUid: 'userA' });

    // User A subject must NOT have been created after switch
    expect(remote.docs.has('subjects/sub_a')).toBe(false);
    expect(await db.syncQueue.where('ownerId').equals('userA').count()).toBe(1);
  });

  it('orders parent upserts before child upserts and child deletes before parent deletes', async () => {
    remote.online = false;

    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'tasks',
      docId: 'tsk_child',
      action: 'upsert',
      payload: { id: 'tsk_child', ownerId: 'userA', subjectId: 'sub_parent', title: 'Child Task' },
      expectedVersion: 0,
      autoFlush: false,
    });
    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'subjects',
      docId: 'sub_parent',
      action: 'upsert',
      payload: { id: 'sub_parent', ownerId: 'userA', name: 'Parent Subject' },
      expectedVersion: 0,
      autoFlush: false,
    });

    remote.online = true;
    await flushSyncQueue({ ownerUid: 'userA' });
    const upsertOrder = remote.callLog.filter((c) => c.startsWith('create:'));
    expect(upsertOrder).toEqual(['create:subjects/sub_parent', 'create:tasks/tsk_child']);

    remote.callLog.length = 0;
    remote.online = false;

    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'habits',
      docId: 'hab_parent',
      action: 'delete',
      payload: null,
      expectedVersion: 1,
      autoFlush: false,
    });
    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'habitLogs',
      docId: 'log_child',
      action: 'delete',
      payload: null,
      expectedVersion: 1,
      autoFlush: false,
    });

    remote.online = true;
    await flushSyncQueue({ ownerUid: 'userA' });
    const deleteOrder = remote.callLog.filter((c) => c.startsWith('delete:'));
    expect(deleteOrder).toEqual(['delete:habitLogs/log_child', 'delete:habits/hab_parent']);
  });

  it('classifies transient vs permanent errors with exponential backoff and supports manual retry', async () => {
    expect(computeBackoffDelayMs(0, 0)).toBe(1000);
    expect(computeBackoffDelayMs(2, 0.5)).toBe(4250);

    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'tasks',
      docId: 'tsk_transient',
      action: 'upsert',
      payload: { id: 'tsk_transient', ownerId: 'userA', title: 'Flaky' },
      expectedVersion: 0,
      autoFlush: false,
    });

    remote.failNextOpWith = { code: 'unavailable', message: 'Backend temporarily unavailable' };
    await flushSyncQueue({ ownerUid: 'userA' });

    const failedItem = (await db.syncQueue.where('ownerId').equals('userA').toArray())[0];
    expect(failedItem.status).toBe('failed');
    expect(failedItem.errorCode).toBe('firestore_unavailable');
    expect(failedItem.retryCount).toBe(1);
    expect(failedItem.nextAttemptAt).toBeDefined();

    // Permanent error -> permanent_failed, skipped unless forced/retried
    remote.failNextOpWith = { code: 'permission-denied', message: 'Missing or insufficient permissions' };
    await flushSyncQueue({ force: true, ownerUid: 'userA' });

    const permItem = (await db.syncQueue.where('ownerId').equals('userA').toArray())[0];
    expect(permItem.status).toBe('permanent_failed');
    expect(permItem.errorCode).toBe('permission_denied');

    const callsBeforeSkip = remote.callLog.length;
    await flushSyncQueue({ ownerUid: 'userA' });
    expect(remote.callLog.length).toBe(callsBeforeSkip);

    await retryFailedSyncOperations('userA');
    expect(await db.syncQueue.where('ownerId').equals('userA').count()).toBe(0);
    expect(remote.docs.get('tasks/tsk_transient')).toMatchObject({ title: 'Flaky' });
  });

  it('detects version conflicts and supports accept_remote, keep_local, and merge resolution', async () => {
    remote.docs.set('tasks/tsk_c', {
      id: 'tsk_c',
      ownerId: 'userA',
      title: 'Cloud Title',
      notes: 'Remote reading notes',
      version: 3,
      updatedAt: '2026-12-09T02:00:00Z',
    });

    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'tasks',
      docId: 'tsk_c',
      action: 'upsert',
      payload: {
        id: 'tsk_c',
        ownerId: 'userA',
        title: 'Local Offline Title',
        notes: 'Offline notes',
        version: 2,
      },
      expectedVersion: 1,
      autoFlush: false,
    });

    await flushSyncQueue({ ownerUid: 'userA' });

    const conflicts = await db.syncConflicts.where('ownerId').equals('userA').toArray();
    expect(conflicts).toHaveLength(1);
    const conflict = conflicts[0];

    await resolveSyncConflict(conflict.id, 'merge');
    expect(await db.syncConflicts.count()).toBe(0);

    const localAfterMerge = await db.tasks.get('tsk_c');
    expect(localAfterMerge?.version).toBe(4);
    expect(localAfterMerge?.notes).toContain('Remote reading notes');
    expect(localAfterMerge?.notes).toContain('Offline notes');

    await flushSyncQueue({ force: true, ownerUid: 'userA' });
    expect(remote.docs.get('tasks/tsk_c')).toMatchObject({
      title: 'Local Offline Title',
      version: 4,
    });
  });

  it('preserves mid-flush edits on the same doc and secondary doc enqueues without dropping updates or raising self-conflicts', async () => {
    const taskV1: StudyTask = {
      id: 'tsk_race',
      ownerId: 'userA',
      subjectId: '',
      title: 'Draft v1',
      notes: '',
      kind: 'task',
      priority: 'medium',
      status: 'todo',
      dueDate: '2026-12-12',
      scheduledDate: '2026-12-12',
      estimatedMinutes: 25,
      recurrence: 'none',
      version: 1,
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    };
    await db.tasks.put(taskV1);
    await enqueueSyncOperation({
      ownerId: 'userA',
      collection: 'tasks',
      docId: 'tsk_race',
      action: 'upsert',
      payload: { ...taskV1 },
      expectedVersion: 0,
      autoFlush: false,
    });

    let triggeredMidFlush = false;
    remote.onBeforeCall = async (op) => {
      if (op === 'create:tasks/tsk_race' && !triggeredMidFlush) {
        triggeredMidFlush = true;
        // User edits the same task to v2 AND updates preferences while v1 is uploading
        const taskV2: StudyTask = {
          ...taskV1,
          title: 'Final v2',
          version: 2,
          updatedAt: '2026-12-10T00:01:00Z',
        };
        await db.tasks.put(taskV2);
        await enqueueSyncOperation({
          ownerId: 'userA',
          collection: 'tasks',
          docId: 'tsk_race',
          action: 'upsert',
          payload: { ...taskV2 },
          expectedVersion: 1,
          autoFlush: false,
        });
        await enqueueSyncOperation({
          ownerId: 'userA',
          collection: 'preferences',
          docId: 'userA',
          action: 'upsert',
          payload: { uid: 'userA', onboardingDone: true, version: 1 },
          expectedVersion: 0,
          autoFlush: false,
        });
      }
    };

    // Call flushSyncQueue concurrently too (mimics autoFlush + explicit flush)
    await Promise.all([
      flushSyncQueue({ ownerUid: 'userA' }),
      flushSyncQueue({ ownerUid: 'userA' }),
    ]);

    expect(triggeredMidFlush).toBe(true);
    expect(await db.syncConflicts.count()).toBe(0);
    expect(await db.syncQueue.where('ownerId').equals('userA').count()).toBe(0);
    expect(remote.docs.get('tasks/tsk_race')).toMatchObject({
      title: 'Final v2',
      version: 2,
    });
    expect(remote.docs.get('preferences/userA')).toMatchObject({
      uid: 'userA',
      onboardingDone: true,
    });
  });
});

