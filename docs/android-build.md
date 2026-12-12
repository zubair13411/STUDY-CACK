# Native Android Packaging Guide (`/android` & `apps/android/`)

STUDY CAKE wraps the production Vite/PWA bundle into a native Capacitor 8 Android application (`app.studycake.ecosystem`).

## Repository Native Setup
- `capacitor.config.ts`: Configures `appId: 'app.studycake.ecosystem'`, `appName: 'STUDY CAKE'`, `webDir: 'dist'`, `#FAF8F1` warm ivory background, `SplashScreen`, `LocalNotifications`, and `PushNotifications` plugin settings.
- `apps/web/src/native/capacitorBridge.ts`: Handles native status bar theming, splash screen hiding, Android hardware back button stack navigation, soft keyboard resizing, and automatic sync flushing on foreground resume / `@capacitor/network` reconnect.
- `android/`: Generated native Gradle/Java project featuring custom monochrome notification icon (`ic_stat_studycake.xml`), crisp vector adaptive launcher icons (`mipmap-anydpi-v26`), warm ivory splash (`drawable/splash.xml`), `AndroidManifest.xml` permissions (`INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`), OS-level notification channels in `MainActivity.java`, and externalized release signing config in `android/app/build.gradle`.

## Prerequisites & Build Commands (Local / CI Runner)
Install **JDK 17+ / 21** and **Android SDK Platform 36**, then run:
```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```
For release APKs, provide `STUDYCAKE_KEYSTORE_PATH`, `STUDYCAKE_KEYSTORE_PASSWORD`, `STUDYCAKE_KEY_ALIAS`, and `STUDYCAKE_KEY_PASSWORD` via environment variables or Gradle properties and run `./gradlew assembleRelease`. Place `google-services.json` into `android/app/` prior to release compilation to activate native FCM push.
