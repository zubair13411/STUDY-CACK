import type { AppLanguage } from '../types';
import { BN_TRANSLATIONS } from './bn';
import { EN_TRANSLATIONS } from './en';
import type { TranslationCatalog } from './types';

export * from './types';
export * from './formatters';
export { EN_TRANSLATIONS } from './en';
export { BN_TRANSLATIONS } from './bn';

export const TRANSLATIONS: Record<AppLanguage, TranslationCatalog> = {
  en: EN_TRANSLATIONS,
  bn: BN_TRANSLATIONS,
};

export function t(lang: AppLanguage): TranslationCatalog {
  return TRANSLATIONS[lang] ?? TRANSLATIONS.en;
}
