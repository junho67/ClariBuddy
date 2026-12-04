import { CATALOG_JSON } from '../generated/catalog';
import { FINGERINGS, FINGERING_BY_NOTE } from './fingerings';
import { SONGS } from './library';
import type { ScoreEvent } from './repertoire';

/**
 * The song catalog: a thousand melodies in three levels.
 *
 * A hundred per level are free. The rest belong to ClariBuddy Plus (see
 * billing/billing.ts). Everything is public domain or CC0; the list is built
 * by scripts/catalog/build-catalog.mjs, which also moves each melody into the
 * written range of its level.
 */
export type Tier = 'beginner' | 'intermediate' | 'pro';
export const TIERS: Tier[] = ['beginner', 'intermediate', 'pro'];
export const TIER_LABEL: Record<Tier, string> = { beginner: 'Beginner', intermediate: 'Intermediate', pro: 'Pro' };
export const TIER_COLOR: Record<Tier, string> = { beginner: '#6EE7B7', intermediate: '#7CC4FF', pro: '#C9A7FF' };

export const tierIndex = (t: Tier | null | undefined) => Math.max(0, TIERS.indexOf(t ?? 'beginner'));

export type TuneKind = 'folk' | 'classical' | 'hymn' | 'song';
export const KIND_LABEL: Record<TuneKind, string> = { folk: 'Folk', classical: 'Classical', hymn: 'Hymn', song: 'Art song' };

export interface Tune {
  id: string;
  title: string;
  /** Composer, or where a traditional tune comes from. */
  by: string;
  kind: TuneKind;
  tier: Tier;
  /** Needs ClariBuddy Plus. */
  premium: boolean;
  /** Quarter notes per minute. */
  tempo: number;
  timeSig: string;
  beatsPerBar: number;
  /** Place within its level: free ones first, easiest first. */
  order: number;
}

type Row = [string, string, string, TuneKind, number, number, number, string, number, string];
const ROWS = JSON.parse(CATALOG_JSON) as Row[];

const NOTE_OF_MIDI: Record<number, string> = Object.fromEntries(FINGERINGS.map((f) => [f.writtenMidi, f.note]));
const scoreText = new Map<string, string>();

function build(): Tune[] {
  const out: Tune[] = [];
  const counts = [0, 0, 0];
  for (const r of ROWS) {
    scoreText.set(r[0], r[9]);
    out.push({
      id: r[0],
      title: r[1],
      by: r[2],
      kind: r[3],
      tier: TIERS[r[4]],
      premium: r[5] === 1,
      tempo: r[6],
      timeSig: r[7],
      beatsPerBar: r[8],
      order: counts[r[4]]++,
    });
  }
  // The starter songs the course already hands out (data/library.ts) that the
  // catalog does not repeat: they open the Beginner list.
  const known = new Set(out.map((t) => t.id));
  const starters = SONGS.filter((s) => !known.has(s.id)).map<Tune>((s, i) => ({
    id: s.id,
    title: s.title,
    by: s.origin,
    kind: 'folk',
    tier: 'beginner',
    premium: false,
    tempo: 100,
    timeSig: '4/4',
    beatsPerBar: 4,
    order: -100 + i,
  }));
  return [...starters, ...out];
}

export const TUNES: Tune[] = build();
export const TUNE_BY_ID: Record<string, Tune> = Object.fromEntries(TUNES.map((t) => [t.id, t]));

export function tunesOfTier(tier: Tier): Tune[] {
  return TUNES.filter((t) => t.tier === tier).sort((a, b) => a.order - b.order);
}

export const FREE_PER_TIER = 100;
export const TOTAL_TUNES = TUNES.length;
export const PREMIUM_TUNES = TUNES.filter((t) => t.premium).length;

const parsed = new Map<string, ScoreEvent[]>();

/** The notes of a tune, with rhythm. Parsed on first use and kept. */
export function tuneEvents(id: string): ScoreEvent[] {
  const hit = parsed.get(id);
  if (hit) return hit;
  const text = scoreText.get(id);
  let events: ScoreEvent[] = [];
  if (text) {
    let bar = 0;
    for (const tok of text.split(' ')) {
      if (tok === '|') {
        bar++;
        continue;
      }
      const dot = tok.indexOf('.');
      const head = tok.slice(0, dot);
      const beats = parseInt(tok.slice(dot + 1), 10) / 24;
      const pitch = head === 'r' ? null : NOTE_OF_MIDI[parseInt(head, 10)] ?? null;
      events.push({ pitch, beats, bar });
    }
  } else {
    // A starter song: plain quarter notes, four to a bar.
    const song = SONGS.find((s) => s.id === id);
    events = (song?.notes ?? []).map((pitch, i) => ({ pitch, beats: 1, bar: Math.floor(i / 4) }));
  }
  parsed.set(id, events);
  return events;
}

/** Distinct written pitches a tune uses, low to high. */
export function tunePitches(id: string): string[] {
  const set = new Set(tuneEvents(id).flatMap((e) => (e.pitch ? [e.pitch] : [])));
  return [...set].sort((a, b) => FINGERING_BY_NOTE[a].writtenMidi - FINGERING_BY_NOTE[b].writtenMidi);
}

export function tuneNoteCount(id: string): number {
  return tuneEvents(id).filter((e) => e.pitch).length;
}

/** Rough playing time at the written tempo, in seconds. */
export function tuneSeconds(tune: Tune): number {
  const beats = tuneEvents(tune.id).reduce((s, e) => s + e.beats, 0);
  return Math.round((beats * 60) / tune.tempo);
}
