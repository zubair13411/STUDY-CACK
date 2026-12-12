# English & Bangla Localization (`packages/core/src/i18n`)

STUDY CAKE provides full first-class support for both **English (`en-BD`)** and **Bangla (`bn-BD`)** across public pages, authentication, onboarding, workspace modules, deterministic engines, validation feedback, and notifications.

## Design & Technical Choices
- **Strongly-Typed Parity Catalogs**: `TranslationCatalog` (`packages/core/src/i18n/types.ts`) guarantees at compile time and in `tests/unit/localizationParity.test.ts` that `EN_TRANSLATIONS` and `BN_TRANSLATIONS` have identical object keys, array lengths, non-empty strings, and matching template placeholders (`{name}`, `{date}`, `{count}`, etc.).
- **Locale-Aware Typography**: `index.html` loads `Noto Sans Bengali` alongside `DM Serif Display`, `Cormorant Garamond`, and `Manrope`. Toggling language sets `<html lang="en|bn">` and applies `.lang-bn` cleanly.
- **`Intl` & Numeral Formatting (`formatters.ts`)**: Numbers (`১, ২, ৩`), percentages, minutes (`মি.`), hours (`ঘ.`), timer clocks (`২৫:০০`), and calendar dates (`YYYY-MM-DD` parsed in UTC) render idiomatically for `en-BD` and `bn-BD`.
- **Localized Deterministic Intelligence & Notifications**: `proposeAdaptiveSchedule`, `generateDeterministicRecommendations`, and `renderNotificationTemplate` accept explicit `language` parameters so schedule explanations and reminder push copy appear in the student's chosen language.
