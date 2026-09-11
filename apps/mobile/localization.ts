import * as SecureStore from 'expo-secure-store';
import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';

export type AppLanguage = 'tr' | 'en';

const LANGUAGE_KEY = 'vitrivo.language';
const listeners = new Set<() => void>();
const deviceLanguage = (): AppLanguage => getLocales()[0]?.languageCode === 'tr' ? 'tr' : 'en';

export let appLanguage: AppLanguage = deviceLanguage();

function emitLanguageChange() {
  listeners.forEach((listener) => listener());
}

export async function initializeAppLanguage() {
  const saved = await SecureStore.getItemAsync(LANGUAGE_KEY).catch(() => null);
  const next = saved === 'tr' || saved === 'en' ? saved : deviceLanguage();
  if (next !== appLanguage) {
    appLanguage = next;
    emitLanguageChange();
  }
  return next;
}

export async function setAppLanguage(language: AppLanguage) {
  if (language !== appLanguage) {
    appLanguage = language;
    emitLanguageChange();
  }
  await SecureStore.setItemAsync(LANGUAGE_KEY, language);
}

export function useAppLanguage() {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    () => appLanguage,
    () => appLanguage,
  );
}

export function getAppLocale() {
  return appLanguage === 'tr' ? 'tr-TR' : 'en-US';
}

/**
 * Keeps short UI copy beside the component that owns it while still providing
 * one consistent device-language decision for the whole app.
 */
export function l(turkish: string, english: string) {
  return appLanguage === 'tr' ? turkish : english;
}

export function formatLocalDate(value: string | number | Date) {
  return new Date(value).toLocaleDateString(getAppLocale());
}
