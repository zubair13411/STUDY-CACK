"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dispatchPendingNotifications = void 0;
exports.executeNotificationDispatchBatch = executeNotificationDispatchBatch;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const messaging_1 = require("firebase-admin/messaging");
const notificationDelivery_js_1 = require("./notificationDelivery.js");
const quietHours_js_1 = require("./quietHours.js");
async function executeNotificationDispatchBatch(deps) {
    const now = deps.now ?? new Date();
    const nowIso = now.toISOString();
    const dueJobs = await deps.store.listDueJobs(nowIso, deps.maxJobs ?? 50);
    const summary = {
        scanned: dueJobs.length,
        sent: 0,
        deferredQuietHours: 0,
        cancelled: 0,
        failed: 0,
    };
    for (const job of dueJobs) {
        const claimed = await deps.store.claimJobForProcessing(job.id);
        if (!claimed)
            continue;
        const alreadySent = await deps.store.wasDedupKeyAlreadySent(job.dedupKey, job.id);
        if (alreadySent) {
            await deps.store.updateJobState(job.id, { status: 'cancelled', updatedAt: new Date().toISOString() });
            summary.cancelled += 1;
            continue;
        }
        const stillEligible = await deps.store.isTargetStillEligible(job);
        if (!stillEligible) {
            await deps.store.updateJobState(job.id, { status: 'cancelled', updatedAt: new Date().toISOString() });
            summary.cancelled += 1;
            continue;
        }
        const settings = await deps.store.getNotificationSettings(job.ownerId);
        if (settings) {
            const catEnabled = (job.category === 'deadline' && settings.deadlineReminders) ||
                (job.category === 'focus' && settings.focusReminders) ||
                (job.category === 'break' && settings.breakReminders) ||
                (job.category === 'revision' && settings.revisionReminders) ||
                (job.category === 'routine' && settings.focusReminders) ||
                job.category === 'test';
            if (!catEnabled) {
                await deps.store.updateJobState(job.id, { status: 'cancelled', updatedAt: new Date().toISOString() });
                summary.cancelled += 1;
                continue;
            }
            const tz = (0, quietHours_js_1.normalizeServerTimezone)(settings.timezone ?? job.timezone);
            if ((0, quietHours_js_1.isServerTimestampInQuietHours)(now, settings.quietStart, settings.quietEnd, settings.quietHoursEnabled, tz)) {
                const nextIso = (0, quietHours_js_1.computeDeferredDeliveryIso)(now, settings.quietStart, settings.quietEnd, true, tz);
                await deps.store.updateJobState(job.id, {
                    status: 'deferred_quiet_hours',
                    scheduledForIso: nextIso,
                    updatedAt: new Date().toISOString(),
                });
                summary.deferredQuietHours += 1;
                continue;
            }
        }
        const devices = await deps.store.listActiveDevices(job.ownerId);
        const delivery = await (0, notificationDelivery_js_1.deliverNotificationToDevices)({
            devices,
            title: job.title,
            body: job.body,
            route: job.route,
            category: job.category,
            dedupKey: job.dedupKey,
            sender: deps.sender,
            cleanupStore: { deactivateDevice: deps.store.deactivateDevice },
        });
        if (delivery.deliveredCount > 0) {
            await deps.store.updateJobState(job.id, {
                status: 'sent',
                attempts: job.attempts + 1,
                updatedAt: new Date().toISOString(),
            });
            summary.sent += 1;
        }
        else {
            await deps.store.updateJobState(job.id, {
                status: 'failed',
                attempts: job.attempts + 1,
                lastError: delivery.lastError ?? 'No active targets delivered',
                updatedAt: new Date().toISOString(),
            });
            summary.failed += 1;
        }
    }
    return summary;
}
const DATABASE_ID = process.env.STUDY_CAKE_DATABASE_ID || 'ai-studio-61ce3683-3499-4551-93e9-08f1bd742583';
function ensureAdmin() {
    if ((0, app_1.getApps)().length === 0) {
        (0, app_1.initializeApp)();
    }
}
exports.dispatchPendingNotifications = (0, scheduler_1.onSchedule)('every 5 minutes', async () => {
    ensureAdmin();
    const db = (0, firestore_1.getFirestore)(DATABASE_ID);
    const messaging = (0, messaging_1.getMessaging)();
    const store = {
        async listDueJobs(nowIso, maxJobs) {
            const [pendingSnap, deferredSnap] = await Promise.all([
                db
                    .collection('notificationJobs')
                    .where('status', '==', 'pending')
                    .where('scheduledForIso', '<=', nowIso)
                    .limit(maxJobs)
                    .get(),
                db
                    .collection('notificationJobs')
                    .where('status', '==', 'deferred_quiet_hours')
                    .where('scheduledForIso', '<=', nowIso)
                    .limit(maxJobs)
                    .get(),
            ]);
            const docs = [...pendingSnap.docs, ...deferredSnap.docs].slice(0, maxJobs);
            return docs.map((d) => ({ ...d.data(), id: d.id }));
        },
        async claimJobForProcessing(jobId) {
            const ref = db.collection('notificationJobs').doc(jobId);
            return db.runTransaction(async (tx) => {
                const snap = await tx.get(ref);
                if (!snap.exists)
                    return false;
                const st = snap.data()?.status;
                if (st !== 'pending' && st !== 'deferred_quiet_hours')
                    return false;
                tx.update(ref, { status: 'processing', updatedAt: new Date().toISOString() });
                return true;
            });
        },
        async wasDedupKeyAlreadySent(dedupKey, currentJobId) {
            const snap = await db
                .collection('notificationJobs')
                .where('dedupKey', '==', dedupKey)
                .where('status', '==', 'sent')
                .limit(2)
                .get();
            return snap.docs.some((d) => d.id !== currentJobId);
        },
        async isTargetStillEligible(job) {
            if (!job.targetCollection || !job.targetDocId)
                return true;
            const snap = await db.collection(job.targetCollection).doc(job.targetDocId).get();
            if (!snap.exists)
                return false;
            if (job.targetCollection === 'tasks' && snap.data()?.status === 'completed') {
                return false;
            }
            return true;
        },
        async getNotificationSettings(uid) {
            const snap = await db.collection('notificationSettings').doc(uid).get();
            return snap.exists ? snap.data() : null;
        },
        async listActiveDevices(uid) {
            const snap = await db
                .collection('notificationDevices')
                .where('ownerId', '==', uid)
                .where('active', '==', true)
                .get();
            return snap.docs.map((d) => {
                const data = d.data();
                return {
                    deviceId: d.id,
                    token: String(data.token ?? ''),
                    platform: data.platform === 'android' ? 'android' : 'web',
                };
            });
        },
        async deactivateDevice(deviceId) {
            await db.collection('notificationDevices').doc(deviceId).set({
                active: false,
                token: '',
                updatedAt: new Date().toISOString(),
            }, { merge: true });
        },
        async updateJobState(jobId, patch) {
            await db.collection('notificationJobs').doc(jobId).update(patch);
        },
    };
    const sender = {
        async sendMulticast(input) {
            const res = await messaging.sendEachForMulticast({
                tokens: input.tokens,
                notification: { title: input.title, body: input.body },
                data: input.data,
                android: {
                    notification: { channelId: input.androidChannelId },
                },
                webpush: {
                    notification: {
                        icon: '/pwa-192x192.png',
                        badge: '/pwa-192x192.png',
                    },
                    fcmOptions: {
                        link: input.data.route || '/app/notifications',
                    },
                },
            });
            return {
                successCount: res.successCount,
                failureCount: res.failureCount,
                responses: res.responses.map((r) => ({
                    success: r.success,
                    errorCode: r.error?.code,
                    errorMessage: r.error?.message,
                })),
            };
        },
    };
    await executeNotificationDispatchBatch({ store, sender });
});
//# sourceMappingURL=notificationScheduler.js.map