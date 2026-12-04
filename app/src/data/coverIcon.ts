import { COVER_FALLBACK, COVER_ICON_PATH, COVER_RULES } from '../generated/coverIcons';

const SUFFIXES = ['', 's', 'e', 'es', 'en', 'er', 'n'];

/** Lower case, accents off, split into words. */
function words(s: string): string[] {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .split(/[^a-z]+/)
    .filter(Boolean);
}

/**
 * Stems of 5+ letters match the start of a word ("liebchen" ← "liebe" is
 * not needed); shorter ones only the whole word or a plain plural, so "mai"
 * (May) does not catch "maid".
 */
function stemFits(stem: string, word: string): boolean {
  // "baum~": the end of a German compound, "Nussbaum", "Fichtenbaum".
  if (stem.endsWith('~')) {
    const s = stem.slice(0, -1);
    return word.length >= s.length + 4 && SUFFIXES.some((x) => word.endsWith(s + x));
  }
  if (stem.length >= 5) return word.startsWith(stem);
  return SUFFIXES.some((s) => word === stem + s);
}

const RULE_INDEX = new Map<string, number>();
COVER_RULES.forEach(([icon], i) => RULE_INDEX.set(icon, i));

/** Which rule a word belongs to: the one whose stem matches the most of it. */
function ruleForWord(word: string): number {
  let best = -1;
  let bestLen = 0;
  COVER_RULES.forEach(([, stems], i) => {
    for (const stem of stems) {
      // A compound ending counts for less than a word's own start.
      const len = stem.endsWith('~') ? stem.length - 2 : stem.length;
      if (len > bestLen && stemFits(stem, word)) {
        best = i;
        bestLen = len;
      }
    }
  });
  return best;
}

/** The icon for the first-ranked keyword in a piece of text, or null. */
export function keywordIcon(text: string | undefined): string | null {
  if (!text) return null;
  let pick = -1;
  // Catalogue numbers ("Hob.XXVIa34", "VWV 1137") are not words.
  for (const w of words(text.replace(/\b(Hob|BWV|VWV|Op|No|D|K|H)\.?\s*[\w.]*\d\w*/g, ''))) {
    const r = ruleForWord(w);
    if (r >= 0 && (pick < 0 || r < pick)) pick = r;
  }
  return pick >= 0 ? COVER_RULES[pick][0] : null;
}

/** The icon name for a song, from its title, else its composer or origin, else its kind. */
export function coverIconFor(title: string | undefined, by: string | undefined, kind: string | undefined, hash: number): string {
  // An origin ("English carol") says something about the song; a composer's name does not.
  const origin = by && /folk|carol|traditional|gospel|spiritual/i.test(by) ? by : undefined;
  const hit = keywordIcon(title) ?? keywordIcon(origin);
  if (hit) return hit;
  const list = COVER_FALLBACK[kind ?? ''] ?? COVER_FALLBACK.song;
  // Scrambled so songs with similar ids don't all land on the same picture.
  return list[(Math.imul(hash ^ (hash >>> 13), 2654435761) >>> 0) % list.length];
}

export function coverIconPath(name: string): string {
  return COVER_ICON_PATH[name] ?? COVER_ICON_PATH['music-clef-treble'];
}
