# STUDY CAKE Database & Synchronization

All 13 Cloud Firestore collections are modeled in `firebase-blueprint.json`, protected in `firestore.rules` (and mirrored identically in `firebase/firestore.rules`), and persisted offline in Dexie v2 (`StudyCakeDB_v2`):

1. `users/{userId}` — Private account profile
2. `subjects/{subjectId}` — Student courses & weekly targets
3. `tasks/{taskId}` — Academic tasks, assignments, deadlines, recurrences
4. `focusSessions/{sessionId}` — Immutable timestamped focus & break logs (`allow update: if false`)
5. `wellbeingCheckins/{checkinId}` — Optional private reflections (isolated per owner)
6. `habits/{habitId}` & `habitLogs/{logId}` — Non-punitive habits and daily logs
7. `exams/{examId}` & `revisionPlans/{planId}` — Exam countdowns and spaced repetition schedules
8. `preferences/{userId}` & `notificationSettings/{userId}` — Localization (`en`/`bn`), theme, timezone, and quiet hours
9. `notificationDevices/{deviceId}` — Per-device Web Push / Android notification tokens & capabilities
10. `notificationJobs/{jobId}` — Server-written notification deduplication audit records (read-only to owner; client writes blocked by rule)

## Composite Indexes
`firestore.indexes.json` indexes owner-scoped queries ordered by `updatedAt` or `dateKey` plus `notificationJobs` queries used by scheduled dispatchers.

## Conflict Detection & Resolution
Every synced entity tracks `version` and `expectedVersion`. When a remote update increments `version > expectedVersion`, `syncEngine.ts` captures a `SyncConflict` containing local baseline, local draft, and remote snapshot so students explicitly choose **Keep Mine**, **Merge Both**, or **Accept Cloud**.
