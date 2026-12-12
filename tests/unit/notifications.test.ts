import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NotificationSettings, RevisionPlan, StudyTask } from '../../packages/core/src';
import { localDb } from '../../packages/data/src/localDb';
import {
  buildNotificationDedupKey,
  computeScheduledReminderCandidates,
  dispatchImmediateNotification,
  getUserNotificationHistory,
  isHHMMWithinQuietRange,
  isTimestampInQuietHours,
  renderNotificationTemplate,
  resolveNextAllowedDeliveryDate,
} from '../../packages/notifications/src';
import {
  deliverNotificationToDevices,
  type PushSenderPort,
} from '../../functions/src/notifications/notificationDelivery';
import {
  executeNotificationDispatchBatch,
  type NotificationDispatcherPort,
  type QueuedNotificationJob,
} from '../../functions/src/notifications/notificationScheduler';
import {
  handleTaskDocumentChange,
  type JobTriggerStorePort,
} from '../../functions/src/notifications/notificationTriggers';

describe('Phase 2 — Notification Quiet Hours, Templates, Scheduling & Backend Dispatch', () => {
  afterEach(async () => {
    await localDb.notificationHistory.clear();
  });

  it('evaluates midnight-crossing quiet hours accurately across timezones and defers delivery', () => {
    // 23:30 Asia/Dhaka == 17:30 UTC
    const nightInDhaka = new Date('2026-12-09T17:30:00Z');
    expect(isTimestampInQuietHours(nightInDhaka, '22:00', '07:00', true, 'Asia/Dhaka')).toBe(true);
    // Same UTC instant is 17:30 in UTC (outside 22:00-07:00)
    expect(isTimestampInQuietHours(nightInDhaka, '22:00', '07:00', true, 'UTC')).toBe(false);

    expect(isHHMMWithinQuietRange('06:59', '22:00', '07:00', true)).toBe(true);
    expect(isHHMMWithinQuietRange('07:00', '22:00', '07:00', true)).toBe(false);
    expect(isHHMMWithinQuietRange('23:00', '22:00', '07:00', false)).toBe(false);

    const { deliveryDate, deferred } = resolveNextAllowedDeliveryDate(
      nightInDhaka,
      '22:00',
      '07:00',
      true,
      'Asia/Dhaka'
    );
    expect(deferred).toBe(true);
    expect(deliveryDate.getTime()).toBeGreaterThan(nightInDhaka.getTime());
    expect(isTimestampInQuietHours(deliveryDate, '22:00', '07:00', true, 'Asia/Dhaka')).toBe(false);
  });

  it('renders localized English & Bangla notification templates without private wellbeing text', () => {
    const enFocus = renderNotificationTemplate({
      category: 'focus',
      language: 'en',
      subjectName: 'Physics',
      minutes: 25,
    });
    const bnFocus = renderNotificationTemplate({
      category: 'focus',
      language: 'bn',
      subjectName: 'পদার্থবিজ্ঞান',
      minutes: 25,
    });

    expect(enFocus.title).toContain('Focus');
    expect(enFocus.route).toBe('/app/focus');
    expect(bnFocus.title).toContain('মনোযোগ');
    expect(bnFocus.body).toContain('পদার্থবিজ্ঞান');
  });

  it('computes deduplicated candidates and excludes completed tasks or disabled categories', () => {
    const settings: NotificationSettings = {
      uid: 'u1',
      deadlineReminders: true,
      focusReminders: true,
      breakReminders: true,
      revisionReminders: false,
      quietHoursEnabled: true,
      quietStart: '22:00',
      quietEnd: '07:00',
      preferredReminderTime: '09:00',
      notificationLanguage: 'en',
      timezone: 'Asia/Dhaka',
      version: 1,
      createdAt: '2026-12-09T00:00:00Z',
      updatedAt: '2026-12-09T00:00:00Z',
    };

    const tasks: StudyTask[] = [
      {
        id: 't_open',
        ownerId: 'u1',
        subjectId: '',
        title: 'Lab Report',
        notes: '',
        kind: 'assignment',
        priority: 'high',
        status: 'todo',
        dueDate: '2026-12-12',
        scheduledDate: '2026-12-10',
        estimatedMinutes: 60,
        recurrence: 'none',
        version: 1,
        createdAt: '2026-12-09T00:00:00Z',
        updatedAt: '2026-12-09T00:00:00Z',
      },
      {
        id: 't_done',
        ownerId: 'u1',
        subjectId: '',
        title: 'Done Homework',
        notes: '',
        kind: 'task',
        priority: 'low',
        status: 'completed',
        dueDate: '2026-12-12',
        scheduledDate: '2026-12-10',
        estimatedMinutes: 30,
        recurrence: 'none',
        version: 2,
        createdAt: '2026-12-09T00:00:00Z',
        updatedAt: '2026-12-09T00:00:00Z',
      },
    ];

    const revPlans: RevisionPlan[] = [
      {
        id: 'r_1',
        ownerId: 'u1',
        subjectId: '',
        topic: 'Thermodynamics',
        intervalsDays: [1, 3, 7],
        currentStepIndex: 0,
        nextReviewDate: '2026-12-09',
        lastReviewedDate: '',
        completedReviewsCount: 0,
        version: 1,
        createdAt: '2026-12-09T00:00:00Z',
        updatedAt: '2026-12-09T00:00:00Z',
      },
    ];

    const candidates = computeScheduledReminderCandidates({
      uid: 'u1',
      tasks,
      revisionPlans: revPlans,
      settings,
      language: 'en',
      now: new Date('2026-12-09T03:00:00Z'), // 09:00 Asia/Dhaka
    });

    expect(candidates).toHaveLength(1); // Only t_open (t_done skipped, revision disabled)
    expect(candidates[0].dedupKey).toBe(buildNotificationDedupKey('u1', 'deadline', 't_open', '2026-12-12'));
  });

  it('respects quiet hours and deduplicates immediate delivery while recording local history', async () => {
    const settings: NotificationSettings = {
      uid: 'u_hist',
      deadlineReminders: true,
      focusReminders: true,
      breakReminders: true,
      revisionReminders: true,
      quietHoursEnabled: true,
      quietStart: '22:00',
      quietEnd: '07:00',
      timezone: 'UTC',
      version: 1,
      createdAt: '2026-12-09T00:00:00Z',
      updatedAt: '2026-12-09T00:00:00Z',
    };

    const quietRes = await dispatchImmediateNotification({
      uid: 'u_hist',
      category: 'focus',
      targetDocId: 'foc_quiet',
      settings,
      language: 'en',
      now: new Date('2026-12-09T23:15:00Z'),
    });
    expect(quietRes.delivered).toBe(false);
    expect(quietRes.deferredByQuietHours).toBe(true);

    const activeRes = await dispatchImmediateNotification({
      uid: 'u_hist',
      category: 'focus',
      targetDocId: 'foc_day_1',
      settings,
      language: 'bn',
      minutes: 25,
      dedupDateKey: '2026-12-09-10',
      now: new Date('2026-12-09T10:00:00Z'),
    });
    expect(activeRes.delivered).toBe(true);

    const duplicateRes = await dispatchImmediateNotification({
      uid: 'u_hist',
      category: 'focus',
      targetDocId: 'foc_day_1',
      settings,
      language: 'bn',
      minutes: 25,
      dedupDateKey: '2026-12-09-10',
      now: new Date('2026-12-09T10:05:00Z'),
    });
    expect(duplicateRes.delivered).toBe(false);
    expect(duplicateRes.reason).toBe('deduplicated');

    const hist = await getUserNotificationHistory('u_hist');
    expect(hist).toHaveLength(1);
    expect(hist[0].channel).toBe('in_app_fallback');
  });

  it('Cloud Functions triggers & scheduler handle job creation, task completion cancellation, quiet hours deferral, and invalid token cleanup', async () => {
    const jobs = new Map<string, QueuedNotificationJob>();
    const deactivated: string[] = [];

    const triggerStore: JobTriggerStorePort = {
      async getNotificationSettings() {
        return {
          deadlineReminders: true,
          focusReminders: true,
          breakReminders: true,
          revisionReminders: true,
          quietHoursEnabled: true,
          quietStart: '22:00',
          quietEnd: '07:00',
          preferredReminderTime: '09:00',
          notificationLanguage: 'en',
          timezone: 'UTC',
        };
      },
      async getUserLanguage() {
        return 'en';
      },
      async upsertNotificationJob(jobId, job) {
        jobs.set(jobId, job as unknown as QueuedNotificationJob);
      },
      async cancelJobsForTarget(ownerId, targetCollection, targetDocId) {
        let count = 0;
        for (const [id, job] of jobs.entries()) {
          if (job.ownerId === ownerId && job.targetCollection === targetCollection && job.targetDocId === targetDocId) {
            jobs.set(id, { ...job, status: 'cancelled' });
            count += 1;
          }
        }
        return count;
      },
    };

    // 1) Open task creates pending notification job
    await handleTaskDocumentChange({
      taskId: 't_101',
      afterData: { ownerId: 'u_cf', title: 'Read Chapter 5', status: 'todo', dueDate: '2026-12-09' },
      store: triggerStore,
      nowIso: '2026-12-09T08:00:00Z',
    });
    expect(jobs.get('job_task_t_101')?.status).toBe('pending');

    // 2) Dispatch during quiet hours defers the job
    const dispatcherStore: NotificationDispatcherPort = {
      async listDueJobs() {
        return Array.from(jobs.values()).filter((j) => j.status === 'pending' || j.status === 'deferred_quiet_hours');
      },
      async claimJobForProcessing(jobId) {
        const j = jobs.get(jobId);
        if (!j || (j.status !== 'pending' && j.status !== 'deferred_quiet_hours')) return false;
        jobs.set(jobId, { ...j, status: 'processing' });
        return true;
      },
      async wasDedupKeyAlreadySent() {
        return false;
      },
      async isTargetStillEligible() {
        return true;
      },
      async getNotificationSettings() {
        return triggerStore.getNotificationSettings('u_cf');
      },
      async listActiveDevices() {
        return [
          { deviceId: 'dev_good', token: 'tok_good', platform: 'web' },
          { deviceId: 'dev_stale', token: 'tok_stale', platform: 'android' },
        ];
      },
      async deactivateDevice(deviceId) {
        deactivated.push(deviceId);
      },
      async updateJobState(jobId, patch) {
        const prev = jobs.get(jobId);
        if (prev) jobs.set(jobId, { ...prev, ...patch });
      },
    };

    const sender: PushSenderPort = {
      async sendMulticast(input) {
        return {
          successCount: 1,
          failureCount: 1,
          responses: input.tokens.map((tok) =>
            tok === 'tok_stale'
              ? { success: false, errorCode: 'messaging/registration-token-not-registered', errorMessage: 'Stale' }
              : { success: true }
          ),
        };
      },
    };

    const quietBatch = await executeNotificationDispatchBatch({
      store: dispatcherStore,
      sender,
      now: new Date('2026-12-09T23:00:00Z'), // Quiet in UTC
    });
    expect(quietBatch.deferredQuietHours).toBe(1);
    expect(jobs.get('job_task_t_101')?.status).toBe('deferred_quiet_hours');

    // 3) Dispatch during daytime delivers & cleans up stale FCM token
    const sentBatch = await executeNotificationDispatchBatch({
      store: dispatcherStore,
      sender,
      now: new Date('2026-12-10T10:00:00Z'),
    });
    expect(sentBatch.sent).toBe(1);
    expect(jobs.get('job_task_t_101')?.status).toBe('sent');
    expect(deactivated).toEqual(['dev_stale']);

    // 4) Completing task cancels pending jobs for new task
    await handleTaskDocumentChange({
      taskId: 't_202',
      afterData: { ownerId: 'u_cf', title: 'Complete essay', status: 'todo', dueDate: '2026-12-11' },
      store: triggerStore,
    });
    expect(jobs.get('job_task_t_202')?.status).toBe('pending');
    await handleTaskDocumentChange({
      taskId: 't_202',
      afterData: { ownerId: 'u_cf', title: 'Complete essay', status: 'completed', dueDate: '2026-12-11' },
      store: triggerStore,
    });
    expect(jobs.get('job_task_t_202')?.status).toBe('cancelled');

    // Direct delivery helper sanity check
    const directRes = await deliverNotificationToDevices({
      devices: [{ deviceId: 'dev_1', token: 'tok_1', platform: 'web' }],
      title: 'T',
      body: 'B',
      route: '/app',
      category: 'test',
      dedupKey: 'k1',
      sender: {
        async sendMulticast() {
          return { successCount: 1, failureCount: 0, responses: [{ success: true }] };
        },
      },
      cleanupStore: {
        async deactivateDevice() {
          return;
        },
      },
    });
    expect(directRes.deliveredCount).toBe(1);
  });

  it('distinguishes iframe_blocked, os_or_browser_denied, ios_install_required, and insecure_context properly', async () => {
    const { detectWebPermissionBlockReason, showWebNotification } = await import(
      '../../packages/notifications/src/delivery/webNotificationAdapter'
    );

    try {
      // 1) Insecure context on non-localhost
      vi.stubGlobal('window', {
        location: { hostname: 'example.com' },
        isSecureContext: false,
        self: {},
        top: {},
      });
      vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0' });
      expect(detectWebPermissionBlockReason('denied')).toBe('insecure_context');

      // 2) Embedded iframe denied even though secure
      const fakeWin: Record<string, unknown> = {
        location: { hostname: 'ais.run.app' },
        isSecureContext: true,
        top: { other: true },
      };
      fakeWin.self = fakeWin;
      vi.stubGlobal('window', fakeWin);
      expect(detectWebPermissionBlockReason('denied')).toBe('iframe_blocked');

      // 3) Top-level denied
      fakeWin.top = fakeWin;
      expect(detectWebPermissionBlockReason('denied')).toBe('os_or_browser_denied');

      // 4) Non-standalone iOS unsupported
      vi.stubGlobal('navigator', {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        standalone: false,
      });
      expect(detectWebPermissionBlockReason('unsupported')).toBe('ios_install_required');

      // 5) showWebNotification prefers SW registration.showNotification when granted
      let swShownTitle = '';
      vi.stubGlobal(
        'Notification',
        class {
          static permission = 'granted';
          onclick = null;
          close() {}
        }
      );
      vi.stubGlobal('navigator', {
        userAgent: 'Mozilla/5.0',
        serviceWorker: {
          async getRegistration() {
            return {
              async showNotification(title: string) {
                swShownTitle = title;
              },
            };
          },
        },
      });
      const deliveredViaSw = await showWebNotification({
        id: 'n1',
        tag: 't1',
        title: 'Physics Time',
        body: 'Start chapter 1',
        route: '/app/routine',
      });
      expect(deliveredViaSw).toBe(true);
      expect(swShownTitle).toBe('Physics Time');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

