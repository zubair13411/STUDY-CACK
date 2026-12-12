import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { buildServerNotificationContent, type ServerLanguage } from './notificationTemplates.js';
import { normalizeServerTimezone, parseHHMMToMinutes } from './quietHours.js';

export interface NotificationSettingsSnapshot {
  deadlineReminders: boolean;
  focusReminders: boolean;
  breakReminders: boolean;
  revisionReminders: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  preferredReminderTime?: string;
  notificationLanguage?: ServerLanguage;
  timezone?: string;
}

export interface JobTriggerStorePort {
  getNotificationSettings(uid: string): Promise<NotificationSettingsSnapshot | null>;
  getUserLanguage(uid: string): Promise<ServerLanguage>;
  upsertNotificationJob(jobId: string, job: Record<string, unknown>): Promise<void>;
  cancelJobsForTarget(ownerId: string, targetCollection: string, targetDocId: string): Promise<number>;
}

function computeScheduledIso(dateKey: string, preferredHHMM: string | undefined, timezone: string): string {
  const tz = normalizeServerTimezone(timezone);
  const mins = parseHHMMToMinutes(preferredHHMM || '09:00');
  const [y, m, d] = dateKey.split('-').map(Number);
  // Build target local date in UTC approximation calibrated by Intl parts
  let candidate = new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1, Math.floor(mins / 60), mins % 60, 0));
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(candidate);
  const map: Record<string, string> = {};
  for (const p of parts) if (p.type !== 'literal') map[p.type] = p.value;
  const actualH = map.hour === '24' ? 0 : Number(map.hour || '0');
  const actualM = actualH * 60 + Number(map.minute || '0');
  const dayDelta =
    (Date.UTC(y || 1970, (m || 1) - 1, d || 1) -
      Date.UTC(Number(map.year || 1970), Number(map.month || 1) - 1, Number(map.day || 1))) /
    60000;
  candidate = new Date(candidate.getTime() + (dayDelta + (mins - actualM)) * 60 * 1000);
  return candidate.toISOString();
}

