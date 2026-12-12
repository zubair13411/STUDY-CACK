# STUDY CAKE Architecture

STUDY CAKE separates deterministic academic intelligence, offline-first persistence, notification delivery, localization, and platform adapters into clean modules:

- `packages/core/`: Pure TypeScript domain types, Zod validation schemas, deterministic intelligence engines (`scheduling`, `workload`, `consistency`, `revision`, `recommendations`), date utilities, and complete English (`en-BD`) + Bangla (`bn-BD`) i18n catalogs and formatters. Zero React or Firebase SDK dependencies.
- `packages/data/`: Offline-first persistence built on Dexie v2 (`StudyCakeDB_v2`) with owner-scoped isolation, idempotent `syncLedger` + `syncQueue`, classified error retries/backoff, three-way merge conflict resolution, and Cloud Firestore SDK integration.
- `packages/notifications/`: Real multi-platform notification layer combining browser `Notification` API timers, FCM Web Push (`VITE_FIREBASE_VAPID_KEY`), Capacitor Android Local/Push adapters, IANA timezone-aware quiet hours, notification history log, and deterministic bilingual notification templates.
- `packages/design-system/`: Warm ivory (`#FAF8F1`), warm butter-yellow (`#E8D99C`), pale yellow (`#F2E8C8`), and deep charcoal (`#24231F`) editorial primitives, localized `SyncStatusControl`, and `ErrorBoundary`.
- `packages/features/`: Public pages (`HomePage`, `AuthPage`, `GetAppPage`, `InfoPages`) and all 10 workspace modules (`Dashboard`, `Planner`, `Focus Lab`, `Wellbeing Check-In`, `Stress Studio`, `Workload Engine`, `Habit Studio`, `Revision Lab`, `Analytics`, `Notifications & Quiet Hours`, `Settings & Privacy`).
- `apps/web/`: Vite SPA router, Zustand workspace state store, PWA registration (`src/sw.ts` via VitePWA `injectManifest` unifying Workbox offline caching + FCM background push listener), and `native/capacitorBridge.ts`.
- `android/`: Native Capacitor Android project (`app.studycake.ecosystem`) with pre-registered OS notification channels, monochrome status icon, adaptive vector icon, and warm ivory splash screen.
- `functions/`: Firebase Cloud Functions backend (`scheduledNotificationDispatcher`, `onTaskUpdatedCleanup`) enforcing server-side quiet hours and deduped FCM dispatch across registered devices.
- `firebase/` & root `firestore.rules` / `firestore.indexes.json`: Synchronized Firestore security rules and composite indexes covering all 13 collections.
