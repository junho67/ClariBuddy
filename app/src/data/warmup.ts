import { FINGERINGS_IN_TEACHING_ORDER } from './fingerings';

/** How long each warm-up step waits for, in ms. */
export const WARM_UP = {
  /** In tune on the tuner. */
  tuneMs: 2000,
  /** On the long-tone note. */
  toneMs: 5000,
  /** On each note of the run, to count it as played. */
  noteMs: 250,
};

/** Notes every beginner can play: open G, then F and E under it. */
const FIRST_NOTES = ['E4', 'F4', 'G4'];

/**
 * The warm-up's notes: up and back down the first few notes the learner has
 * learned (the first four the book teaches), or E–F–G before they know
 * three. The first note is also the long tone.
 */
export function warmUpNotes(learned: Set<string>): string[] {
  const known = FINGERINGS_IN_TEACHING_ORDER.filter((f) => learned.has(f.note))
    .slice(0, 4)
    .sort((a, b) => a.writtenMidi - b.writtenMidi)
    .map((f) => f.note);
  const up = known.length >= 3 ? known : FIRST_NOTES;
  return [...up, ...up.slice(0, -1).reverse()];
}
