/**
 * Clarinet family members a learner might own. The app teaches Bb fingerings;
 * the others share the same Boehm fingering but transpose differently, so the
 * choice changes which sounding pitch the tuner listens for.
 */
export interface Instrument {
  id: string;
  /** Short name shown under the 3D model. */
  name: string;
  /** Sub-label, as on the reference device picker. */
  detail: string;
  /** Semitones the instrument sounds below its written pitch. */
  transposition: number;
  /** Relative length, used to size the 3D model on the picker. */
  scale: number;
  /** Sorted easiest-first; the first entry is what most beginners have. */
  common: boolean;
}

export const INSTRUMENTS: Instrument[] = [
  {
    id: 'bb-soprano',
    name: 'B♭ clarinet',
    detail: 'The standard soprano clarinet most people play',
    transposition: -2,
    scale: 1,
    common: true,
  },
  {
    id: 'a-soprano',
    name: 'A clarinet',
    detail: 'For orchestra · a little longer than the B♭',
    transposition: -3,
    scale: 1.06,
    common: false,
  },
  {
    id: 'eb-sopranino',
    name: 'E♭ clarinet',
    detail: 'The smallest, highest one',
    transposition: 3,
    scale: 0.72,
    common: false,
  },
  {
    id: 'bass',
    name: 'Bass clarinet',
    detail: 'An octave lower, deep and warm',
    transposition: -14,
    scale: 1.55,
    common: false,
  },
];

export const DEFAULT_INSTRUMENT = INSTRUMENTS[0];

export function findInstrument(id: string | null | undefined): Instrument {
  return INSTRUMENTS.find((i) => i.id === id) ?? DEFAULT_INSTRUMENT;
}
