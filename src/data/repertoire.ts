import { canonicalNote, FINGERING_BY_NOTE } from './fingerings';

/**
 * Concert repertoire: real pieces for players past the beginner course.
 *
 * Everything here is public domain (composer dead 70+ years, or traditional),
 * transcribed as the main melody in written pitch for B♭ clarinet, inside the
 * range the app has fingerings for (E3–C6). Long works are cut to their best-
 * known theme.
 *
 * Scores are written in a compact text form, one token per note:
 *
 *   <pitch><duration>[.]   e.g. E5q, F#4e., Bb4h, C6s
 *   r<duration>[.]         a rest
 *   |                      a bar line (sections are cut on bars)
 *
 * Durations: w whole, h half, q quarter, e eighth, s sixteenth; a trailing
 * dot adds half.
 */

export interface ScoreEvent {
  /** Written pitch, or null for a rest. */
  pitch: string | null;
  /** Length in quarter-note beats. */
  beats: number;
  /** Zero-based bar this event starts in. */
  bar: number;
}

export type StageId = 'room' | 'recital' | 'hall' | 'soloist';

export interface Stage {
  id: StageId;
  title: string;
  emoji: string;
  color: string;
}

export const STAGES: Stage[] = [
  { id: 'room', title: 'Practice Room', emoji: '🎒', color: '#6EE7B7' },
  { id: 'recital', title: 'Recital', emoji: '🎀', color: '#7CC4FF' },
  { id: 'hall', title: 'Concert Hall', emoji: '🏛️', color: '#C9A7FF' },
  { id: 'soloist', title: 'Soloist', emoji: '🌟', color: '#FFB86B' },
];

export interface Piece {
  id: string;
  title: string;
  composer: string;
  year: string;
  stage: StageId;
  /** 1–5. */
  level: number;
  /** Quarter notes per minute at full speed. */
  tempo: number;
  /** Beats per bar, in quarter notes (3/8 is 1.5). */
  beatsPerBar: number;
  timeSig: string;
  /** The one thing this piece trains, in a few words. */
  skill: string;
  score: string;
}

const DUR: Record<string, number> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };

