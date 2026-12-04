import type { ExperienceLevel } from '../navigation/types';
import { FINGERINGS } from './fingerings';

export interface Lesson {
  id: string;
  title: string;
  /** One line on what this lesson drills. */
  subtitle: string;
  /** Written notes to play, in order. Every entry must exist in FINGERINGS. */
  notes: string[];
  /** Where this comes from in the method book, when it is taken from it. */
  source?: string;
}

export interface Course {
  id: string;
  title: string;
  summary: string;
  /** The level whose path this unit belongs to. */
  level: ExperienceLevel;
  lessons: Lesson[];
}

/**
 * Follows Band Beginnings — Clarinet Book: E, D and C first (left hand only),
 * then its songs, then F and G to complete the five-note scale, then A and low
 * B. Song note sequences are transcribed from the book; the short drills
 * between them are ours, built only from notes the book has already taught.
 * The sharps-and-flats unit goes past the book: each new note is a half step
 * from one already learned, and the unit closes on the chromatic scale.
 */
export const COURSES: Course[] = [
  {
    id: 'first-three',
    title: 'First three notes',
    summary: 'E, D and C with just your left hand. Your right hand gets a break.',
    level: 'beginner',
    lessons: [
      {
        id: 'l1-e',
        title: 'Your first E',
        subtitle: 'Left thumb and index finger only. It sits on the bottom line of the staff',
        notes: ['E4', 'E4', 'E4', 'E4'],
        source: 'Book: Lesson One, 1',
      },
      {
        id: 'l1-ed',
        title: 'E and D',
        subtitle: 'Add your middle finger for D, just under the bottom line',
        notes: ['E4', 'D4', 'E4', 'D4', 'E4'],
        source: 'Book: Lesson One, 2',
      },
      {
        id: 'l1-edc',
        title: 'E · D · C',
        subtitle: 'Add your ring finger for C, on the ledger line below the staff',
        notes: ['E4', 'D4', 'C4', 'E4', 'D4', 'C4'],
        source: 'Book: Lesson One, 3',
      },
      {
        id: 'hot-cross-buns',
        title: 'Hot Cross Buns',
        subtitle: 'Your first song, with just three notes',
        notes: [
          'E4', 'D4', 'C4',
          'E4', 'D4', 'C4',
          'C4', 'C4', 'C4', 'C4', 'D4', 'D4', 'D4', 'D4',
          'E4', 'D4', 'C4',
        ],
        source: 'Book: #4 · #11 · #25',
      },
      {
        id: 'one-note-boogie',
        title: 'One Note Boogie',
        subtitle: 'Rhythm practice on a single C. Stop cleanly on the rests',
        notes: ['C4', 'C4', 'C4', 'C4', 'C4', 'C4', 'C4', 'C4', 'C4', 'C4', 'C4', 'C4'],
        source: 'Book: #26',
      },
      {
        id: 'au-claire',
        title: 'Au Claire de la Lune',
        subtitle: 'A French folk tune with the same three notes',
        notes: [
          'C4', 'C4', 'C4', 'D4', 'E4', 'D4',
          'C4', 'E4', 'D4', 'D4', 'C4',
          'C4', 'C4', 'C4', 'D4', 'E4', 'D4',
          'C4', 'E4', 'D4', 'D4', 'C4',
        ],
        source: 'Book: #12 · #27',
      },
    ],
  },
  {
    id: 'five-notes',
    title: 'Five notes',
    summary: 'Add F and G to go from C up to G. You lift one finger at a time.',
    level: 'beginner',
    lessons: [
      {
        id: 'l2-f',
        title: 'New note: F',
        subtitle: 'Lift everything except your thumb. It sits in the first space',
        notes: ['E4', 'F4', 'E4', 'F4', 'F4'],
        source: 'Book: #28',
      },
      {
        id: 'l2-g',
        title: 'New note: G',
        subtitle: 'Lift your thumb too for G, on the second line',
        notes: ['F4', 'G4', 'F4', 'G4', 'G4'],
        source: 'Book: #29',
      },
      {
        id: 'five-note-scale',
        title: 'Five-note scale',
        subtitle: 'Up from C to G, then back down',
        notes: ['C4', 'D4', 'E4', 'F4', 'G4', 'F4', 'E4', 'D4', 'C4'],
        source: 'Book: #30 · Band Warm-Up #1',
      },
      {
        id: 'tone-builder',
        title: 'Tone Builder',
        subtitle: 'One long note. Keep your air steady right to the end',
        notes: ['C4', 'D4', 'C4', 'E4', 'C4', 'F4', 'C4', 'G4'],
        source: 'Book: #31 · #32',
      },
    ],
  },
  {
    id: 'more-notes',
    title: 'More notes',
    summary: 'The A side key, and down to low B.',
    level: 'beginner',
    lessons: [
      {
        id: 'l3-a',
        title: 'New note: A',
        subtitle: 'Just the small key beside your left index finger. Second space',
        notes: ['G4', 'A4', 'G4', 'A4', 'A4'],
        source: 'Book: #45',
      },
      {
        id: 'l3-lowb',
        title: 'New note: low B',
        subtitle: 'Both hands this time. It sits just under the ledger line',
        notes: ['C4', 'B3', 'C4', 'B3', 'B3'],
        source: 'Book: #48',
      },
      {
        id: 'l3-review',
        title: 'Six-note review',
        subtitle: 'From low B all the way up to A',
        notes: ['B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'G4', 'F4', 'E4', 'D4', 'C4', 'B3'],
        source: 'Based on book #44',
      },
    ],
  },
  {
    id: 'accidentals',
    title: 'Sharps & flats',
    summary: 'The notes in between. A ♯ is a half step up, a ♭ a half step down.',
    level: 'beginner',
    lessons: [
      {
        id: 'l5-fs',
        title: 'New note: F♯',
        subtitle: 'Half a step above F. Lift your thumb, keep your left index down',
        notes: ['F4', 'F#4', 'F4', 'F#4', 'G4', 'F#4'],
      },
      {
        id: 'l5-bb',
        title: 'New note: B♭',
        subtitle: 'The A key plus the register key under your thumb',
        notes: ['A4', 'Bb4', 'A4', 'Bb4', 'Bb4'],
      },
      {
        id: 'l5-gs',
        title: 'New note: G♯ / A♭',
        subtitle: 'One key, two names. The small key just below the A key',
        notes: ['G4', 'G#4', 'A4', 'G#4', 'G4'],
      },
      {
        id: 'l5-cs',
        title: 'New note: C♯',
        subtitle: 'Play C, then add the left pinky key just below your ring finger',
        notes: ['C4', 'C#4', 'D4', 'C#4', 'C4'],
      },
      {
        id: 'l5-eb',
        title: 'New note: E♭',
        subtitle: 'Play D, then press the lowest side key with your right index',
        notes: ['D4', 'Eb4', 'E4', 'Eb4', 'D4'],
      },
      {
        id: 'l5-chromatic',
        title: 'Chromatic scale',
        subtitle: 'Every half step from C up to B♭, and back down',
        notes: [
          'C4', 'C#4', 'D4', 'Eb4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'Bb4',
          'A4', 'G#4', 'G4', 'F#4', 'F4', 'E4', 'Eb4', 'D4', 'C#4', 'C4',
        ],
      },
    ],
  },
  {
    id: 'chalumeau',
    title: 'Low register',
    summary: 'Low notes that use your right pinky keys.',
    level: 'intermediate',
    lessons: [
      {
        id: 'l4-g3',
        title: 'Low G',
        subtitle: 'Every hole covered',
        notes: ['G3', 'G3', 'G3', 'G3'],
      },
      {
        id: 'l4-f3',
        title: 'Low F and E',
        subtitle: 'Your first time using the pinky levers',
        notes: ['G3', 'F3', 'E3', 'F3', 'G3'],
      },
      {
        id: 'l4-scale',
        title: 'Low scale',
        subtitle: 'From low E up to low B',
        notes: ['E3', 'F3', 'G3', 'A3', 'B3', 'A3', 'G3', 'F3', 'E3'],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Intermediate and Pro
// ---------------------------------------------------------------------------
//
// Past the method book the material is scales, arpeggios and patterns, which
// are better generated than typed: a scale typed by hand is where a wrong
// accidental hides.

const MIDI_NOTE: Record<number, string> = Object.fromEntries(FINGERINGS.map((f) => [f.writtenMidi, f.note]));
const LOW = 52; // E3
const HIGH = 84; // C6
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11];
const names = (midis: number[]) => midis.map((m) => MIDI_NOTE[m]);
const upDown = (midis: number[]) => [...midis, ...midis.slice(0, -1).reverse()];

/** Every scale note from `from` up to `to`, both inside the instrument's range. */
function scaleNotes(tonicPc: number, steps: number[], from: number, to: number): number[] {
  const out: number[] = [];
  for (let m = Math.max(LOW, from); m <= Math.min(HIGH, to); m++) {
    if (steps.includes((((m - tonicPc) % 12) + 12) % 12)) out.push(m);
  }
  return out;
}

/** A scale up and back, from the lowest tonic at or above `from` for `octaves`. */
function scale(tonicPc: number, steps: number[], from: number, octaves: number): string[] {
  let tonic = from;
  while (tonic % 12 !== tonicPc) tonic++;
  return names(upDown(scaleNotes(tonicPc, steps, tonic, tonic + 12 * octaves)));
}

/** A scale in thirds: 1-3, 2-4, 3-5 … up, then straight back down. */
function thirds(tonicPc: number, steps: number[], from: number, octaves: number): string[] {
  let tonic = from;
  while (tonic % 12 !== tonicPc) tonic++;
  const s = scaleNotes(tonicPc, steps, tonic, tonic + 12 * octaves);
  const out: number[] = [];
  for (let i = 0; i + 2 < s.length; i++) out.push(s[i], s[i + 2]);
  return names([...out, ...s.slice(0, -1).reverse()]);
}

/** A broken chord up and back. `shape` is semitones above the root within one octave. */
function arpeggio(root: number, shape: number[], octaves: number): string[] {
  const up: number[] = [];
  for (let o = 0; o < octaves; o++) shape.forEach((s) => up.push(root + 12 * o + s));
  up.push(root + 12 * octaves);
  return names(upDown(up.filter((m) => m >= LOW && m <= HIGH)));
}

const chromatic = (from: number, to: number) => names(upDown(Array.from({ length: to - from + 1 }, (_, i) => from + i)));

COURSES.push(
  {
    id: 'the-break',
    title: 'Crossing the break',
    summary: 'From A up to B: one key becomes nine fingers.',
    level: 'intermediate',
    lessons: [
      { id: 'l6-b4', title: 'Your first B', subtitle: 'Low E fingering, plus the register key', notes: ['E3', 'B4', 'E3', 'B4', 'B4'] },
      { id: 'l6-c5', title: 'High C', subtitle: 'Low F fingering, plus the register key', notes: ['F3', 'C5', 'F3', 'C5', 'C5'] },
      { id: 'l6-ab', title: 'A to B', subtitle: 'Keep your right hand down while you play A', notes: ['A4', 'B4', 'A4', 'B4', 'A4', 'B4'] },
      { id: 'l6-over', title: 'Over and back', subtitle: 'G, A, then across to B and C', notes: ['G4', 'A4', 'B4', 'C5', 'B4', 'A4', 'G4'] },
      { id: 'l6-d5', title: 'Up to D', subtitle: 'Three clarion notes in a row', notes: ['B4', 'C5', 'D5', 'C5', 'B4', 'C5', 'D5'] },
    ],
  },
  {
    id: 'clarion',
    title: 'Clarion register',
    summary: 'The singing middle of the clarinet, C up to top C.',
    level: 'intermediate',
    lessons: [
      { id: 'l7-efg', title: 'E, F and G', subtitle: 'Lift one right-hand finger at a time', notes: ['D5', 'E5', 'F5', 'G5', 'F5', 'E5', 'D5'] },
      { id: 'l7-scale', title: 'C major, upstairs', subtitle: 'The five-note scale, an octave higher', notes: ['C5', 'D5', 'E5', 'F5', 'G5', 'F5', 'E5', 'D5', 'C5'] },
      { id: 'l7-twelfths', title: 'Twelfths', subtitle: 'Same fingers, add the register key', notes: ['G3', 'D5', 'A3', 'E5', 'Bb3', 'F5', 'C4', 'G5'] },
      { id: 'l7-sharps', title: 'High F♯ and C♯', subtitle: 'The clarion sharps', notes: ['E5', 'F#5', 'G5', 'F#5', 'B4', 'C#5', 'D5', 'C#5'] },
      { id: 'l7-top', title: 'A, B and top C', subtitle: 'Fewer fingers, faster air', notes: ['G5', 'A5', 'B5', 'C6', 'B5', 'A5', 'G5'] },
    ],
  },
  {
    id: 'scales',
    title: 'Two-octave scales',
    summary: 'Both registers in one breath.',
    level: 'intermediate',
    lessons: [
      { id: 'l8-c', title: 'C major', subtitle: 'Two octaves, across the break', notes: scale(0, MAJOR, 60, 2) },
      { id: 'l8-g', title: 'G major', subtitle: 'One sharp: F♯', notes: scale(7, MAJOR, 55, 2) },
      { id: 'l8-f', title: 'F major', subtitle: 'One flat: B♭', notes: scale(5, MAJOR, 53, 2) },
      { id: 'l8-arp', title: 'C major arpeggio', subtitle: 'C, E, G all the way up', notes: arpeggio(60, [0, 4, 7], 2) },
    ],
  },
  {
    id: 'chromatic',
    title: 'Full chromatic',
    summary: 'Every key on the instrument, in order.',
    level: 'pro',
    lessons: [
      { id: 'l9-low', title: 'Low octave', subtitle: 'Low E up to E, by half steps', notes: chromatic(52, 64) },
      { id: 'l9-mid', title: 'Across the break', subtitle: 'E up to high E, by half steps', notes: chromatic(64, 76) },
      { id: 'l9-high', title: 'To the top', subtitle: 'High E up to top C', notes: chromatic(76, 84) },
      { id: 'l9-full', title: 'The whole clarinet', subtitle: 'Low E to top C and back', notes: chromatic(52, 84) },
    ],
  },
  {
    id: 'keys',
    title: 'More keys',
    summary: 'Scales with two and three sharps or flats.',
    level: 'pro',
    lessons: [
      { id: 'l10-d', title: 'D major', subtitle: 'Two sharps: F♯ and C♯', notes: scale(2, MAJOR, 62, 1).concat(scale(2, MAJOR, 62, 2).slice(1)) },
      { id: 'l10-bb', title: 'B♭ major', subtitle: 'Two flats: B♭ and E♭', notes: scale(10, MAJOR, 58, 2) },
      { id: 'l10-a', title: 'A major', subtitle: 'Three sharps', notes: scale(9, MAJOR, 57, 2) },
      { id: 'l10-eb', title: 'E♭ major', subtitle: 'Three flats', notes: scale(3, MAJOR, 63, 1) },
      { id: 'l10-am', title: 'A harmonic minor', subtitle: 'Watch the G♯', notes: scale(9, HARMONIC_MINOR, 57, 2) },
    ],
  },
  {
    id: 'patterns',
    title: 'Thirds and arpeggios',
    summary: 'The shapes real pieces are made of.',
    level: 'pro',
    lessons: [
      { id: 'l11-c3', title: 'C major in thirds', subtitle: 'Skip a note, step back', notes: thirds(0, MAJOR, 60, 2) },
      { id: 'l11-g3', title: 'G major in thirds', subtitle: 'The same pattern, one sharp', notes: thirds(7, MAJOR, 55, 2) },
      { id: 'l11-f3', title: 'F major in thirds', subtitle: 'The same pattern, one flat', notes: thirds(5, MAJOR, 53, 2) },
      { id: 'l11-arps', title: 'Major arpeggios', subtitle: 'G, C and F, two octaves each', notes: [...arpeggio(55, [0, 4, 7], 2), ...arpeggio(60, [0, 4, 7], 2), ...arpeggio(53, [0, 4, 7], 2)] },
      { id: 'l11-dom7', title: 'Dominant sevenths', subtitle: 'G7 and C7', notes: [...arpeggio(55, [0, 4, 7, 10], 2), ...arpeggio(60, [0, 4, 7, 10], 2)] },
    ],
  }
);

export const ALL_LESSONS: Lesson[] = COURSES.flatMap((c) => c.lessons);

export function findLesson(lessonId: string): Lesson | undefined {
  return ALL_LESSONS.find((l) => l.id === lessonId);
}

export function courseOfLesson(lessonId: string): Course | undefined {
  return COURSES.find((c) => c.lessons.some((l) => l.id === lessonId));
}

/**
 * Every written note the learner has met in a finished lesson. The library uses
 * this to say which songs are within reach.
 */
export function notesLearned(progress: Record<string, unknown>): Set<string> {
  const out = new Set<string>();
  ALL_LESSONS.forEach((lesson) => {
    if (progress[lesson.id]) lesson.notes.forEach((n) => out.add(n));
  });
  return out;
}

/** The lesson that follows this one, continuing into the next course. */
export function nextLesson(lessonId: string): Lesson | undefined {
  const index = ALL_LESSONS.findIndex((l) => l.id === lessonId);
  return index >= 0 ? ALL_LESSONS[index + 1] : undefined;
}
