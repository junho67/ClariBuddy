import { CONTENT1 } from './content1';
import { CONTENT2 } from './content2';
import { OTHERS } from './others';
import { SCREENS1 } from './screens1';
import { SCREENS2 } from './screens2';
import { WARMUP } from './warmup';
import { TOUR_AND_SCHOOL } from './tourAndSchool';

/**
 * Translations kept one line per English string, all languages side by side,
 * so a new string is added in one place. Merged under the per-language tables
 * (ko.ts, ja.ts, ...): an entry there wins.
 */
export function extraTables(): Record<'ko' | 'ja' | 'zh' | 'es' | 'fr' | 'de', Record<string, string>> {
  const out = { ko: {}, ja: {}, zh: {}, es: {}, fr: {}, de: {} } as Record<'ko' | 'ja' | 'zh' | 'es' | 'fr' | 'de', Record<string, string>>;
  for (const [en, ko, ja, zh, es, fr, de] of [...SCREENS1, ...SCREENS2, ...CONTENT1, ...CONTENT2, ...WARMUP, ...TOUR_AND_SCHOOL]) {
    Object.assign(out.ko, { [en]: ko });
    Object.assign(out.ja, { [en]: ja });
    Object.assign(out.zh, { [en]: zh });
    Object.assign(out.es, { [en]: es });
    Object.assign(out.fr, { [en]: fr });
    Object.assign(out.de, { [en]: de });
  }
  for (const [en, ja, zh, es, fr, de] of OTHERS) {
    Object.assign(out.ja, { [en]: ja });
    Object.assign(out.zh, { [en]: zh });
    Object.assign(out.es, { [en]: es });
    Object.assign(out.fr, { [en]: fr });
    Object.assign(out.de, { [en]: de });
  }
  return out;
}
