import { getLocales } from 'expo-localization';

export type AppLanguage = 'tr' | 'en';

const deviceLocale = getLocales()[0];

export const appLanguage: AppLanguage = deviceLocale?.languageCode === 'tr' ? 'tr' : 'en';
export const appLocale = appLanguage === 'tr' ? 'tr-TR' : 'en-US';

/**
 * Keeps short UI copy beside the component that owns it while still providing
 * one consistent device-language decision for the whole app.
 */
export function l(turkish: string, english: string) {
  return appLanguage === 'tr' ? turkish : english;
}

export function formatLocalDate(value: string | number | Date) {
  return new Date(value).toLocaleDateString(appLocale);
}
