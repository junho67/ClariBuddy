import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ko } from './ko';
import { ja } from './ja';
import { zh } from './zh';
import { es } from './es';
import { fr } from './fr';
import { de } from './de';

/**
 * App language.
 *
 * The English text is the key: `t('Start')` returns the translation for the
 * chosen language, or 'Start' itself when there is none, so a string that has
 * not been translated yet still reads correctly rather than showing a code.
 * `{name}` in a string is filled from the second argument.
 *
 * The app is in English until the learner picks a language in Settings.
 * Lesson and song titles, and the long legal texts, are not translated.
 */
export type Lang = 'en' | 'ko' | 'ja' | 'zh' | 'es' | 'fr' | 'de';

export const LANGUAGES: { id: Lang; name: string; english: string }[] = [
  { id: 'en', name: 'English', english: 'English' },
  { id: 'ko', name: '한국어', english: 'Korean' },
  { id: 'ja', name: '日本語', english: 'Japanese' },
  { id: 'zh', name: '简体中文', english: 'Chinese (Simplified)' },
  { id: 'es', name: 'Español', english: 'Spanish' },
  { id: 'fr', name: 'Français', english: 'French' },
  { id: 'de', name: 'Deutsch', english: 'German' },
];

const TABLES: Record<Lang, Record<string, string>> = { en: {}, ko, ja, zh, es, fr, de };
const KEY = 'claribuddy:lang';

let chosen: Lang | null = null;
/**
 * English until the learner picks another language in Settings. Following
 * the phone was tried, but most screens are still English-only, so a Korean
 * phone got a half-Korean, half-English app.
 */
let lang: Lang = 'en';
const listeners = new Set<() => void>();

export async function loadLanguage(): Promise<Lang> {
  try {
    const saved = (await AsyncStorage.getItem(KEY)) as Lang | null;
    if (saved && TABLES[saved]) {
      chosen = saved;
      lang = saved;
    }
  } catch {
    /* stay in English */
  }
  listeners.forEach((fn) => fn());
  return lang;
}

/** Pass null to go back to the default, English. */
export async function setLanguage(next: Lang | null) {
  chosen = next;
  lang = next ?? 'en';
  listeners.forEach((fn) => fn());
  if (next) await AsyncStorage.setItem(KEY, next);
  else await AsyncStorage.removeItem(KEY);
}

export const currentLanguage = () => lang;
/** The language picked in Settings, or null if none was (English). */
export const chosenLanguage = () => chosen;

export function t(text: string, vars?: Record<string, string | number>): string {
  let out = TABLES[lang][text] ?? text;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** `t`, re-rendering the component when the language changes. */
export function useT() {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return t;
}

/** Money in US dollars, written the way the language expects. */
export function money(amount: number, currency: 'USD' | 'KRW' = 'USD'): string {
  try {
    return new Intl.NumberFormat(lang, { style: 'currency', currency }).format(amount);
  } catch {
    return currency === 'KRW' ? `₩${Math.round(amount).toLocaleString()}` : `${amount.toFixed(2)}`;
  }
}
