# Offline Synchronization Architecture (`packages/data`)

STUDY CAKE treats local IndexedDB (`StudyCakeDB_v2`) as the immediate scratchpad and Cloud Firestore as the authoritative multi-device store for verified accounts.

## Key Mechanisms
- **Dexie Schema v2 Migration & Quarantine (`localDb.ts`)**: Upgrades legacy `v1` records, attaches strict `ownerId` / `entityType` / `operationId` / `nextAttemptAt` metadata, and quarantines corrupted or owner-mismatched queue entries rather than allowing silent cross-account sync.
- **Sync Transport & Idempotent `syncLedger`**: `syncEngine.ts` uses an injectable `SyncTransportAdapter` (defaulting to Cloud Firestore) and records deterministic `operationId` entries in `syncLedger` so network replays after reconnect never duplicate or corrupt mutations.
- **Failure Classification & Exponential Backoff**: Errors classify into `network` / `rate_limit` (retried with jittered backoff), `conflict` (surfaced as a `SyncConflict`), `auth` (paused until verified sign-in), or `validation` / `permission` (failed cleanly with actionable user status).
- **Three-Way Merge Conflict Resolution**: Concurrent edits across devices retain `baseSnapshot`, local mutation, and remote cloud state inside `SyncStatusControl`, offering **Keep Mine**, **Merge Both** (scalar/field-level non-destructive merge), or **Accept Cloud**.
- **Foreground & Reconnect Flushing**: Browser `online` events and native `@capacitor/network` + `@capacitor/app` resume callbacks flush queued writes automatically once connectivity returns.
