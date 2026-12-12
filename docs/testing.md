# Testing & Verification Guide

## 1. TypeScript, Unit, Offline Sync, Notification & i18n Tests
- Type-check root application and Cloud Functions:
  ```bash
  npm run lint
  npm run --prefix functions lint
  ```
- Run all offline-safe Vitest suites (deterministic intelligence engine, offline sync isolation, notifications & quiet hours, EN/BN catalog & engine parity, and static Firestore rule invariants):
  ```bash
  npm test
  ```
- Lint Firestore Security Rules and confirm root/`firebase/` mirror equality:
  ```bash
  npx eslint firestore.rules
  diff -u firestore.rules firebase/firestore.rules
  diff -u firestore.indexes.json firebase/firestore.indexes.json
  ```

## 2. Live Firebase Emulator Security Tests (`@firebase/rules-unit-testing`)
Requires JDK 17+ in `PATH` (`java -version`):
```bash
npm run test:rules:emulator
```
Executes `tests/security/firestore.emulator.test.ts` against a live local Firestore Emulator validating unauthenticated, unverified, verified-owner, and cross-tenant attacker behavior across all 13 collections.

## 3. End-to-End Playwright Suite (Desktop, Tablet, Mobile)
Run end-to-end specs against Vite production build (`npm run test:e2e`):
```bash
npx playwright install chromium   # once per machine
npm run test:e2e
```
- `tests/e2e/public-and-auth.spec.ts` & `tests/e2e/responsive-and-a11y.spec.ts` run directly against the production preview build across `1440x900`, `768x1024`, and `390x844`.
- `tests/e2e/workspace-and-offline.spec.ts` executes authenticated full-workspace & `context.setOffline(true/false)` sync tests when `E2E_TEST_EMAIL` and `E2E_TEST_PASSWORD` are configured.

## 4. Web Production Build & Capacitor Android Sync
```bash
npm run build
npx cap sync android
```
