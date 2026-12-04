/**
 * Addressable elements of the Boehm mechanism.
 *
 * T / L* / R* are the seven finger holes; `p*` are the little-finger levers,
 * which exist in duplicate on both clusters — the side named here is the one
 * the reference chart uses. LpGs is the odd one out: it is the C♯/G♯ key, the
 * left little finger's own key just below the L3 ring (C♯4 and high G♯), and
 * has no twin on the right. ThA / ThGs are the throat A and G# keys, REG the
 * register key, and RS4 the lowest right-hand side key (side E♭/B♭).
 */
export type KeyId =
  | 'T'
  | 'L1'
  | 'L2'
  | 'L3'
  | 'R1'
  | 'R2'
  | 'R3'
  | 'LpE'
  | 'LpF'
  | 'LpFs'
  | 'LpGs'
  | 'RpE'
  | 'RpF'
  | 'RpFs'
  | 'RpGs'
  | 'ThA'
  | 'ThGs'
  | 'RS4'
  | 'REG';

export interface FingeringNote {
  /** Written pitch name as it appears on the score, e.g. 'G4'. */
  note: string;
  /** How the note is spoken about in lessons — the book calls E4 simply "E". */
  label: string;
  /** MIDI number of the written pitch (not the sounding pitch — see below). */
  writtenMidi: number;
  keys: KeyId[];
  /** Shorthand: `T 123|123`, `-` for an open hole, letters for side keys. */
  notation: string;
}

/**
 * Fingerings for the notes taught in Band Beginnings — Clarinet Book, in the
 * order that book introduces them (E, D, C, then F, G, then A, then low B),
 * cross-checked against the Woodwind Fingering Guide's Boehm chart:
 * https://www.wfg.woodwind.org/clarinet/cl_bas_1.html
 *
 * The book's own diagram is thumb + left 1-2-3 + right 1-2-3, which maps
 * directly onto T / L1-L3 / R1-R3 here.
 */
