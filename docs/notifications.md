# Notification System (`packages/notifications` & `functions/`)

STUDY CAKE delivers real, non-intrusive study reminders across Web, PWA Service Worker background, and native Android channels without exposing private wellbeing check-ins.

## Delivery Channels
1. **Browser & PWA Local Notifications (`webNotificationAdapter.ts`)**: Schedules same-session Web Notification timers and falls back cleanly to non-blocking in-app status banners when permission is dismissed or denied.
2. **Unified PWA + FCM Service Worker (`src/sw.ts`)**: Built via `vite-plugin-pwa` `injectManifest` so Workbox offline precaching and Firebase Cloud Messaging background push listeners coexist on a single `/` scope registration. Requires setting `VITE_FIREBASE_VAPID_KEY` for background Web Push tokens.
3. **Native Android Channels (`capacitorLocalAdapter.ts` & `MainActivity.java`)**: Pre-registers five distinct Android 8+ notification channels (`studycake-deadlines`, `studycake-focus`, `studycake-breaks`, `studycake-revision`, `studycake-general`), sets `POST_NOTIFICATIONS` permission on Android 13+, and routes notification taps directly into the matching `/app/*` workspace view.
4. **Cloud Functions Scheduler (`functions/src/`)**: `scheduledNotificationDispatcher` evaluates verified users' open deadlines and due revision topics in batches, checks `quietHoursEnabled` against the student's IANA timezone, deduplicates via `notificationJobs/{jobId}`, and dispatches localized EN/BN FCM payloads to registered `notificationDevices`.