/** Parses the compact score text. Throws on anything it doesn't understand. */
export function parseScore(text: string): ScoreEvent[] {
  const out: ScoreEvent[] = [];
  let bar = 0;
  for (const tok of text.trim().split(/\s+/)) {
    if (tok === '|') {
      bar++;
      continue;
    }
    const m = /^(r|[A-G](?:#|b)?\d)([whqes])(\.?)$/.exec(tok);
    if (!m) throw new Error(`Bad score token "${tok}"`);
    const beats = DUR[m[2]] * (m[3] ? 1.5 : 1);
    if (m[1] === 'r') {
      out.push({ pitch: null, beats, bar });
    } else {
      const pitch = canonicalNote(m[1]);
      if (!FINGERING_BY_NOTE[pitch]) throw new Error(`No fingering for ${m[1]}`);
      out.push({ pitch, beats, bar });
    }
  }
  return out;
}

export const PIECES: Piece[] = [
  // ---- Practice Room: real tunes, crossing the break ------------------------
  {
    id: 'ode-to-joy-full',
    title: 'Ode to Joy',
    composer: 'Beethoven',
    year: '1824',
    stage: 'room',
    level: 2,
    tempo: 100,
    beatsPerBar: 4,
    timeSig: '4/4',
    skill: 'Crossing the break',
    score: `B4q B4q C5q D5q | D5q C5q B4q A4q | G4q G4q A4q B4q | B4q. A4e A4h |
            B4q B4q C5q D5q | D5q C5q B4q A4q | G4q G4q A4q B4q | A4q. G4e G4h |
            A4q A4q B4q G4q | A4q B4e C5e B4q G4q | A4q B4e C5e B4q A4q | G4q A4q D4h |
            B4q B4q C5q D5q | D5q C5q B4q A4q | G4q G4q A4q B4q | A4q. G4e G4h`,
  },
  {
    id: 'minuet-in-g',
    title: 'Minuet in G',
    composer: 'Petzold (Bach notebook)',
    year: '1725',
    stage: 'room',
    level: 2,
    tempo: 110,
    beatsPerBar: 3,
    timeSig: '3/4',
    skill: 'Even eighth notes',
    score: `D5q G4e A4e B4e C5e | D5q G4q G4q | E5q C5e D5e E5e F#5e | G5q G4q G4q |
            C5q D5e C5e B4e A4e | B4q C5e B4e A4e G4e | F#4q G4e A4e B4e G4e | A4h. |
            D5q G4e A4e B4e C5e | D5q G4q G4q | E5q C5e D5e E5e F#5e | G5q G4q G4q |
            C5q D5e C5e B4e A4e | B4q C5e B4e A4e G4e | A4q B4e A4e G4e F#4e | G4h.`,
  },
  {
    id: 'goin-home',
    title: 'Largo — Goin’ Home',
    composer: 'Dvořák',
    year: '1893',
    stage: 'room',
    level: 2,
    tempo: 60,
    beatsPerBar: 4,
    timeSig: '4/4',
    skill: 'Long, singing tone',
    score: `E4q. G4e G4h | E4q. D4e C4h | D4q E4q G4q E4q | D4w |
            E4q. G4e G4h | E4q. D4e C4h | D4q E4q D4q C4q | C4w`,
  },
  {
    id: 'greensleeves',
    title: 'Greensleeves',
    composer: 'Traditional English',
    year: '1580',
    stage: 'room',
    level: 3,
    tempo: 96,
    beatsPerBar: 3,
    timeSig: '3/4',
    skill: 'Dotted rhythms, G♯',
    score: `C5h D5q | E5q. F5e E5q | D5h B4q | G4q. A4e B4q | C5h A4q | A4q. G#4e A4q | B4h G#4q | E4h A4q |
            C5h D5q | E5q. F5e E5q | D5h B4q | G4q. A4e B4q | C5q. B4e A4q | G#4q. F#4e G#4q | A4h. | A4h.`,
  },

  // ---- Recital: wider leaps, higher notes --------------------------------
  {
    id: 'canon-in-d',
    title: 'Canon in D',
    composer: 'Pachelbel',
    year: '1680',
    stage: 'recital',
    level: 3,
    tempo: 72,
    beatsPerBar: 4,
    timeSig: '4/4',
    skill: 'Smooth runs up high',
    score: `F#5h E5h | D5h C#5h | B4h A4h | B4h C#5h |
            D5q C#5q B4q A4q | G4q F#4q G4q E4q |
            D4e F#4e A4e G4e F#4e D4e F#4e E4e | D4e B3e D4e A4e G4e B4e A4e G4e |
            F#4e D4e E4e C#5e D5e F#5e A5e A4e | B4e G4e A4e F#4e D4e D5e D5e C#5e | D5w`,
  },
  {
    id: 'blue-danube',
    title: 'The Blue Danube',
    composer: 'J. Strauss II',
    year: '1866',
    stage: 'recital',
    level: 3,
    tempo: 150,
    beatsPerBar: 3,
    timeSig: '3/4',
    skill: 'Waltz lilt, leaps',
    score: `D4q D4q F#4q | A4h. | A4h A4q | F#4h F#4q | D4q D4q F#4q | A4h. | A4h A4q | G4h G4q |
            C#4q C#4q E4q | B4h. | B4h B4q | G4h G4q | C#4q C#4q E4q | B4h. | B4h B4q | F#4h F#4q |
            D4q D4q F#4q | A4q D5h | D5h D5q | A4h A4q | D4q D4q F#4q | A4q D5h | D5h D5q | B4h B4q | D4h.`,
  },
  {
    id: 'swan-lake',
    title: 'Swan Lake',
    composer: 'Tchaikovsky',
    year: '1876',
    stage: 'recital',
    level: 3,
    tempo: 76,
    beatsPerBar: 4,
    timeSig: '4/4',
    skill: 'Phrasing, low register',
    score: `F#4w | B3e C#4e D4e E4e F#4h | D4q F#4h. | D4q F#4h. | B3q D4q B3q G3q | D4w |
            F#4w | B3e C#4e D4e E4e F#4h | D4q F#4h. | D4q F#4h. | B3q D4q B3q G3q | B3w`,
  },
  {
    id: 'habanera',
    title: 'Habanera',
    composer: 'Bizet — Carmen',
    year: '1875',
    stage: 'recital',
    level: 4,
    tempo: 72,
    beatsPerBar: 2,
    timeSig: '2/4',
    skill: 'Chromatic slides',
    score: `D5q. C#5e | C5q C5q | B4q. Bb4e | A4q A4q | G#4e G4e F4e G4e | A4e G4e F4e E4e | F4q. E4e | D4h |
            D5q. C#5e | C5q C5q | B4q. Bb4e | A4q A4q | G#4e G4e F4e G4e | A4e G4e F4e E4e | F4q E4q | D4h`,
  },

  // ---- Concert Hall: speed and character ---------------------------------
  {
    id: 'eine-kleine',
    title: 'Eine kleine Nachtmusik',
    composer: 'Mozart',
    year: '1787',
    stage: 'hall',
    level: 4,
    tempo: 120,
    beatsPerBar: 4,
    timeSig: '4/4',
    skill: 'Crisp articulation',
    score: `G4q re D4e G4q re D4e | G4e D4e G4e B4e D5h | C5q re A4e C5q re A4e | C5e A4e F#4e A4e D4h |
            G4q G4e. B4s A4e. G4s G4e. F#4s | F#4q F#4e. A4s C5e. F#4s A4e. G4s |
            G4q G4e. B4s A4e. G4s G4e. F#4s | F#4q F#4e. A4s C5e. F#4s A4e. G4s | G4w`,
  },
  {
    id: 'fur-elise',
    title: 'Für Elise',
    composer: 'Beethoven',
    year: '1810',
    stage: 'hall',
    level: 4,
    tempo: 66,
    beatsPerBar: 1.5,
    timeSig: '3/8',
    skill: 'Fast half-steps',
    score: `E5s D#5s E5s D#5s E5s B4s | D5s C5s A4e rs C4s | E4s A4s B4e rs E4s | G#4s B4s C5e rs E4s |
            E5s D#5s E5s D#5s E5s B4s | D5s C5s A4e rs C4s | E4s A4s B4e rs E4s | C5s B4s A4q`,
  },
  {
    id: 'the-entertainer',
    title: 'The Entertainer',
    composer: 'Scott Joplin',
    year: '1902',
    stage: 'hall',
    level: 4,
    tempo: 80,
    beatsPerBar: 2,
    timeSig: '2/4',
    skill: 'Ragtime syncopation',
    score: `D5s D#5s E5s C5e E5s C5e | E5s C5q. rs | C5s D5s D#5s E5s C5s D5s E5e | B4s D5e. C5q |
            D4s D#4s E4s C5e E4s C5e | E4s C5q. rs | A4s G4s F#4s A4s C5s E5e D5s | C5s A4s D5q. | C5h`,
  },
  {
    id: 'mountain-king',
    title: 'In the Hall of the Mountain King',
    composer: 'Grieg',
    year: '1875',
    stage: 'hall',
    level: 4,
    tempo: 120,
    beatsPerBar: 4,
    timeSig: '4/4',
    skill: 'Staccato, two octaves',
    score: `B3e C#4e D4e E4e F#4e D4e F#4q | F4e C#4e F4q E4e C4e E4q |
            B3e C#4e D4e E4e F#4e D4e F#4e B4e | A4e F#4e D4e F#4e A4h |
            B4e C#5e D5e E5e F#5e D5e F#5q | F5e C#5e F5q E5e C5e E5q |
            B4e C#5e D5e E5e F#5e D5e F#5e B5e | A5e F#5e D5e F#5e A5h`,
  },

  // ---- Soloist: showpieces -------------------------------------------------
  {
    id: 'william-tell',
    title: 'William Tell Finale',
    composer: 'Rossini',
    year: '1829',
    stage: 'soloist',
    level: 5,
    tempo: 140,
    beatsPerBar: 2,
    timeSig: '2/4',
    skill: 'Galloping tonguing',
    score: `E4s E4s E4e E4s E4s E4e | E4s E4s E4e A4e B4e | C#5q A4q | E4s E4s E4e E4s E4s E4e |
            E4s E4s E4e C#5e A4e | E4q rq | E4s E4s E4e E4s E4s E4e | E4s E4s E4e A4e B4e |
            C#5q B4e C#5e | D5q C#5e B4e | A4q E5q | A4q rq`,
  },
  {
    id: 'can-can',
    title: 'Can-Can',
    composer: 'Offenbach',
    year: '1858',
    stage: 'soloist',
    level: 5,
    tempo: 140,
    beatsPerBar: 2,
    timeSig: '2/4',
    skill: 'Speed across registers',
    score: `C5q C5e D5e | F5e E5e D5e G5e | G5e G5e A5e E5e | F5e D5e D5e D5e |
            F5e E5e D5e C5e | C6e B5e A5e G5e | F5e E5e D5e C5e | C5q rq |
            C5q C5e D5e | F5e E5e D5e G5e | G5e G5e A5e E5e | F5e D5e D5e D5e |
            F5e E5e D5e C5e | G5e D5e E5e G5e | C5q C5q | C5q rq`,
  },
  {
    id: 'rondo-alla-turca',
    title: 'Rondo alla Turca',
    composer: 'Mozart',
    year: '1783',
    stage: 'soloist',
    level: 5,
    tempo: 120,
    beatsPerBar: 2,
    timeSig: '2/4',
    skill: 'Sixteenth turns, top C',
    score: `B4s A4s G#4s A4s C5e re | D5s C5s B4s C5s E5e re | F5s E5s D#5s E5s B5s A5s G#5s A5s |
            B5s A5s G#5s A5s C6q | A5e C6e B5e A5e | G5e A5e B5e A5e | G5e A5e B5e A5e | G5e F#5e E5q`,
  },
  {
    id: 'bumblebee',
    title: 'Flight of the Bumblebee',
    composer: 'Rimsky-Korsakov',
    year: '1900',
    stage: 'soloist',
    level: 5,
    tempo: 120,
    beatsPerBar: 2,
    timeSig: '2/4',
    skill: 'Chromatic speed',
    score: `E5s D#5s D5s C#5s C5s C#5s C5s B4s | Bb4s A4s G#4s G4s F#4s F4s E4s F4s |
            E4s D#4s D4s C#4s C4s C#4s D4s D#4s | E4s D#4s D4s C#4s C4s C#4s D4s D#4s |
            E4s F4s E4s D#4s D4s D#4s E4s F4s | E4s F4s E4s D#4s D4s D#4s E4s F4s |
            E4s F4s F#4s G4s G#4s A4s Bb4s B4s | C5s C#5s D5s D#5s E5q`,
  },
];

export const PIECE_BY_ID: Record<string, Piece> = Object.fromEntries(PIECES.map((p) => [p.id, p]));

const parsed = new Map<string, ScoreEvent[]>();
export function eventsOf(piece: Piece): ScoreEvent[] {
  if (!parsed.has(piece.id)) parsed.set(piece.id, parseScore(piece.score));
  return parsed.get(piece.id)!;
}

export function barCount(piece: Piece): number {
  const ev = eventsOf(piece);
  return ev.length ? ev[ev.length - 1].bar + 1 : 0;
}

/** Distinct written pitches, low to high. */
export function piecePitches(piece: Piece): string[] {
  const set = new Set(eventsOf(piece).map((e) => e.pitch).filter((p): p is string => !!p));
  return [...set].sort((a, b) => FINGERING_BY_NOTE[a].writtenMidi - FINGERING_BY_NOTE[b].writtenMidi);
}

// ---------------------------------------------------------------------------
// The per-piece path
// ---------------------------------------------------------------------------

export type StepKind = 'listen' | 'section' | 'connect' | 'perform';

export interface PieceStep {
  id: string;
  kind: StepKind;
  title: string;
  /** Bars [from, to) for section steps; the whole piece otherwise. */
  from: number;
  to: number;
  /** Fraction of full tempo this step is played at. */
  tempoScale: number;
}

/** Bars per learning section. */
const SECTION_BARS = 4;

/**
 * Listen → learn it in four-bar chunks → put it together slowly → perform it
 * at full speed for a medal.
 */
export function stepsOf(piece: Piece): PieceStep[] {
  const bars = barCount(piece);
  const steps: PieceStep[] = [{ id: 'listen', kind: 'listen', title: 'Listen', from: 0, to: bars, tempoScale: 1 }];
  for (let b = 0, n = 1; b < bars; b += SECTION_BARS, n++) {
    const to = Math.min(bars, b + SECTION_BARS);
    steps.push({ id: `s${n}`, kind: 'section', title: `Bars ${b + 1}–${to}`, from: b, to, tempoScale: 0.6 });
  }
  steps.push({ id: 'connect', kind: 'connect', title: 'All together', from: 0, to: bars, tempoScale: 0.75 });
  steps.push({ id: 'perform', kind: 'perform', title: 'Perform', from: 0, to: bars, tempoScale: 1 });
  return steps;
}

export function stepEvents(piece: Piece, step: PieceStep): ScoreEvent[] {
  return eventsOf(piece).filter((e) => e.bar >= step.from && e.bar < step.to);
}

/** Attempt key for one step, so the existing attempt log tracks it. */
export const stepKey = (pieceId: string, stepId: string) => `piece:${pieceId}:${stepId}`;

export type Medal = 'gold' | 'silver' | 'bronze';

/** Performance medal from wrong notes: none for gold, up to 3 for silver. */
export function medalFor(mistakes: number | undefined): Medal | null {
  if (mistakes === undefined) return null;
  if (mistakes === 0) return 'gold';
  if (mistakes <= 3) return 'silver';
  return 'bronze';
}

export const MEDAL_EMOJI: Record<Medal, string> = { gold: '🥇', silver: '🥈', bronze: '🥉' };
