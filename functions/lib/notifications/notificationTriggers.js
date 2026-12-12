"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onRevisionPlanWritten = exports.onTaskWritten = void 0;
exports.handleTaskDocumentChange = handleTaskDocumentChange;
exports.handleRevisionPlanDocumentChange = handleRevisionPlanDocumentChange;
const firestore_1 = require("firebase-functions/v2/firestore");
const app_1 = require("firebase-admin/app");
const firestore_2 = require("firebase-admin/firestore");
const notificationTemplates_js_1 = require("./notificationTemplates.js");
const quietHours_js_1 = require("./quietHours.js");
function computeScheduledIso(dateKey, preferredHHMM, timezone) {
    const tz = (0, quietHours_js_1.normalizeServerTimezone)(timezone);
    const mins = (0, quietHours_js_1.parseHHMMToMinutes)(preferredHHMM || '09:00');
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
    const map = {};
    for (const p of parts)
        if (p.type !== 'literal')
            map[p.type] = p.value;
    const actualH = map.hour === '24' ? 0 : Number(map.hour || '0');
    const actualM = actualH * 60 + Number(map.minute || '0');
    const dayDelta = (Date.UTC(y || 1970, (m || 1) - 1, d || 1) -
        Date.UTC(Number(map.year || 1970), Number(map.month || 1) - 1, Number(map.day || 1))) /
        60000;
    candidate = new Date(candidate.getTime() + (dayDelta + (mins - actualM)) * 60 * 1000);
    return candidate.toISOString();
}
async function handleTaskDocumentChange(opts) {
    const { taskId, afterData, store } = opts;
    const nowIso = opts.nowIso ?? new Date().toISOString();
    if (!afterData) {
        return;
    }
    const ownerId = String(afterData.ownerId ?? '');
    if (!ownerId)
        return;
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
    const timezone = (0, quietHours_js_1.normalizeServerTimezone)(settings?.timezone);
    const dueDate = String(afterData.dueDate ?? nowIso.slice(0, 10));
    const dedupKey = `${ownerId}:deadline:${taskId}:${dueDate}`.replace(/[^a-zA-Z0-9_:-]/g, '_');
    const jobId = `job_task_${taskId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    const content = (0, notificationTemplates_js_1.buildServerNotificationContent)({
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
async function handleRevisionPlanDocumentChange(opts) {
    const { planId, afterData, store } = opts;
    const nowIso = opts.nowIso ?? new Date().toISOString();
    if (!afterData)
        return;
    const ownerId = String(afterData.ownerId ?? '');
    if (!ownerId)
        return;
    const settings = await store.getNotificationSettings(ownerId);
    if (settings && !settings.revisionReminders) {
        await store.cancelJobsForTarget(ownerId, 'revisionPlans', planId);
        return;
    }
    const lang = settings?.notificationLanguage ?? (await store.getUserLanguage(ownerId));
    const timezone = (0, quietHours_js_1.normalizeServerTimezone)(settings?.timezone);
    const nextReviewDate = String(afterData.nextReviewDate ?? nowIso.slice(0, 10));
    const dedupKey = `${ownerId}:revision:${planId}:${nextReviewDate}`.replace(/[^a-zA-Z0-9_:-]/g, '_');
    const jobId = `job_rev_${planId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    const content = (0, notificationTemplates_js_1.buildServerNotificationContent)({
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
    if ((0, app_1.getApps)().length === 0) {
        (0, app_1.initializeApp)();
    }
    return (0, firestore_2.getFirestore)(DATABASE_ID);
}
function createFirestoreTriggerStore() {
    const db = getDb();
    return {
        async getNotificationSettings(uid) {
            const snap = await db.collection('notificationSettings').doc(uid).get();
            return snap.exists ? snap.data() : null;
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
            await ref.set({
                ...job,
                createdAt: existing.exists ? existing.data()?.createdAt : job.createdAt,
            }, { merge: true });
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
exports.onTaskWritten = (0, firestore_1.onDocumentWritten)({
    document: 'tasks/{taskId}',
    database: DATABASE_ID,
}, async (event) => {
    const store = createFirestoreTriggerStore();
    const afterData = event.data?.after.exists ? event.data.after.data() : null;
    const beforeData = event.data?.before.exists ? event.data.before.data() : null;
    if (!afterData && beforeData?.ownerId) {
        await store.cancelJobsForTarget(String(beforeData.ownerId), 'tasks', event.params.taskId);
        return;
    }
    await handleTaskDocumentChange({
        taskId: event.params.taskId,
        afterData,
        store,
    });
});
exports.onRevisionPlanWritten = (0, firestore_1.onDocumentWritten)({
    document: 'revisionPlans/{planId}',
    database: DATABASE_ID,
}, async (event) => {
    const store = createFirestoreTriggerStore();
    const afterData = event.data?.after.exists ? event.data.after.data() : null;
    const beforeData = event.data?.before.exists ? event.data.before.data() : null;
    if (!afterData && beforeData?.ownerId) {
        await store.cancelJobsForTarget(String(beforeData.ownerId), 'revisionPlans', event.params.planId);
        return;
    }
    await handleRevisionPlanDocumentChange({
        planId: event.params.planId,
        afterData,
        store,
    });
});
//# sourceMappingURL=notificationTriggers.js.map