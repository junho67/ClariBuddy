/**
 * A heard pitch, read as a written note on the learner's clarinet, for the
 * tuner and the warm-up. Pure, so it is tested without a microphone.
 */

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

/** Concert A the app tunes to. */
export const A4_HZ = 440;
/** Within this many cents of a note it reads as in tune (the tuner turns green). */
export const IN_TUNE_CENTS = 8;

export interface NoteReading {
  /** Written pitch, spelled as the fingering table spells it ('G4', 'Bb3'). */
  note: string;
  writtenMidi: number;
  /** How far from that note, -50 to 50. Positive is sharp. */
  cents: number;
  frequencyHz: number;
}

/** 'G4' for MIDI 67, with the spellings the fingering table uses. */
export function noteName(midi: number): string {
  return NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
}

/**
 * The frequency a written note sounds at, on an instrument that sounds
 * `transposition` semitones from what is written (-2 for a B♭ clarinet).
 */
export function writtenToSoundingHz(writtenMidi: number, transposition: number): number {
  return A4_HZ * Math.pow(2, (writtenMidi + transposition - 69) / 12);
}

/** The nearest written note to a heard frequency, and how far off it is. */
export function readPitch(frequencyHz: number, transposition: number): NoteReading {
  const written = 69 + 12 * Math.log2(frequencyHz / A4_HZ) - transposition;
  const writtenMidi = Math.round(written);
  return { note: noteName(writtenMidi), writtenMidi, cents: (written - writtenMidi) * 100, frequencyHz };
}

/** What to do with the barrel. */
export function tuningAdvice(cents: number): 'sharp' | 'flat' | 'ok' {
  if (cents > IN_TUNE_CENTS) return 'sharp';
  if (cents < -IN_TUNE_CENTS) return 'flat';
  return 'ok';
}
