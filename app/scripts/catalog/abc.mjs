/**
 * Reads the melody line of each tune in the Open Hymnal's ABC file.
 *
 * Only what that file uses is understood: one voice (the soprano), key
 * signatures, bar accidentals, ties, tuplets, chords (top note kept), broken
 * rhythm and inline M/L/K changes. Repeats are played once.
 */

const MAJOR_FIFTHS = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
const MODE_SHIFT = { maj: 0, ion: 0, min: -3, aeo: -3, m: -3, dor: -2, mix: -1, lyd: 1, phr: -4, loc: -5 };
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Key name to its count of sharps (negative for flats), or null if unreadable. */
export function fifthsOfKey(text) {
  const m = /^\s*([A-G])([#b]?)\s*([A-Za-z]*)/.exec(text ?? '');
  if (!m) return null;
  const base = MAJOR_FIFTHS[m[1] + m[2]];
  if (base === undefined) return null;
  const mode = m[3].toLowerCase().slice(0, 3);
  const shift = mode === '' ? 0 : mode === 'm' ? -3 : MODE_SHIFT[mode];
  return base + (shift ?? 0);
}

function signature(fifths) {
  const sig = {};
  if (fifths > 0) SHARP_ORDER.slice(0, fifths).forEach((l) => (sig[l] = 1));
  if (fifths < 0) FLAT_ORDER.slice(0, -fifths).forEach((l) => (sig[l] = -1));
  return sig;
}

function fraction(text, fallback = 1) {
  if (!text) return fallback;
  const m = /^(\d*)(\/*)(\d*)$/.exec(text);
  if (!m) return fallback;
  const num = m[1] ? parseInt(m[1], 10) : 1;
  if (!m[2]) return num;
  const den = m[3] ? parseInt(m[3], 10) : 2 ** m[2].length;
  return num / den;
}

function meterBeats(text) {
  const t = (text ?? '').trim();
  if (t === 'C') return { beats: 4, sig: '4/4' };
  if (t === 'C|') return { beats: 4, sig: '2/2' };
  const m = /^(\d+)\s*\/\s*(\d+)/.exec(t);
  if (!m) return { beats: 4, sig: '4/4', free: true };
  return { beats: (parseInt(m[1], 10) * 4) / parseInt(m[2], 10), sig: `${m[1]}/${m[2]}` };
}

/** Splits the file into tunes, keeping the %OH comment lines that precede each X:. */
export function splitTunes(text) {
  const tunes = [];
  let meta = {};
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const oh = /^%OH([A-Z]+)\s+(.*)$/.exec(raw);
    if (oh) {
      if (cur) {
        tunes.push(cur);
        cur = null;
        meta = {};
      }
      meta[oh[1]] = oh[2].trim();
      continue;
    }
    if (/^X:/.test(raw)) {
      if (cur) tunes.push(cur);
      cur = { x: raw.slice(2).trim(), meta, header: [], body: [] };
      meta = {};
      continue;
    }
    if (!cur) continue;
    if (/^%%newpage/.test(raw)) {
      tunes.push(cur);
      cur = null;
      continue;
    }
    if (/^\[V:/.test(raw) || cur.body.length) {
      if (/^\[V:/.test(raw)) cur.body.push(raw);
    } else {
      cur.header.push(raw);
    }
  }
  if (cur) tunes.push(cur);
  return tunes;
}

/**
 * One tune's melody as events: { midi | null, beats, bar }.
 * Returns null when the tune has no readable melody voice.
 */
export function parseHymn(tune) {
  const field = (k) => {
    const line = tune.header.find((l) => l.startsWith(`${k}:`));
    return line ? line.slice(2).replace(/%.*$/, '').trim() : undefined;
  };
  const title = field('T');
  const credits = tune.header.filter((l) => l.startsWith('C:')).map((l) => l.slice(2).trim());
  let unit = fraction((field('L') ?? '1/4').replace(/\s/g, ''), 0.25);
  let meter = meterBeats(field('M'));
  let fifths = fifthsOfKey(field('K')) ?? 0;
  const startFifths = fifths;
  let tempo = null;

  // The top voice: S1V1 where the staff is split, otherwise S1.
  const voices = new Set(tune.body.map((l) => /^\[V:\s*(\S+?)\]/.exec(l)?.[1]));
  const voice = voices.has('S1V1') ? 'S1V1' : voices.has('S1') ? 'S1' : null;
  if (!voice || !title) return null;
  const src = tune.body
    .filter((l) => new RegExp(`^\\[V:\\s*${voice}\\]`).test(l))
    .map((l) => l.replace(/^\[V:[^\]]*\]/, '').replace(/%.*$/, ''))
    .join(' | ');

  const events = [];
  let bar = 0;
  let barHasNotes = false;
  let sig = signature(fifths);
  let barAcc = {};
  let tuplet = null; // { left, scale }
  let tieOpen = false;
  let broken = 0; // multiplier for the next note from a preceding > or <

  const push = (midi, beats) => {
    if (tuplet) {
      beats *= tuplet.scale;
      if (--tuplet.left <= 0) tuplet = null;
    }
    if (broken) {
      beats *= broken;
      broken = 0;
    }
    const prev = events[events.length - 1];
    if (tieOpen && prev && prev.midi === midi && midi !== null) prev.beats += beats;
    else events.push({ midi, beats, bar });
    tieOpen = false;
    barHasNotes = true;
  };

  const readPitch = (s, i) => {
    let acc = null;
    while (s[i] === '^' || s[i] === '_' || s[i] === '=') {
      acc = (acc ?? 0) + (s[i] === '^' ? 1 : s[i] === '_' ? -1 : 0);
      if (s[i] === '=') acc = 0;
      i++;
    }
    const ch = s[i];
    if (!ch || !/[A-Ga-g]/.test(ch)) return null;
    i++;
    const letter = ch.toUpperCase();
    let octave = ch === letter ? 0 : 1;
    while (s[i] === ',' || s[i] === "'") {
      octave += s[i] === "'" ? 1 : -1;
      i++;
    }
    const key = `${letter}${octave}`;
    if (acc !== null) barAcc[key] = acc;
    const alter = barAcc[key] ?? sig[letter] ?? 0;
    const lm = /^[\d/]*/.exec(s.slice(i))[0];
    return { midi: 60 + 12 * octave + SEMI[letter] + alter, len: fraction(lm), next: i + lm.length };
  };

  for (let i = 0; i < src.length; ) {
    const ch = src[i];
    if (ch === '"') {
      const j = src.indexOf('"', i + 1);
      i = j < 0 ? src.length : j + 1;
    } else if (ch === '!') {
      const j = src.indexOf('!', i + 1);
      i = j < 0 ? src.length : j + 1;
    } else if (ch === '{') {
      const j = src.indexOf('}', i + 1);
      i = j < 0 ? src.length : j + 1;
    } else if (ch === '[' && /^\[[A-Za-z]:/.test(src.slice(i, i + 3))) {
      const j = src.indexOf(']', i);
      const k = src[i + 1];
      const v = src.slice(i + 3, j).trim();
      if (k === 'M') meter = meterBeats(v);
      else if (k === 'L') unit = fraction(v.replace(/\s/g, ''), unit);
      else if (k === 'K') {
        const f = fifthsOfKey(v);
        if (f !== null) {
          fifths = f;
          sig = signature(fifths);
        }
      } else if (k === 'Q') {
        const q = /(\d+)\s*\/\s*(\d+)\s*=\s*(\d+)/.exec(v);
        if (q && tempo === null) tempo = Math.round((parseInt(q[3], 10) * parseInt(q[1], 10) * 4) / parseInt(q[2], 10));
      }
      i = j < 0 ? src.length : j + 1;
    } else if (ch === '[' && /[\^_=A-Ga-g]/.test(src[i + 1] ?? '')) {
      // Chord: keep the top note, and the chord's own length.
      const j = src.indexOf(']', i);
      let p = i + 1;
      let top = null;
      let len = 1;
      while (p < j) {
        const n = readPitch(src, p);
        if (!n) {
          p++;
          continue;
        }
        if (top === null || n.midi > top) {
          top = n.midi;
          len = n.len;
        }
        p = n.next;
      }
      const lm = /^[\d/]*/.exec(src.slice(j + 1))[0];
      if (top !== null) push(top, len * fraction(lm) * unit * 4);
      i = j + 1 + lm.length;
    } else if (ch === '(' && /\d/.test(src[i + 1] ?? '')) {
      const p = parseInt(src[i + 1], 10);
      tuplet = { left: p, scale: p === 3 ? 2 / 3 : p === 2 ? 3 / 2 : p === 4 ? 3 / 4 : 2 / p };
      i += 2;
    } else if (ch === '|' || ch === ':' || (ch === '[' && src[i + 1] === '|') || (ch === ']' && true)) {
      // Any run of bar-line characters is one bar line.
      let j = i;
      while (j < src.length && /[|:\[\]]/.test(src[j]) && !/^\[[A-Za-z]:/.test(src.slice(j, j + 3))) j++;
      while (j < src.length && /\d/.test(src[j]) && /[|:\[]/.test(src[j - 1])) j++;
      if (barHasNotes) {
        bar++;
        barHasNotes = false;
      }
      barAcc = {};
      i = Math.max(j, i + 1);
    } else if (ch === 'z' || ch === 'x') {
      const lm = /^[\d/]*/.exec(src.slice(i + 1))[0];
      push(null, fraction(lm) * unit * 4);
      i += 1 + lm.length;
    } else if (ch === 'Z') {
      const lm = /^\d*/.exec(src.slice(i + 1))[0];
      push(null, (lm ? parseInt(lm, 10) : 1) * meter.beats);
      i += 1 + lm.length;
    } else if (ch === '-') {
      tieOpen = true;
      i++;
    } else if (ch === '>' || ch === '<') {
      const prev = events[events.length - 1];
      if (prev) {
        prev.beats *= ch === '>' ? 1.5 : 0.5;
        broken = ch === '>' ? 0.5 : 1.5;
      }
      i++;
    } else if (/[\^_=A-Ga-g]/.test(ch)) {
      const n = readPitch(src, i);
      if (n) {
        push(n.midi, n.len * unit * 4);
        i = n.next;
      } else i++;
    } else {
      i++;
    }
  }

  return {
    title,
    credits,
    meta: tune.meta,
    fifths: startFifths,
    tempo,
    beatsPerBar: meter.beats,
    timeSig: meter.sig,
    events,
  };
}
