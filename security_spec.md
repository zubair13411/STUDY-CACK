# STUDY CAKE Firestore Security Specification

## 1. Data Invariants
1. All 11 collections (`users`, `subjects`, `tasks`, `focusSessions`, `wellbeingCheckins`, `habits`, `habitLogs`, `exams`, `revisionPlans`, `preferences`, `notificationSettings`) are strictly isolated by authenticated ownership (`uid` or `ownerId == request.auth.uid`) and require `request.auth.token.email_verified == true`.
2. `wellbeingCheckins` are strictly private to the owning student (`ownerId == request.auth.uid`) — no public or cross-user read access exists anywhere in the ruleset.
3. Relational references (`habitLogs.habitId`, `tasks.subjectId`, `focusSessions.subjectId`, `exams.subjectId`, `revisionPlans.subjectId`) cannot point to documents belonging to another user.
4. `createdAt` and `ownerId`/`uid` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.
5. No unbounded arrays or arbitrary shadow fields are permitted (`keys().hasAll(...) && keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).
6. Once a `focusSessions` record is persisted with terminal `outcome` (`completed` or `cancelled`), its outcome cannot be altered.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read on `users/{uid}`**: Request with `auth == null` reading `/users/student1`.
2. **Cross-user read on `wellbeingCheckins`**: Authenticated `student2` attempting `get` or `list` on `student1`'s wellbeing check-in.
3. **Unverified email write**: Authenticated user with `email_verified: false` creating a task in `/tasks`.
4. **Shadow field injection on `users`**: Creating `/users/student1` with extra `isAdmin: true` or `role: "admin"` field.
5. **Owner spoofing on `tasks`**: `student1` creating a task with `ownerId: "student2"`.
6. **Client timestamp forgery**: Creating a task with `createdAt` set to a client-supplied past timestamp instead of `request.time`.
7. **Immutable field mutation**: Updating `ownerId` or `createdAt` on an existing `/tasks/{taskId}` document.
8. **ID Poisoning**: Creating `/subjects/{1500_char_invalid_id}` containing spaces or exceeding 128 characters.
9. **Resource exhaustion string**: Creating `/wellbeingCheckins` with a 10,000-character `journalNote` (exceeds `maxLength: 1500`).
10. **Cross-user parent linking**: `student1` creating a `habitLog` referencing `habitId` owned by `student2`.
11. **Terminal state tampering**: Modifying `outcome` on a persisted `focusSessions` document from `cancelled` to `completed`.
12. **Unscoped collection list scraping**: Calling `list` on `/tasks` without `where('ownerId', '==', auth.uid)` filter.