export async function handleTaskDocumentChange(opts: {
  taskId: string;
  afterData: Record<string, unknown> | null;
  store: JobTriggerStorePort;
  nowIso?: string;
}): Promise<void> {
  const { taskId, afterData, store } = opts;
  const nowIso = opts.nowIso ?? new Date().toISOString();

  if (!afterData) {
    return;
  }

  const ownerId = String(afterData.ownerId ?? '');
  if (!ownerId) return;

  if (afterData.status === 'completed') {
    await store.cancelJobsForTarget(ownerId, 'tasks', taskId);
    return;
  }

  const settings = await store.getNotificationSettings(ownerId);
  if (settings && !settings.deadlineReminders) {
    await store.cancelJobsForTarget(ownerId, 'tasks', taskId);
    return;
  }

  const lang = settings?.notificationLanguage ?? (await store.getUserLanguage(ownerId));
  const timezone = normalizeServerTimezone(settings?.timezone);
  const dueDate = String(afterData.dueDate ?? nowIso.slice(0, 10));
  const dedupKey = `${ownerId}:deadline:${taskId}:${dueDate}`.replace(/[^a-zA-Z0-9_:-]/g, '_');
  const jobId = `job_task_${taskId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const content = buildServerNotificationContent({
    category: 'deadline',
    language: lang,
    itemTitle: String(afterData.title ?? ''),
    dueDate,
  });

  await store.upsertNotificationJob(jobId, {
    id: jobId,
    ownerId,
    category: 'deadline',
    targetCollection: 'tasks',
    targetDocId: taskId,
    dedupKey,
    scheduledForIso: computeScheduledIso(dueDate, settings?.preferredReminderTime, timezone),
    timezone,
    status: 'pending',
    attempts: 0,
    title: content.title,
    body: content.body,
    route: content.route,
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

export async function handleRevisionPlanDocumentChange(opts: {
  planId: string;
  afterData: Record<string, unknown> | null;
  store: JobTriggerStorePort;
  nowIso?: string;
}): Promise<void> {
  const { planId, afterData, store } = opts;
  const nowIso = opts.nowIso ?? new Date().toISOString();
  if (!afterData) return;

  const ownerId = String(afterData.ownerId ?? '');
  if (!ownerId) return;

  const settings = await store.getNotificationSettings(ownerId);
  if (settings && !settings.revisionReminders) {
    await store.cancelJobsForTarget(ownerId, 'revisionPlans', planId);
    return;
  }

  const lang = settings?.notificationLanguage ?? (await store.getUserLanguage(ownerId));
  const timezone = normalizeServerTimezone(settings?.timezone);
  const nextReviewDate = String(afterData.nextReviewDate ?? nowIso.slice(0, 10));
  const dedupKey = `${ownerId}:revision:${planId}:${nextReviewDate}`.replace(/[^a-zA-Z0-9_:-]/g, '_');
  const jobId = `job_rev_${planId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const content = buildServerNotificationContent({
    category: 'revision',
    language: lang,
    itemTitle: String(afterData.topic ?? ''),
  });

  await store.upsertNotificationJob(jobId, {
    id: jobId,
    ownerId,
    category: 'revision',
    targetCollection: 'revisionPlans',
    targetDocId: planId,
    dedupKey,
    scheduledForIso: computeScheduledIso(nextReviewDate, settings?.preferredReminderTime, timezone),
    timezone,
    status: 'pending',
    attempts: 0,
    title: content.title,
    body: content.body,
    route: content.route,
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

const DATABASE_ID = process.env.STUDY_CAKE_DATABASE_ID || 'ai-studio-61ce3683-3499-4551-93e9-08f1bd742583';

function getDb() {
  if (getApps().length === 0) {
    initializeApp();
  }
  return getFirestore(DATABASE_ID);
}

function createFirestoreTriggerStore(): JobTriggerStorePort {
  const db = getDb();
  return {
    async getNotificationSettings(uid) {
      const snap = await db.collection('notificationSettings').doc(uid).get();
      return snap.exists ? (snap.data() as NotificationSettingsSnapshot) : null;
    },
    async getUserLanguage(uid) {
      const snap = await db.collection('preferences').doc(uid).get();
      return snap.exists && snap.data()?.language === 'bn' ? 'bn' : 'en';
    },
    async upsertNotificationJob(jobId, job) {
      const ref = db.collection('notificationJobs').doc(jobId);
      const existing = await ref.get();
      if (existing.exists && existing.data()?.dedupKey === job.dedupKey && existing.data()?.status === 'sent') {
        return; // Do not re-queue an already sent notification for the exact same dedupKey
      }
      await ref.set(
        {
          ...job,
          createdAt: existing.exists ? existing.data()?.createdAt : job.createdAt,
        },
        { merge: true }
      );
    },
    async cancelJobsForTarget(ownerId, targetCollection, targetDocId) {
      const snap = await db
        .collection('notificationJobs')
        .where('ownerId', '==', ownerId)
        .where('targetCollection', '==', targetCollection)
        .where('targetDocId', '==', targetDocId)
        .get();
      let cancelled = 0;
      for (const docSnap of snap.docs) {
        const status = docSnap.data()?.status;
        if (status === 'pending' || status === 'deferred_quiet_hours') {
          await docSnap.ref.update({
            status: 'cancelled',
            updatedAt: new Date().toISOString(),
          });
          cancelled += 1;
        }
      }
      return cancelled;
    },
  };
}

export const onTaskWritten = onDocumentWritten(
  {
    document: 'tasks/{taskId}',
    database: DATABASE_ID,
  },
  async (event) => {
    const store = createFirestoreTriggerStore();
    const afterData = event.data?.after.exists ? (event.data.after.data() as Record<string, unknown>) : null;
    const beforeData = event.data?.before.exists ? (event.data.before.data() as Record<string, unknown>) : null;

    if (!afterData && beforeData?.ownerId) {
      await store.cancelJobsForTarget(String(beforeData.ownerId), 'tasks', event.params.taskId);
      return;
    }

    await handleTaskDocumentChange({
      taskId: event.params.taskId,
      afterData,
      store,
    });
  }
);

export const onRevisionPlanWritten = onDocumentWritten(
  {
    document: 'revisionPlans/{planId}',
    database: DATABASE_ID,
  },
  async (event) => {
    const store = createFirestoreTriggerStore();
    const afterData = event.data?.after.exists ? (event.data.after.data() as Record<string, unknown>) : null;
    const beforeData = event.data?.before.exists ? (event.data.before.data() as Record<string, unknown>) : null;

    if (!afterData && beforeData?.ownerId) {
      await store.cancelJobsForTarget(String(beforeData.ownerId), 'revisionPlans', event.params.planId);
      return;
    }

    await handleRevisionPlanDocumentChange({
      planId: event.params.planId,
      afterData,
      store,
    });
  }
);
