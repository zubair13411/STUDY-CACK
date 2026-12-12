# STUDY CAKE Privacy & Student Safeguards

- **Verified Ownership Across 13 Collections**: Firestore security rules enforce `request.auth.uid` ownership and `request.auth.token.email_verified == true` on every read, query, create, update, and delete operation, with global default-deny (`match /{document=**}`).
- **Cross-Account Local Isolation**: `StudyCakeDB_v2` isolates IndexedDB stores, pending sync queues, and quarantine buckets by `ownerId`. Signing out or switching accounts immediately purges in-memory store state and enforces owner checks before syncing queued mutations.
- **Private Wellbeing Isolation**: `wellbeingCheckins` and journal reflections are optional, excluded from academic scores, never sent in notification push payloads, and never published.
- **Non-Diagnostic Design**: Stress Studio and Wellbeing Check-In include transparent non-clinical notices and never diagnose medical or psychological conditions.
- **Under-18 Safeguards**: Accounts marked under-18 have zero public discovery, zero leaderboards, and zero manipulative streaks or AI assistants.
- **Portability & Permanent Deletion**: Students can export their full JSON archive or permanently delete Cloud Firestore + local IndexedDB + Firebase Auth account records inside Settings & Privacy.
