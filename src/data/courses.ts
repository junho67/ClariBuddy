import type { ExperienceLevel } from '../navigation/types';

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
  /** Courses above the learner's level are shown but marked as a stretch. */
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
        subtitle: 'Play C, then add the left pinky lever',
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
    title: 'Low register (bonus)',
    summary: 'Low notes that use your right pinky keys. Try these once you finish the book.',
    level: 'experienced',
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
