import { ScoreImportError, type RawEvent, type RawPart, type RawScore } from './types';

/**
 * Reads the melody out of a partwise MusicXML score.
 *
 * React Native has no DOMParser, and MusicXML only needs a handful of
 * elements, so this walks the text with patterns rather than building a tree.
 * Per part it keeps a single line: the first voice on the first staff, the
 * top note of every chord, tied notes joined into one. Grace notes and other
 * voices are dropped; repeats are played through once, as printed.
 */

const STEP_SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e] ?? m;
    })
    .trim();
}

/** Text of the first <tag> inside `xml`, or null. */
function text(xml: string, tag: string): string | null {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  return m ? decode(m[1]) : null;
}

function num(xml: string, tag: string): number | null {
  const t = text(xml, tag);
  const n = t === null ? NaN : Number(t);
  return Number.isFinite(n) ? n : null;
}

function has(xml: string, tag: string): boolean {
  return new RegExp(`<${tag}[\\s/>]`).test(xml);
}

/** Every `<tag ...>body</tag>` in order, with its attribute string. */
function* elements(xml: string, tag: string): Generator<{ attrs: string; body: string }> {
  const re = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) yield { attrs: m[1] ?? '', body: m[2] };
}

function attr(attrs: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(attrs) ?? new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`).exec(attrs);
  return m ? m[1] : null;
}

export function parseMusicXml(xml: string): RawScore {
  if (/<score-timewise[\s>]/.test(xml)) {
    throw new ScoreImportError('This MusicXML is "timewise"; export it again as a regular (partwise) MusicXML.');
  }
  if (!/<score-partwise[\s>]/.test(xml)) {
    throw new ScoreImportError('This file is not a MusicXML score.');
  }

  const names: Record<string, string> = {};
  for (const sp of elements(xml, 'score-part')) {
    const id = attr(sp.attrs, 'id');
    if (id) names[id] = text(sp.body, 'part-name') || text(sp.body, 'instrument-name') || id;
  }

  const title = text(xml, 'work-title') || text(xml, 'movement-title');
  let composer: string | null = null;
  for (const c of elements(xml, 'creator')) {
    if (attr(c.attrs, 'type') === 'composer') composer = decode(c.body);
  }
  const tempoAttr = /<sound\s[^>]*\btempo\s*=\s*"([\d.]+)"/.exec(xml);
  const tempo = tempoAttr ? Math.round(Number(tempoAttr[1])) : null;

  const parts: RawPart[] = [];
  for (const p of elements(xml, 'part')) {
    const id = attr(p.attrs, 'id') ?? `P${parts.length + 1}`;
    const part = readPart(id, names[id] ?? id, p.body);
    if (part.events.some((e) => e.fileMidi !== null)) parts.push(part);
  }
  if (!parts.length) throw new ScoreImportError('No notes were found in this score.');
  return { title, composer, tempo, parts };
}

function readPart(id: string, name: string, body: string): RawPart {
  let divisions = 1;
  /** Semitones from written to sounding pitch, octave changes included. */
  let transpose = 0;
  let bbTransposed = false;
  let voice: string | null = null;
  const events: RawEvent[] = [];
  /** A tie start whose continuation hasn't arrived yet, by file pitch. */
  let openTie: number | null = null;

  let bar = 0;
  for (const measure of elements(body, 'measure')) {
    // Attributes and notes, in document order: a key or clef change mid-bar
    // still applies to the notes after it.
    for (const el of measure.body.matchAll(/<(attributes|note)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)) {
      const [, kind, inner] = el;
      if (kind === 'attributes') {
        divisions = num(inner, 'divisions') ?? divisions;
        const t = /<transpose(?:\s[^>]*)?>([\s\S]*?)<\/transpose>/.exec(inner);
        if (t) {
          const chromatic = num(t[1], 'chromatic') ?? 0;
          transpose = chromatic + 12 * (num(t[1], 'octave-change') ?? 0);
          bbTransposed = chromatic === -2;
        }
        continue;
      }

      if (has(inner, 'grace') || has(inner, 'cue')) continue;
      const staff = text(inner, 'staff');
      if (staff && staff !== '1') continue;
      const v = text(inner, 'voice') ?? '1';
      voice ??= v;
      if (v !== voice) continue;

      const beats = (num(inner, 'duration') ?? 0) / divisions;
      const isChord = has(inner, 'chord');
      const isRest = has(inner, 'rest');
      const pitch = /<pitch>([\s\S]*?)<\/pitch>/.exec(inner);
      let fileMidi: number | null = null;
      if (pitch && !isRest) {
        const step = text(pitch[1], 'step') ?? 'C';
        const octave = num(pitch[1], 'octave') ?? 4;
        const alter = Math.round(num(pitch[1], 'alter') ?? 0);
        fileMidi = 12 * (octave + 1) + (STEP_SEMITONE[step] ?? 0) + alter;
      }

      if (isChord) {
        // A chord's notes share the first one's slot; the line keeps the top.
        const prev = events[events.length - 1];
        if (prev && fileMidi !== null && (prev.fileMidi === null || fileMidi > prev.fileMidi)) {
          prev.fileMidi = fileMidi;
          prev.soundingMidi = fileMidi + transpose;
        }
        continue;
      }

      const tieStop = /<tie\s[^>]*type\s*=\s*"stop"/.test(inner);
      const tieStart = /<tie\s[^>]*type\s*=\s*"start"/.test(inner);
      const prev = events[events.length - 1];
      if (tieStop && prev && openTie !== null && openTie === fileMidi) {
        prev.beats += beats;
      } else if (beats > 0) {
        events.push({
          fileMidi,
          soundingMidi: fileMidi === null ? null : fileMidi + transpose,
          beats,
          bar,
        });
      }
      openTie = tieStart ? fileMidi : null;
    }
    bar++;
  }

  return { id, name, bbTransposed, events };
}
