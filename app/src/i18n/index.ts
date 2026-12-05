import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ko } from './ko';
import { ja } from './ja';
import { zh } from './zh';
import { es } from './es';
import { fr } from './fr';
import { de } from './de';
import { extraTables } from './extra';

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

const EXTRA = extraTables();
const TABLES: Record<Lang, Record<string, string>> = {
  en: {},
  ko: { ...EXTRA.ko, ...ko },
  ja: { ...EXTRA.ja, ...ja },
  zh: { ...EXTRA.zh, ...zh },
  es: { ...EXTRA.es, ...es },
  fr: { ...EXTRA.fr, ...fr },
  de: { ...EXTRA.de, ...de },
};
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
  let out = TABLES[lang][text] ?? (vars ? text : fromPattern(text)) ?? text;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/**
 * Text built from values ("Hold Low B", "5 days a week · 20 min a day") has no
 * exact entry. Keys with {placeholders} match it instead: the values are
 * pulled out, translated on their own when they have an entry, and put into
 * the translated pattern.
 */
type Pattern = { re: RegExp; names: string[]; key: string; loose: boolean };
const patternCache = new Map<Lang, Pattern[]>();
const escape = (s: string) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
function patternsFor(l: Lang): Pattern[] {
  let list = patternCache.get(l);
  if (!list) {
    list = Object.keys(TABLES[l])
      .filter((k) => /\{\w+\}/.test(k))
      .map((key) => {
        const names: string[] = [];
        const body = key
          .split(/(\{\w+\})/)
          .map((part) => {
            const m = /^\{(\w+)\}$/.exec(part);
            if (!m) return escape(part);
            names.push(m[1]);
            return '([\\s\\S]*?)';
          })
          .join('');
        // Patterns with little fixed text ("{a} and {b}") match too much on
        // their own, so their values must be known words or short.
        const loose = key.replace(/\{\w+\}/g, '').replace(/[\s\p{P}]/gu, '').length < 8;
        return { re: new RegExp(`^${body}$`), names, key, loose };
      })
      // Most literal text first, so "Hold {note} steady" wins over "Hold {x}".
      .sort((a, b) => b.key.replace(/\{\w+\}/g, '').length - a.key.replace(/\{\w+\}/g, '').length);
    patternCache.set(l, list);
  }
  return list;
}
function fromPattern(text: string): string | undefined {
  if (lang === 'en' || !text || text.length > 400) return undefined;
  for (const p of patternsFor(lang)) {
    const m = p.re.exec(text);
    if (!m) continue;
    if (p.loose && m.slice(1).some((v) => TABLES[lang][v] === undefined && v.length > 8)) continue;
    let out = TABLES[lang][p.key];
    p.names.forEach((name, i) => {
      const value = m[i + 1];
      out = out.split(`{${name}}`).join(TABLES[lang][value] ?? value);
    });
    return out;
  }
  return undefined;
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

/** One-letter weekday names, Sunday first, in the current language. */
export function weekdayLetters(): string[] {
  try {
    const f = new Intl.DateTimeFormat(lang, { weekday: 'narrow' });
    // 2026-01-04 was a Sunday.
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(2026, 0, 4 + i)));
  } catch {
    return ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  }
}

/** Money in US dollars, written the way the language expects. */
export function money(amount: number, currency: 'USD' | 'KRW' = 'USD'): string {
  try {
    return new Intl.NumberFormat(lang, { style: 'currency', currency }).format(amount);
  } catch {
    return currency === 'KRW' ? `₩${Math.round(amount).toLocaleString()}` : `${amount.toFixed(2)}`;
  }
}
