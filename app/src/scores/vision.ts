import { ScoreImportError, type RawEvent, type RawPart, type RawScore } from './types';

/**
 * What the score reader (server/omr-server.mjs) sends back for a photo or PDF:
 * each measure of each part as a line of tokens like `E5q F#4e. rq Bb3h~`.
 */
export interface VisionScore {
  title: string | null;
  composer: string | null;
  tempo: number | null;
  timeSignature: string;
  parts: { name: string; bbClarinet: boolean; measures: string[] }[];
}

const STEP_SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const DUR: Record<string, number> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
const TOKEN = /^(r|([A-G])(#|b|##|bb)?(-?\d))([whqes])(\.?)(3?)(~?)$/;

/**
 * The reader's answer as a RawScore. A token that can't be read is skipped
 * rather than failing the whole page — the learner can fix the bar afterwards.
 */
export function visionToRaw(v: VisionScore): RawScore {
  const parts: RawPart[] = v.parts.map((p, i) => {
    const events: RawEvent[] = [];
    let tiedFrom: RawEvent | null = null;
    p.measures.forEach((measure, bar) => {
      for (const tok of measure.trim().split(/\s+/)) {
        const m = TOKEN.exec(tok);
        if (!m) continue;
        const [, head, step, acc = '', octave, dur, dot, triplet, tie] = m;
        const beats = DUR[dur] * (dot ? 1.5 : 1) * (triplet ? 2 / 3 : 1);
        let fileMidi: number | null = null;
        if (head !== 'r') {
          const alter = acc === '#' ? 1 : acc === '##' ? 2 : acc === 'b' ? -1 : acc === 'bb' ? -2 : 0;
          fileMidi = 12 * (Number(octave) + 1) + STEP_SEMITONE[step] + alter;
        }
        if (tiedFrom && tiedFrom.fileMidi === fileMidi && fileMidi !== null) {
          tiedFrom.beats += beats;
        } else {
          const e: RawEvent = {
            fileMidi,
            // A B♭ part is printed a whole step above what it sounds.
            soundingMidi: fileMidi === null ? null : fileMidi - (p.bbClarinet ? 2 : 0),
            beats,
            bar,
          };
          events.push(e);
          tiedFrom = null;
          if (tie) tiedFrom = e;
          continue;
        }
        if (!tie) tiedFrom = null;
      }
    });
    return { id: `V${i + 1}`, name: p.name || `Part ${i + 1}`, bbTransposed: p.bbClarinet, events };
  });

  const withNotes = parts.filter((p) => p.events.some((e) => e.fileMidi !== null));
  if (!withNotes.length) throw new ScoreImportError('No notes could be read from this image.');
  return { title: v.title, composer: v.composer, tempo: v.tempo, parts: withNotes };
}