export const FINGERINGS: FingeringNote[] = [
  // Chalumeau register, below the staff.
  { note: 'E3', label: 'Low E', writtenMidi: 52, notation: 'T 123E|123', keys: ['T', 'L1', 'L2', 'L3', 'LpE', 'R1', 'R2', 'R3'] },
  { note: 'F3', label: 'Low F', writtenMidi: 53, notation: 'T 123|123F', keys: ['T', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3', 'RpF'] },
  { note: 'F#3', label: 'Low F♯', writtenMidi: 54, notation: 'T 123F#|123', keys: ['T', 'L1', 'L2', 'L3', 'LpFs', 'R1', 'R2', 'R3'] },
  { note: 'G3', label: 'Low G', writtenMidi: 55, notation: 'T 123|123', keys: ['T', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3'] },
  { note: 'G#3', label: 'Low G♯', writtenMidi: 56, notation: 'T 123|123G#', keys: ['T', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3', 'RpGs'] },
  { note: 'A3', label: 'Low A', writtenMidi: 57, notation: 'T 123|12-', keys: ['T', 'L1', 'L2', 'L3', 'R1', 'R2'] },
  { note: 'Bb3', label: 'Low B♭', writtenMidi: 58, notation: 'T 123|1--', keys: ['T', 'L1', 'L2', 'L3', 'R1'] },
  // The book's "Low B".
  { note: 'B3', label: 'Low B', writtenMidi: 59, notation: 'T 123|-2-', keys: ['T', 'L1', 'L2', 'L3', 'R2'] },

  // The five notes the book starts with, plus throat A.
  { note: 'C4', label: 'C', writtenMidi: 60, notation: 'T 123|---', keys: ['T', 'L1', 'L2', 'L3'] },
  { note: 'D4', label: 'D', writtenMidi: 62, notation: 'T 12-|---', keys: ['T', 'L1', 'L2'] },
  { note: 'E4', label: 'E', writtenMidi: 64, notation: 'T 1--|---', keys: ['T', 'L1'] },
  { note: 'F4', label: 'F', writtenMidi: 65, notation: 'T ---|---', keys: ['T'] },
  { note: 'G4', label: 'G', writtenMidi: 67, notation: '----|---', keys: [] },
  { note: 'A4', label: 'A', writtenMidi: 69, notation: '--A-|---', keys: ['ThA'] },

  // Chromatic notes inside the chalumeau / throat range (advanced repertoire).
  { note: 'C#4', label: 'C♯', writtenMidi: 61, notation: 'T 123C#|---', keys: ['T', 'L1', 'L2', 'L3', 'LpGs'] },
  { note: 'Eb4', label: 'E♭', writtenMidi: 63, notation: 'T 12-|4---', keys: ['T', 'L1', 'L2', 'RS4'] },
  { note: 'F#4', label: 'F♯', writtenMidi: 66, notation: '1--|---', keys: ['L1'] },
  { note: 'G#4', label: 'G♯', writtenMidi: 68, notation: 'G#---|---', keys: ['ThGs'] },
  { note: 'Bb4', label: 'B♭', writtenMidi: 70, notation: 'R A---|---', keys: ['REG', 'ThA'] },

  // Clarion register: the chalumeau fingering plus the register key, a
  // twelfth higher. Woodwind Fingering Guide, cl_bas_2.
  { note: 'B4', label: 'B', writtenMidi: 71, notation: 'RT 123E|123', keys: ['REG', 'T', 'L1', 'L2', 'L3', 'LpE', 'R1', 'R2', 'R3'] },
  { note: 'C5', label: 'High C', writtenMidi: 72, notation: 'RT 123|123F', keys: ['REG', 'T', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3', 'RpF'] },
  { note: 'C#5', label: 'High C♯', writtenMidi: 73, notation: 'RT 123|123F#', keys: ['REG', 'T', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3', 'RpFs'] },
  { note: 'D5', label: 'High D', writtenMidi: 74, notation: 'RT 123|123', keys: ['REG', 'T', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3'] },
  { note: 'Eb5', label: 'High E♭', writtenMidi: 75, notation: 'RT 123|123G#', keys: ['REG', 'T', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3', 'RpGs'] },
  { note: 'E5', label: 'High E', writtenMidi: 76, notation: 'RT 123|12-', keys: ['REG', 'T', 'L1', 'L2', 'L3', 'R1', 'R2'] },
  { note: 'F5', label: 'High F', writtenMidi: 77, notation: 'RT 123|1--', keys: ['REG', 'T', 'L1', 'L2', 'L3', 'R1'] },
  { note: 'F#5', label: 'High F♯', writtenMidi: 78, notation: 'RT 123|-2-', keys: ['REG', 'T', 'L1', 'L2', 'L3', 'R2'] },
  { note: 'G5', label: 'High G', writtenMidi: 79, notation: 'RT 123|---', keys: ['REG', 'T', 'L1', 'L2', 'L3'] },
  { note: 'G#5', label: 'High G♯', writtenMidi: 80, notation: 'RT 123C#|---', keys: ['REG', 'T', 'L1', 'L2', 'L3', 'LpGs'] },
  { note: 'A5', label: 'High A', writtenMidi: 81, notation: 'RT 12-|---', keys: ['REG', 'T', 'L1', 'L2'] },
  { note: 'Bb5', label: 'High B♭', writtenMidi: 82, notation: 'RT 12-|4---', keys: ['REG', 'T', 'L1', 'L2', 'RS4'] },
  { note: 'B5', label: 'High B', writtenMidi: 83, notation: 'RT 1--|---', keys: ['REG', 'T', 'L1'] },
  { note: 'C6', label: 'Top C', writtenMidi: 84, notation: 'RT ---|---', keys: ['REG', 'T'] },
];

/**
 * Enharmonic spellings mapped onto the one the table uses, so a score can be
 * written in whatever spelling its key wants.
 */
const ENHARMONIC: Record<string, string> = {
  Gb3: 'F#3', 'A#3': 'Bb3', Ab3: 'G#3', Db4: 'C#4', 'D#4': 'Eb4', Gb4: 'F#4', Ab4: 'G#4', 'A#4': 'Bb4',
  Cb5: 'B4', 'B#4': 'C5', Db5: 'C#5', 'D#5': 'Eb5', Fb5: 'E5', 'E#5': 'F5', Gb5: 'F#5', Ab5: 'G#5',
  'A#5': 'Bb5', Cb6: 'B5', 'B#5': 'C6', 'E#4': 'F4', Fb4: 'E4', 'E#3': 'F3', 'B#3': 'C4', Cb4: 'B3',
};

/** The table's spelling for a written pitch, or the pitch itself if unknown. */
export function canonicalNote(note: string): string {
  return ENHARMONIC[note] ?? note;
}

export const FINGERING_BY_NOTE: Record<string, FingeringNote> = Object.fromEntries(
  FINGERINGS.map((f) => [f.note, f])
);

/**
 * The order the method book introduces notes in: its five-note scale first,
 * then A and low B, then the chalumeau register below. The fingering explorer
 * lists notes this way so the note a learner is on in the book is the one they
 * find first — listing E3 before E4 sends them to the wrong E entirely.
 */
const TEACHING_ORDER = [
  'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B3',
  'A3', 'Bb3', 'G3', 'G#3', 'F#3', 'F3', 'E3',
  // Beyond the book: the chromatic notes, then the clarion register.
  'C#4', 'Eb4', 'F#4', 'G#4', 'Bb4',
  'B4', 'C5', 'C#5', 'D5', 'Eb5', 'E5', 'F5', 'F#5', 'G5', 'G#5', 'A5', 'Bb5', 'B5', 'C6',
];

export const FINGERINGS_IN_TEACHING_ORDER: FingeringNote[] = TEACHING_ORDER.map(
  (note) => FINGERING_BY_NOTE[note]
).filter(Boolean);

/** A Bb clarinet sounds a major second (2 semitones) below its written pitch. */
const BB_CLARINET_TRANSPOSITION_SEMITONES = -2;

/**
 * Converts a written-pitch MIDI number to the frequency the instrument
 * actually produces, so mic input (real, sounding pitch) can be compared
 * against the note printed on the score (written pitch).
 */
export function writtenMidiToSoundingFrequencyHz(writtenMidi: number): number {
  const soundingMidi = writtenMidi + BB_CLARINET_TRANSPOSITION_SEMITONES;
  return 440 * Math.pow(2, (soundingMidi - 69) / 12);
}
