import { ALL_LESSONS } from './courses';
import { CHECKPOINTS, notesBelowLevel } from './curriculum';
import type { ExperienceLevel } from '../navigation/types';
import { DRILLS } from './drills';
import { FINGERINGS_IN_TEACHING_ORDER, FINGERING_BY_NOTE } from './fingerings';
import { SONGS, notesUsed, type Song } from './library';
import type { AttemptRecord } from '../storage/localStore';

/**
 * What the learner has unlocked.
 *
 * A note counts as learned once an exercise containing it has been played
 * through — not once it has been played *cleanly*. The practice screen only
 * advances when the right pitch comes out, so finishing an exercise already
 * means every note in it was produced; demanding a flawless run on top of that
 * would mean a beginner unlocks nothing for weeks. How well it went is a
 * separate number, and it lives in the accuracy tables.
 */

/** Every practice item that carries notes, keyed by its attempt id. */
const NOTES_OF_ITEM: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = {};
  ALL_LESSONS.forEach((l) => (out[l.id] = l.notes));
  CHECKPOINTS.forEach((c) => (out[c.id] = c.notes));
  DRILLS.forEach((d) => (out[d.id] = d.notes));
  return out;
})();

/**
 * `level` adds what that level is taken to know already: someone who starts
 * at Intermediate has not played the beginner lessons in this app, but can
 * certainly finger a C.
 */
export function learnedNotes(attempts: Record<string, AttemptRecord>, level?: ExperienceLevel | null): Set<string> {
  const out = new Set<string>(level ? notesBelowLevel(level) : []);
  for (const [key, rec] of Object.entries(attempts)) {
    if (!rec || rec.tries <= 0) continue;
    NOTES_OF_ITEM[key]?.forEach((n) => out.add(n));
  }
  return out;
}

/** The notes worth showing as a collection, in the order the book teaches them. */
export const NOTE_ROSTER = FINGERINGS_IN_TEACHING_ORDER;

export function playableSongs(learned: Set<string>): Song[] {
  return SONGS.filter((s) => notesUsed(s).every((n) => learned.has(n)));
}

export interface Unlocked {
  /** Written pitches learned by this run, in teaching order. */
  notes: string[];
  /** Songs that just became playable. */
  songs: Song[];
}

/**
 * What one run opened up.
 *
 * Diffed rather than flagged: the alternative is a `firstSeen` marker on every
 * note, which goes wrong the moment the curriculum changes underneath saved
 * progress.
 */
export function unlockDiff(
  before: Record<string, AttemptRecord>,
  after: Record<string, AttemptRecord>
): Unlocked {
  const had = learnedNotes(before);
  const has = learnedNotes(after);
  const order = NOTE_ROSTER.map((f) => f.note);
  const notes = [...has]
    .filter((n) => !had.has(n))
    .sort((a, b) => order.indexOf(a) - order.indexOf(b));

  const hadSongs = new Set(playableSongs(had).map((s) => s.id));
  const songs = playableSongs(has).filter((s) => !hadSongs.has(s.id));

  return { notes, songs };
}

export const noteLabel = (note: string) => FINGERING_BY_NOTE[note]?.label ?? note;
