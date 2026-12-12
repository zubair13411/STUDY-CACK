# STUDY CAKE — Native Android Application (Capacitor)

The native Capacitor Android project lives in `/android` at the workspace root and is already initialized with:
- **Application ID**: `app.studycake.ecosystem`
- **App Name**: `STUDY CAKE`
- **Web Asset Output**: `dist/`
- **Bundled Capacitor Plugins**:
  - `@capacitor/app` (hardware back-button stack handling & foreground sync resume)
  - `@capacitor/keyboard` (soft keyboard body resize mode)
  - `@capacitor/local-notifications` (Android 8+ notification channels & local reminders)
  - `@capacitor/network` (offline-to-online reconnect queue flushing)
  - `@capacitor/push-notifications` (FCM push token registration & click routing)
  - `@capacitor/splash-screen` (warm ivory `#FAF8F1` editorial splash screen)
  - `@capacitor/status-bar` (light/dark status bar theme matching)

## Pre-Registered Notification Channels (`MainActivity.java`)
- `studycake-deadlines` (High importance)
- `studycake-focus` (Default importance)
- `studycake-breaks` (Default importance)
- `studycake-revision` (Default importance)
- `studycake-general` (Default importance)

## Building Debug & Release APKs Locally
Requires **JDK 21** (or JDK 17+) and **Android SDK Platform 36 / Build-Tools** (`ANDROID_HOME` configured):

1. Build and sync the web bundle into `/android`:
   ```bash
   npm run build
   npx cap sync android
   ```
2. *(Optional for Remote FCM Push)* Download `google-services.json` from Firebase Console for `app.studycake.ecosystem` and place it in `android/app/google-services.json` (excluded from Git).
3. Build a debug APK:
   ```bash
   cd android && ./gradlew assembleDebug
   ```
   Output: `android/app/build/outputs/apk/debug/app-debug.apk`
4. Build a signed release APK (never commit keystores or passwords):
   ```bash
   export STUDYCAKE_KEYSTORE_PATH="/absolute/path/to/studycake-release.jks"
   export STUDYCAKE_KEYSTORE_PASSWORD="..."
   export STUDYCAKE_KEY_ALIAS="..."
   export STUDYCAKE_KEY_PASSWORD="..."
   cd android && ./gradlew assembleRelease
   ```
   Output: `android/app/build/outputs/apk/release/app-release.apk`
5. Host the signed APK over HTTPS and set `VITE_ANDROID_APK_URL="https://..."` to unlock the direct APK download button on `/get-app`.
