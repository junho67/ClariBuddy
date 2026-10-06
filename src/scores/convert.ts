import { FINGERINGS } from '../data/fingerings';
import type { ScoreEvent } from '../data/repertoire';
import type { RawPart } from './types';

/**
 * Turning a part from a file into written B♭-clarinet music the app can teach.
 *
 * Two readings of the file's pitches are possible, and only the learner can
 * really say which is right:
 *  - 'concert': the file holds real (sounding) pitches — a piano or flute
 *    part, any MIDI file. A B♭ clarinet reads a major second higher.
 *  - 'clarinet': the pitches are already written for B♭ clarinet, so they are
 *    used as printed.
 */
export type PitchReading = 'concert' | 'clarinet';

const NOTE_BY_MIDI = new Map(FINGERINGS.map((f) => [f.writtenMidi, f.note]));
const LOW = Math.min(...FINGERINGS.map((f) => f.writtenMidi));
const HIGH = Math.max(...FINGERINGS.map((f) => f.writtenMidi));

export const RANGE_LABEL = `${NOTE_BY_MIDI.get(LOW)}–${NOTE_BY_MIDI.get(HIGH)}`;

/** Best guess at how to read a part, before the learner says otherwise. */
export function defaultReading(part: RawPart): PitchReading {
  if (part.bbTransposed) return 'concert'; // sounding pitch is known exactly, so derive from it
  return /clarinet|clarinette|klarinette|clarinetto|클라리넷/i.test(part.name) ? 'clarinet' : 'concert';
}

export interface Converted {
  events: ScoreEvent[];
  /** Whole-piece octave move made to fit the instrument (+1 = up an octave). */
  octaveShift: number;
  /** Notes still outside the range after that, moved by octaves one by one. */
  folded: number;
  noteCount: number;
}

export function convertPart(part: RawPart, reading: PitchReading): Converted {
  const written = part.events.map((e) =>
    e.fileMidi === null ? null : reading === 'clarinet' ? e.fileMidi : (e.soundingMidi ?? e.fileMidi) + 2
  );
  const pitched = written.filter((m): m is number => m !== null);

  // The octave that keeps the most notes playable; ties go to the smaller move.
  let octaveShift = 0;
  let bestFit = -1;
  for (const k of [0, 1, -1, 2, -2]) {
    const fit = pitched.filter((m) => m + 12 * k >= LOW && m + 12 * k <= HIGH).length;
    if (fit > bestFit) {
      bestFit = fit;
      octaveShift = k;
    }
  }

  let folded = 0;
  const events: ScoreEvent[] = part.events.map((e, i) => {
    let m = written[i];
    if (m === null) return { pitch: null, beats: e.beats, bar: e.bar };
    m += 12 * octaveShift;
    if (m < LOW || m > HIGH) {
      folded++;
      while (m < LOW) m += 12;
      while (m > HIGH) m -= 12;
    }
    return { pitch: NOTE_BY_MIDI.get(m) ?? null, beats: e.beats, bar: e.bar };
  });

  return { events: trimRests(events), octaveShift, folded, noteCount: pitched.length };
}

/** Leading and trailing rests teach nothing and make a run start on silence. */
function trimRests(events: ScoreEvent[]): ScoreEvent[] {
  let a = 0;
  let b = events.length;
  while (a < b && events[a].pitch === null) a++;
  while (b > a && events[b - 1].pitch === null) b--;
  return events.slice(a, b);
}

/** Moves one written pitch by semitones, staying inside the instrument's range. */
export function shiftPitch(note: string, semitones: number): string {
  const f = FINGERINGS.find((x) => x.note === note);
  if (!f) return note;
  const m = Math.min(HIGH, Math.max(LOW, f.writtenMidi + semitones));
  return NOTE_BY_MIDI.get(m) ?? note;
}
