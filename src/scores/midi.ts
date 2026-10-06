import { ScoreImportError, type RawEvent, type RawPart, type RawScore } from './types';

/**
 * Reads the melody out of a Standard MIDI File.
 *
 * MIDI has no notation in it — just keys going down and up — so each track
 * (or, in a single-track file, each channel) is turned back into a line: notes
 * snapped to a sixteenth grid, the top note of anything struck together, and
 * the gaps between notes made into rests. The drum channel is skipped.
 */

interface NoteSpan {
  midi: number;
  start: number;
  end: number;
}

interface Track {
  name: string | null;
  /** Notes per channel, so a format-0 file can still be split by instrument. */
  byChannel: Map<number, NoteSpan[]>;
}

const DRUM_CHANNEL = 9;

class Reader {
  pos = 0;
  constructor(readonly b: Uint8Array) {}
  u8() {
    if (this.pos >= this.b.length) throw new ScoreImportError('This MIDI file ends too early.');
    return this.b[this.pos++];
  }
  u16() {
    return (this.u8() << 8) | this.u8();
  }
  u32() {
    return ((this.u8() << 24) >>> 0) + (this.u8() << 16) + (this.u8() << 8) + this.u8();
  }
  vlq() {
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const c = this.u8();
      n = (n << 7) | (c & 0x7f);
      if (!(c & 0x80)) return n;
    }
    return n;
  }
  str(len: number) {
    const s = String.fromCharCode(...this.b.subarray(this.pos, this.pos + len));
    this.pos += len;
    return s;
  }
}

export function parseMidi(bytes: Uint8Array): RawScore {
  const r = new Reader(bytes);
  if (r.str(4) !== 'MThd') throw new ScoreImportError('This file is not a MIDI file.');
  const headerLen = r.u32();
  const headerEnd = r.pos + headerLen;
  r.u16(); // format: 0 and 1 read the same way here
  const trackCount = r.u16();
  const division = r.u16();
  if (division & 0x8000) throw new ScoreImportError('This MIDI file uses SMPTE timing, which isn’t supported.');
  const tpq = division;
  r.pos = headerEnd;

  let tempo: number | null = null;
  let beatsPerBar = 4;
  let title: string | null = null;
  const tracks: Track[] = [];

  for (let t = 0; t < trackCount && r.pos < bytes.length; t++) {
    const tag = r.str(4);
    const len = r.u32();
    const end = r.pos + len;
    if (tag !== 'MTrk') {
      r.pos = end;
      continue;
    }
    const track: Track = { name: null, byChannel: new Map() };
    const open = new Map<number, number>(); // (channel << 8 | key) -> start tick
    let tick = 0;
    let status = 0;

    const noteOff = (ch: number, key: number) => {
      const id = (ch << 8) | key;
      const start = open.get(id);
      if (start === undefined) return;
      open.delete(id);
      const list = track.byChannel.get(ch) ?? [];
      list.push({ midi: key, start, end: tick });
      track.byChannel.set(ch, list);
    };

    while (r.pos < end) {
      tick += r.vlq();
      let b = r.u8();
      if (b === 0xff) {
        const type = r.u8();
        const l = r.vlq();
        const dataStart = r.pos;
        if (type === 0x03) {
          const name = r.str(l).trim();
          if (t === 0 && !title) title = name || null;
          track.name = name || null;
        } else if (type === 0x51 && tempo === null && l === 3) {
          const us = (r.u8() << 16) | (r.u8() << 8) | r.u8();
          tempo = Math.round(60_000_000 / us);
        } else if (type === 0x58 && l >= 2) {
          const nn = r.u8();
          const dd = r.u8();
          if (tick === 0) beatsPerBar = (nn * 4) / 2 ** dd;
        }
        r.pos = dataStart + l;
        continue;
      }
      if (b === 0xf0 || b === 0xf7) {
        r.pos += r.vlq();
        continue;
      }
      if (b & 0x80) {
        status = b;
        b = r.u8();
      } else if (!status) {
        throw new ScoreImportError('This MIDI file is damaged.');
      }
      const kind = status & 0xf0;
      const ch = status & 0x0f;
      // Program change and channel pressure carry one data byte; the rest two.
      const d2 = kind === 0xc0 || kind === 0xd0 ? 0 : r.u8();
      if (kind === 0x90 && d2 > 0) {
        noteOff(ch, b); // a re-strike ends the previous one
        open.set((ch << 8) | b, tick);
      } else if (kind === 0x80 || kind === 0x90) {
        noteOff(ch, b);
      }
    }
    for (const id of Array.from(open.keys())) noteOff(id >> 8, id & 0xff);
    r.pos = end;
    tracks.push(track);
  }

  const parts: RawPart[] = [];
  const grid = tpq / 4;
  const ticksPerBar = tpq * beatsPerBar;
  const multiChannel = tracks.length === 1;
  for (const track of tracks) {
    for (const [ch, spans] of track.byChannel) {
      if (ch === DRUM_CHANNEL || !spans.length) continue;
      const events = toLine(spans, grid, tpq, ticksPerBar);
      const n = parts.length + 1;
      const name = track.name && !multiChannel ? track.name : multiChannel ? `Channel ${ch + 1}` : `Track ${n}`;
      parts.push({ id: `T${n}`, name, bbTransposed: false, events });
    }
  }
  if (!parts.length) throw new ScoreImportError('No notes were found in this MIDI file.');
  return { title, composer: null, tempo, parts };
}

/** One monophonic line from overlapping note spans, with rests in the gaps. */
function toLine(spans: NoteSpan[], grid: number, tpq: number, ticksPerBar: number): RawEvent[] {
  const snap = (t: number) => Math.round(t / grid) * grid;
  // Top note per onset.
  const byStart = new Map<number, NoteSpan>();
  for (const s of spans) {
    const start = snap(s.start);
    const cur = byStart.get(start);
    if (!cur || s.midi > cur.midi) byStart.set(start, { midi: s.midi, start, end: Math.max(snap(s.end), start + grid) });
  }
  const notes = Array.from(byStart.values()).sort((a, b) => a.start - b.start);

  const events: RawEvent[] = [];
  let cursor = 0;
  notes.forEach((n, i) => {
    if (n.start > cursor) {
      events.push({ fileMidi: null, soundingMidi: null, beats: (n.start - cursor) / tpq, bar: Math.floor(cursor / ticksPerBar) });
    }
    const next = notes[i + 1]?.start ?? Infinity;
    const end = Math.min(n.end, next);
    events.push({ fileMidi: n.midi, soundingMidi: n.midi, beats: (end - n.start) / tpq, bar: Math.floor(n.start / ticksPerBar) });
    cursor = end;
  });
  return events;
}
