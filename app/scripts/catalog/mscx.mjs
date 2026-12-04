/**
 * Reads the vocal line out of a MuseScore 3 .mscx file (OpenScore Lieder).
 *
 * The voice is staff 1; only its first voice is read. Grace notes are
 * dropped, ties joined, chords reduced to their top note and tuplets scaled.
 */

const BEATS = { long: 16, breve: 8, whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125, '64th': 0.0625, '128th': 0.03125 };
const GRACE = /^(acciaccatura|appoggiatura|grace\w*)$/;

export function parseMscx(xml) {
  // The staff with the music is the <Staff id="1"> that is not inside <Part>.
  const partsEnd = xml.lastIndexOf('</Part>');
  const start = xml.indexOf('<Staff id="1">', partsEnd < 0 ? 0 : partsEnd);
  if (start < 0) return null;
  const end = xml.indexOf('<Staff id="2">', start);
  const body = xml.slice(start, end < 0 ? xml.length : end);

  const voiceName = /<trackName>([^<]*)<\/trackName>/.exec(xml)?.[1] ?? '';
  const instrument = /<instrumentId>([^<]*)<\/instrumentId>/.exec(xml)?.[1] ?? '';
  const titleText = /<style>Title<\/style>[\s\S]*?<text>([\s\S]*?)<\/text>/.exec(body)?.[1];

  const events = [];
  let bar = -1;
  let voiceNo = 0;
  let fifths = null;
  let sigN = 4;
  let sigD = 4;
  let firstSig = null;
  let tempo = null;
  const tuplets = [];
  let sawNote = false;

  const tag = /<(\/?)([A-Za-z0-9_]+)([^>]*?)(\/?)>([^<]*)/g;
  const stack = [];
  /** The Chord or Rest being read. */
  let item = null;
  let note = null;
  let pendingTuplet = null;
  let tieSpanner = false;
  let m;

  const dotted = (base, dots) => base * (2 - 1 / 2 ** dots);
  const scale = () => tuplets.reduce((s, t) => s * t, 1);

  while ((m = tag.exec(body))) {
    const [, closing, name, attrs, selfClose, text] = m;
    const value = text.trim();
    if (!closing) {
      const parent = stack[stack.length - 1];
      if (name === 'Measure') {
        bar++;
        voiceNo = 0;
      } else if (name === 'voice') {
        voiceNo++;
      } else if (name === 'Spanner') {
        tieSpanner = /type="Tie"/.test(attrs);
      } else if (voiceNo === 1) {
        if (name === 'Chord' && voiceNo === 1) item = { kind: 'chord', type: 'quarter', dots: 0, notes: [], grace: false };
        else if (name === 'Rest' && voiceNo === 1) item = { kind: 'rest', type: 'quarter', dots: 0, measure: null };
        else if (name === 'Tuplet' && voiceNo === 1 && !item) pendingTuplet = { normal: 2, actual: 3 };
        else if (name === 'endTuplet' && voiceNo === 1) tuplets.pop();
        else if (pendingTuplet && name === 'normalNotes') pendingTuplet.normal = parseInt(value, 10);
        else if (pendingTuplet && name === 'actualNotes') pendingTuplet.actual = parseInt(value, 10);
        else if (item && name === 'durationType' && parent === (item.kind === 'chord' ? 'Chord' : 'Rest')) item.type = value;
        else if (item && name === 'dots' && (parent === 'Chord' || parent === 'Rest')) item.dots = parseInt(value, 10) || 0;
        else if (item && name === 'duration' && parent === 'Rest') item.measure = value;
        else if (item && item.kind === 'chord' && parent === 'Chord' && GRACE.test(name)) item.grace = true;
        else if (item && name === 'Note') note = { pitch: null, tieIn: false };
        else if (note && name === 'pitch') note.pitch = parseInt(value, 10);
        else if (note && name === 'prev' && tieSpanner) note.tieIn = true;
        else if (name === 'accidental' && parent === 'KeySig' && voiceNo <= 1) {
          if (fifths === null) fifths = parseInt(value, 10) || 0;
        } else if (name === 'sigN' && parent === 'TimeSig') sigN = parseInt(value, 10) || sigN;
        else if (name === 'sigD' && parent === 'TimeSig') {
          sigD = parseInt(value, 10) || sigD;
          if (!firstSig || !sawNote) firstSig = { n: sigN, d: sigD };
        } else if (name === 'tempo' && parent === 'Tempo' && tempo === null) tempo = Math.round(parseFloat(value) * 60);
      }
      if (!selfClose) stack.push(name);
    } else {
      stack.pop();
      if (name === 'Spanner') tieSpanner = false;
      if (name === 'Tuplet' && pendingTuplet) {
        tuplets.push(pendingTuplet.normal / pendingTuplet.actual);
        pendingTuplet = null;
      } else if (name === 'Note' && note && item) {
        if (note.pitch !== null) item.notes.push(note);
        note = null;
      } else if (name === 'Chord' && item?.kind === 'chord') {
        if (!item.grace && item.notes.length) {
          const top = item.notes.reduce((a, b) => (b.pitch > a.pitch ? b : a));
          const beats = dotted(BEATS[item.type] ?? 1, item.dots) * scale();
          const prev = events[events.length - 1];
          if (top.tieIn && prev && prev.midi === top.pitch) prev.beats += beats;
          else events.push({ midi: top.pitch, beats, bar });
          sawNote = true;
        }
        item = null;
      } else if (name === 'Rest' && item?.kind === 'rest') {
        let beats;
        if (item.type === 'measure') {
          const f = /^(\d+)\/(\d+)$/.exec(item.measure ?? '');
          beats = f ? (parseInt(f[1], 10) * 4) / parseInt(f[2], 10) : (sigN * 4) / sigD;
        } else beats = dotted(BEATS[item.type] ?? 1, item.dots) * scale();
        events.push({ midi: null, beats, bar });
        item = null;
      } else if (name === 'voice') {
        tuplets.length = 0;
      }
    }
  }

  const sig = firstSig ?? { n: 4, d: 4 };
  return {
    title: titleText?.replace(/<[^>]+>/g, '').trim(),
    voiceName,
    instrument,
    fifths: fifths ?? 0,
    tempo,
    beatsPerBar: (sig.n * 4) / sig.d,
    timeSig: `${sig.n}/${sig.d}`,
    events,
  };
}
