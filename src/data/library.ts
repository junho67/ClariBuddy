import { FINGERING_BY_NOTE } from './fingerings';

/**
 * Practice repertoire.
 *
 * Every melody here is traditional or long out of copyright, transcribed into
 * the clarinet's *written* pitch (the app compares against written pitch and
 * transposes for the instrument). All of them sit inside the range the lessons
 * teach, so the library can tell a learner exactly which notes they still need.
 */
export interface Song {
  id: string;
  title: string;
  /** Where the tune comes from — shown under the title. */
  origin: string;
  /** 1 = first tunes, 2 = needs the full five-note scale, 3 = goes below C. */
  difficulty: 1 | 2 | 3;
  tags: string[];
  /** Written notes, in order. */
  notes: string[];
}

export const SONGS: Song[] = [
  {
    id: 'hot-cross-buns',
    title: 'Hot Cross Buns',
    origin: 'English folk',
    difficulty: 1,
    tags: ['3 notes', 'First song'],
    notes: ['E4','D4','C4','E4','D4','C4','C4','C4','C4','C4','D4','D4','D4','D4','E4','D4','C4'],
  },
  {
    id: 'merrily',
    title: 'Merrily We Roll Along',
    origin: 'American folk',
    difficulty: 1,
    tags: ['3 notes'],
    notes: ['E4','D4','C4','D4','E4','E4','E4','D4','D4','D4','E4','E4','E4','E4','D4','C4','D4','E4','E4','E4','E4','D4','D4','E4','D4','C4'],
  },
  {
    id: 'mary-lamb',
    title: 'Mary Had a Little Lamb',
    origin: 'American folk',
    difficulty: 1,
    tags: ['3 notes', 'Kids song'],
    notes: ['E4','D4','C4','D4','E4','E4','E4','D4','D4','D4','E4','G4','G4','E4','D4','C4','D4','E4','E4','E4','E4','D4','D4','E4','D4','C4'],
  },
  {
    id: 'au-claire',
    title: 'Au Clair de la Lune',
    origin: 'French folk',
    difficulty: 1,
    tags: ['3 notes', 'Kids song'],
    notes: ['C4','C4','C4','D4','E4','D4','C4','E4','D4','D4','C4','C4','C4','C4','D4','E4','D4','C4','E4','D4','D4','C4'],
  },
  {
    id: 'aunt-rhody',
    title: 'Go Tell Aunt Rhody',
    origin: 'American folk',
    difficulty: 1,
    tags: ['4 notes'],
    notes: ['E4','E4','D4','C4','D4','E4','F4','G4','G4','F4','E4','D4','C4','C4','D4','E4','D4','C4'],
  },
  {
    id: 'lightly-row',
    title: 'Lightly Row',
    origin: 'German folk',
    difficulty: 2,
    tags: ['5 notes'],
    notes: ['G4','E4','E4','F4','D4','D4','C4','D4','E4','F4','G4','G4','G4','G4','E4','E4','F4','D4','D4','C4','E4','G4','G4','E4'],
  },
  {
    id: 'ode-to-joy',
    title: 'Ode to Joy',
    origin: 'Beethoven · Symphony No. 9',
    difficulty: 2,
    tags: ['5 notes', 'Classical'],
    notes: ['E4','E4','F4','G4','G4','F4','E4','D4','C4','C4','D4','E4','E4','D4','D4','E4','E4','F4','G4','G4','F4','E4','D4','C4','C4','D4','E4','D4','C4','C4'],
  },
  {
    id: 'twinkle',
    title: 'Twinkle, Twinkle, Little Star',
    origin: 'French folk',
    difficulty: 2,
    tags: ['6 notes', 'Kids song'],
    notes: ['C4','C4','G4','G4','A4','A4','G4','F4','F4','E4','E4','D4','D4','C4','G4','G4','F4','F4','E4','E4','D4','G4','G4','F4','F4','E4','E4','D4','C4','C4','G4','G4','A4','A4','G4','F4','F4','E4','E4','D4','D4','C4'],
  },
  {
    id: 'old-macdonald',
    title: 'Old MacDonald Had a Farm',
    origin: 'American folk',
    difficulty: 2,
    tags: ['6 notes', 'Kids song'],
    notes: ['C4','C4','C4','G4','A4','A4','G4','E4','E4','D4','D4','C4','G4','C4','C4','C4','G4','A4','A4','G4','E4','E4','D4','D4','C4'],
  },
  {
    id: 'london-bridge',
    title: 'London Bridge',
    origin: 'English folk',
    difficulty: 2,
    tags: ['5 notes', 'Kids song'],
    notes: ['G4','A4','G4','F4','E4','F4','G4','D4','E4','F4','E4','F4','G4','G4','A4','G4','F4','E4','F4','G4','D4','G4','E4','C4'],
  },
  {
    id: 'saints',
    title: 'When the Saints Go Marching In',
    origin: 'American gospel',
    difficulty: 2,
    tags: ['5 notes', 'Jazz'],
    notes: ['C4','E4','F4','G4','C4','E4','F4','G4','C4','E4','F4','G4','E4','C4','E4','D4','E4','E4','D4','C4','C4','E4','G4','G4','F4','E4','F4','E4','C4','D4','C4'],
  },
  {
    id: 'row-boat',
    title: 'Row, Row, Row Your Boat',
    origin: 'English folk',
    difficulty: 2,
    tags: ['5 notes', 'Round'],
    notes: ['C4','C4','C4','D4','E4','E4','D4','E4','F4','G4','C4','C4','C4','G4','G4','G4','E4','E4','E4','C4','C4','C4','G4','F4','E4','D4','C4'],
  },
  {
    id: 'jingle-bells',
    title: 'Jingle Bells',
    origin: 'Pierpont',
    difficulty: 2,
    tags: ['6 notes', 'Winter'],
    notes: ['E4','E4','E4','E4','E4','E4','E4','G4','C4','D4','E4','F4','F4','F4','F4','F4','E4','E4','E4','E4','D4','D4','E4','D4','G4'],
  },
  {
    id: 'oh-susanna',
    title: 'Oh! Susanna',
    origin: 'Stephen Foster',
    difficulty: 2,
    tags: ['6 notes'],
    notes: ['C4','D4','E4','G4','G4','A4','G4','E4','C4','D4','E4','E4','D4','C4','D4','C4','D4','E4','G4','G4','A4','G4','E4','C4','D4','E4','E4','D4','D4','C4'],
  },
  {
    id: 'camptown',
    title: 'Camptown Races',
    origin: 'Stephen Foster',
    difficulty: 2,
    tags: ['6 notes'],
    notes: ['G4','G4','E4','G4','A4','G4','E4','E4','D4','E4','G4','G4','E4','G4','A4','G4','E4','E4','D4','C4'],
  },
  {
    id: 'aura-lee',
    title: 'Aura Lee',
    origin: 'American folk',
    difficulty: 2,
    tags: ['6 notes', 'Slow'],
    notes: ['C4','E4','E4','F4','G4','G4','A4','A4','G4','F4','E4','D4','C4','D4','E4','E4','D4','C4','C4','E4','E4','F4','G4','G4','A4','A4','G4','F4','E4','D4','C4'],
  },
  {
    id: 'yankee-doodle',
    title: 'Yankee Doodle',
    origin: 'American folk',
    difficulty: 3,
    tags: ['Uses low B'],
    notes: ['C4','C4','D4','E4','C4','E4','D4','G4','C4','C4','D4','E4','C4','B3','C4','C4','D4','E4','F4','E4','D4','C4','B3','G4','A4','B3','C4','C4'],
  },
  {
    id: 'this-old-man',
    title: 'This Old Man',
    origin: 'English folk',
    difficulty: 2,
    tags: ['6 notes'],
    notes: ['G4','E4','G4','G4','E4','G4','A4','G4','F4','E4','D4','E4','F4','G4','C4','C4','C4','D4','E4','F4','G4','C4','D4','E4','F4','G4'],
  },
  {
    id: 'amazing-grace',
    title: 'Amazing Grace',
    origin: 'John Newton · hymn',
    difficulty: 3,
    tags: ['Low register', 'Slow'],
    notes: ['G3','C4','E4','C4','E4','D4','C4','A3','G3','G3','C4','E4','C4','E4','D4','G4','G4','E4','C4','E4','C4','A3','G3','G3','C4','E4','C4','E4','D4','C4'],
  },
  {
    id: 'frere-jacques',
    title: 'Frère Jacques',
    origin: 'French folk',
    difficulty: 3,
    tags: ['Low register', 'Round'],
    notes: ['C4','D4','E4','C4','C4','D4','E4','C4','E4','F4','G4','E4','F4','G4','G4','A4','G4','F4','E4','C4','G4','A4','G4','F4','E4','C4','C4','G3','C4','C4','G3','C4'],
  },
];

export const SONG_BY_ID: Record<string, Song> = Object.fromEntries(SONGS.map((s) => [s.id, s]));

/** Distinct notes a song needs, in pitch order. */
export function notesUsed(song: Song): string[] {
  const seen = Array.from(new Set(song.notes));
  return seen.sort(
    (a, b) => (FINGERING_BY_NOTE[a]?.writtenMidi ?? 0) - (FINGERING_BY_NOTE[b]?.writtenMidi ?? 0)
  );
}

/** Rough playing time, assuming a steady beat per note. */
export function estimatedSeconds(song: Song): number {
  return Math.round(song.notes.length * 0.85);
}

export const ALL_TAGS: string[] = Array.from(new Set(SONGS.flatMap((s) => s.tags))).sort();
