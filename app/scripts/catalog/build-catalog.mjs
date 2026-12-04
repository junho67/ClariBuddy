/**
 * Builds the song catalog (src/generated/catalog.ts).
 *
 * Sources, all free to ship:
 *   - scripts/catalog/classics.mjs   well-known tunes typed in by hand
 *   - Open Hymnal Project (ABC)      hymn tunes marked public domain
 *   - OpenScore Lieder Corpus (mscx) art songs, released CC0
 *
 * Each melody is cut to a playable excerpt, moved into the written range of
 * the level it suits, graded, and filed under Beginner, Intermediate or Pro.
 * A hundred per level are free; the rest belong to ClariBuddy Plus.
 *
 * The two downloaded sources are not kept in the repo. To rebuild:
 *
 *   node scripts/catalog/build-catalog.mjs \
 *     --hymnal <OpenHymnal.abc> --lieder <dir of .mscx + _index.json + _composers.yaml>
 *
 * Get them from http://openhymnal.org and https://github.com/OpenScore/Lieder.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitTunes, parseHymn } from './abc.mjs';
import { parseMscx } from './mscx.mjs';
import { CLASSICS } from './classics.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), [])
);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '../../src/generated/catalog.ts');

/** Written range, as MIDI numbers: low E to the top of each level. */
const LOW_E = 52;
const TIERS = [
  { id: 'beginner', hi: 70, maxNotes: 64, free: 95, premium: 200 },
  { id: 'intermediate', hi: 79, maxNotes: 96, free: 100, premium: 250 },
  { id: 'pro', hi: 84, maxNotes: 128, free: 100, premium: 250 },
];
/** Composers must have died by this year (life + 70) for a worldwide release. */
const PD_DEATH_YEAR = 1955;

const DUR = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const BLACK = new Set([1, 3, 6, 8, 10]);

// ---------------------------------------------------------------------------
// Reading the sources
// ---------------------------------------------------------------------------

function parseCompact(text) {
  const events = [];
  let bar = 0;
  for (const tok of text.trim().split(/\s+/)) {
    if (tok === '|') {
      bar++;
      continue;
    }
    const m = /^(r|[A-G](?:#|b)?\d)([whqes])(\.?)$/.exec(tok);
    if (!m) throw new Error(`Bad token "${tok}"`);
    const beats = DUR[m[2]] * (m[3] ? 1.5 : 1);
    if (m[1] === 'r') events.push({ midi: null, beats, bar });
    else {
      const p = /^([A-G])(#|b)?(\d)$/.exec(m[1]);
      events.push({ midi: 12 * (parseInt(p[3], 10) + 1) + SEMI[p[1]] + (p[2] === '#' ? 1 : p[2] === 'b' ? -1 : 0), beats, bar });
    }
  }
  return events;
}

function meterOf(sig) {
  const [n, d] = sig.split('/').map(Number);
  return (n * 4) / d;
}

function loadClassics() {
  return CLASSICS.map((c) => {
    const events = parseCompact(c.score);
    const beatsPerBar = meterOf(c.timeSig);
    // Catch typing slips: every full bar must add up.
    const sums = new Map();
    events.forEach((e) => sums.set(e.bar, (sums.get(e.bar) ?? 0) + e.beats));
    const last = events[events.length - 1].bar;
    for (const [b, s] of sums) {
      if (b !== 0 && b !== last && Math.abs(s - beatsPerBar) > 1e-6) throw new Error(`${c.id}: bar ${b + 1} has ${s} beats`);
      if (s - beatsPerBar > 1e-6) throw new Error(`${c.id}: bar ${b + 1} is too long (${s})`);
    }
    return {
      id: c.id, title: c.title, by: c.by, kind: /folk|carol|gospel/i.test(c.by) ? 'folk' : 'classical',
      fame: 100 + c.famous, tempo: c.tempo, timeSig: c.timeSig, beatsPerBar, fifths: 0, events, whole: true,
    };
  });
}

const FAMOUS_HYMNS = [
  'amazing grace', 'joy to the world', 'silent night', 'o come, all ye faithful', 'hark! the herald', 'away in a manger',
  'the first noel', 'angels we have heard', 'o little town', 'it came upon', 'we three kings', 'what child is this',
  'god rest ye', 'o holy night', 'holy, holy, holy', 'a mighty fortress', 'be thou my vision', 'come, thou fount',
  'it is well', 'nearer, my god', 'rock of ages', 'abide with me', 'fairest lord jesus', 'for the beauty of the earth',
  'all creatures of our god', 'praise to the lord', 'now thank we all', 'crown him with many crowns',
  'christ the lord is risen', 'when i survey', 'what a friend', 'blessed assurance', 'just as i am', 'o come, o come',
  'go tell it', 'were you there', 'jesus loves me', "this is my father's world", 'onward, christian soldiers',
  'all hail the power', 'o for a thousand', 'o sacred head', 'joyful, joyful', 'angels from the realms', 'good christian',
  'once in royal', 'o christmas tree', 'the holly and the ivy', 'ding dong', 'lo, how a rose', 'in the bleak',
  'come, ye thankful', 'we gather together', 'my country', 'battle hymn', 'swing low', 'eternal father',
  'praise god, from whom', 'all people that on earth', 'jerusalem', 'love divine', 'immortal, invisible',
];

function personName(text) {
  if (!text) return null;
  const first = text.split(';')[0].replace(/\(.*?\)/g, '').trim();
  if (!first || /^(unknown|none|anonymous)$/i.test(first)) return null;
  const m = /^([^,]+),\s*(.+)$/.exec(first);
  // "Surname, Given" is turned round; "Day's Psalter, 1563" is a book, not a person.
  if (m && /^(\d|from\b)/i.test(m[2])) return m[1].trim();
  return (m ? `${m[2]} ${m[1]}` : first).replace(/\s+/g, ' ').trim();
}

function loadHymns(file) {
  if (!file) return [];
  const out = [];
  for (const t of splitTunes(fs.readFileSync(file, 'latin1'))) {
    const h = parseHymn(t);
    if (!h) continue;
    const rights = h.credits.find((c) => /^copyright/i.test(c)) ?? '';
    // The tune itself must be marked public domain.
    if (!/^copyright:?\s*(public domain|music[^.]*public domain|words and music,? public domain|melody,? public domain|tune public domain)/i.test(rights)) continue;
    const died = Math.max(0, ...[...(h.meta.COMPOSER ?? '').matchAll(/-(\d{4})\)/g)].map((m) => parseInt(m[1], 10)));
    if (died > PD_DEATH_YEAR) continue;
    if (/\b(19[3-9]\d|20\d\d)\b/.test(h.credits.find((c) => /^Music:/i.test(c)) ?? '')) continue;
    const tuneName = /Music:\s*'([^']+)'/.exec(h.credits.join(' '))?.[1];
    let composer = personName(h.meta.COMPOSER);
    if (composer) {
      // "Wittenberg, 1533 from Klug's Geistliche Lieder" → the book alone.
      composer = composer.replace(/^.*\bfrom\s+/, '');
      if (/^[A-Z][a-z]+$/.test(composer) && !/\s/.test(composer)) composer = `${composer} traditional`;
      if (composer.length > 38) composer = `${composer.slice(0, 36).trim()}…`;
    }
    const title = h.title.replace(/\s+/g, ' ').trim();
    const famous = FAMOUS_HYMNS.some((f) => title.toLowerCase().startsWith(f));
    out.push({
      id: `oh-${t.x.replace(/\D/g, '')}`,
      title,
      by: composer ?? (tuneName ? `Traditional (${tuneName})` : 'Traditional'),
      kind: 'hymn',
      fame: famous ? 80 : 40 - Math.min(5, parseInt(h.meta.COMPLEXITY ?? '3', 10)),
      tempo: h.tempo ?? 96,
      timeSig: h.timeSig,
      beatsPerBar: h.beatsPerBar,
      fifths: h.fifths,
      events: h.events,
      whole: true,
    });
  }
  return out;
}

const FAMOUS_COMPOSERS = [
  'Schubert', 'Schumann', 'Brahms', 'Mozart', 'Beethoven', 'Mendelssohn', 'Hensel', 'Fauré', 'Debussy', 'Wolf', 'Liszt',
  'Chopin', 'Strauss', 'Grieg', 'Tchaikovsky', 'Dvořák', 'Mahler', 'Wagner', 'Haydn', 'Bizet', 'Berlioz', 'Elgar',
  'Chaminade', 'Franz', 'Loewe', 'Saint-Saëns', 'Gounod', 'Massenet', 'Duparc', 'Chausson', 'Satie', 'Rachmaninoff',
  'Mussorgsky', 'Rimsky-Korsakov', 'Sullivan', 'Foster', 'Schoenberg', 'Zemlinsky', 'Reger', 'Cornelius', 'Jensen',
];

function loadLieder(dir) {
  if (!dir) return [];
  const index = JSON.parse(fs.readFileSync(path.join(dir, '_index.json'), 'utf8'));
  // composers.yaml is flat enough to read with two regexes.
  const died = {};
  const names = {};
  const yaml = fs.readFileSync(path.join(dir, '_composers.yaml'), 'utf8');
  for (const block of yaml.split(/\n(?=\d+:\n)/)) {
    const p = /\n\s+path:\s*(.+)/.exec(block)?.[1]?.trim();
    if (!p) continue;
    died[p] = parseInt(/\n\s+died:\s*(\d+)/.exec(block)?.[1] ?? '0', 10);
    names[p] = /\n\s+name:\s*(.+)/.exec(block)?.[1]?.trim();
  }
  const out = [];
  for (const it of index) {
    if (!died[it.composer] || died[it.composer] > PD_DEATH_YEAR) continue;
    let x;
    try {
      x = parseMscx(fs.readFileSync(path.join(dir, `${it.id}.mscx`), 'utf8'));
    } catch {
      continue;
    }
    if (!x || !/^(voice|wind|strings)/.test(x.instrument || 'voice')) continue;
    const by = names[it.composer] ?? it.composer.split(',_').reverse().join(' ').replace(/_/g, ' ');
    const song = it.song.replace(/^\d+[a-z]?[_.\s]+/, '').replace(/_/g, ' ').trim();
    const set = it.set === '_' ? null : it.set.replace(/_/g, ' ');
    const rank = FAMOUS_COMPOSERS.findIndex((c) => by.includes(c));
    out.push({
      id: it.id,
      title: song,
      by,
      from: set,
      kind: 'song',
      fame: rank < 0 ? 20 : 70 - rank,
      tempo: x.tempo ?? 90,
      timeSig: x.timeSig,
      beatsPerBar: x.beatsPerBar,
      fifths: x.fifths,
      events: x.events,
      whole: false,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Shaping a melody into something to practice
// ---------------------------------------------------------------------------

/** Drops the silence around the melody and shortens long rests inside it. */
function tidy(tune) {
  let ev = tune.events.map((e) => ({ ...e }));
  while (ev.length && ev[0].midi === null) ev.shift();
  while (ev.length && ev[ev.length - 1].midi === null) ev.pop();
  // Join neighbouring rests, then cap each at one bar.
  const joined = [];
  for (const e of ev) {
    const prev = joined[joined.length - 1];
    if (e.midi === null && prev && prev.midi === null) prev.beats += e.beats;
    else joined.push(e);
  }
  joined.forEach((e) => {
    if (e.midi === null) e.beats = Math.min(e.beats, Math.max(1, Math.min(tune.beatsPerBar, 4)));
  });
  // Bars count from the first one that is left.
  const first = joined[0]?.bar ?? 0;
  let last = -1;
  let n = -1;
  joined.forEach((e) => {
    if (e.bar !== last) {
      last = e.bar;
      n++;
    }
    e.bar = n;
  });
  void first;
  return joined;
}

/**
 * The opening of a melody, up to `maxNotes`, ending on a bar line. Among the
 * bar lines in reach it prefers one after a long note or before a rest, which
 * is where a phrase is most likely to end.
 */
function excerpt(events, maxNotes) {
  const notes = events.filter((e) => e.midi !== null).length;
  if (notes <= maxNotes) return events;
  let count = 0;
  let best = null;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.midi !== null) count++;
    if (count > maxNotes) break;
    const next = events[i + 1];
    if (!next || next.bar === e.bar) continue;
    if (count < maxNotes * 0.45) continue;
    const lastNote = [...events.slice(0, i + 1)].reverse().find((x) => x.midi !== null);
    const score = (next.midi === null ? 3 : 0) + (e.midi === null ? 3 : 0) + Math.min(3, lastNote?.beats ?? 0) + count / maxNotes;
    if (!best || score >= best.score) best = { i, score };
  }
  if (!best) {
    // No bar line in reach: cut on the note.
    let c = 0;
    const cut = events.findIndex((e) => e.midi !== null && ++c === maxNotes);
    return events.slice(0, cut + 1);
  }
  const out = events.slice(0, best.i + 1);
  while (out.length && out[out.length - 1].midi === null) out.pop();
  return out;
}

function features(events, fifths) {
  const notes = events.filter((e) => e.midi !== null);
  const pitches = notes.map((n) => n.midi);
  const lo = Math.min(...pitches);
  const hi = Math.max(...pitches);
  let leap = 0;
  for (let i = 1; i < pitches.length; i++) leap += Math.abs(pitches[i] - pitches[i - 1]);
  // Notes outside the key the piece is written in.
  const tonic = (((fifths * 7) % 12) + 12) % 12;
  const scale = new Set([0, 2, 4, 5, 7, 9, 11].map((s) => (s + tonic) % 12));
  const chrom = notes.filter((n) => !scale.has(n.midi % 12)).length / notes.length;
  const fast = notes.filter((n) => n.beats < 0.45).length / notes.length;
  const veryFast = notes.filter((n) => n.beats < 0.24).length / notes.length;
  const odd = notes.filter((n) => Math.abs(n.beats * 4 - Math.round(n.beats * 4)) > 1e-3).length / notes.length;
  return { count: notes.length, lo, hi, range: hi - lo, avgLeap: leap / Math.max(1, pitches.length - 1), chrom, fast, veryFast, odd };
}

const difficulty = (f) => f.range * 0.25 + f.fast * 6 + f.veryFast * 4 + f.avgLeap * 0.8 + f.chrom * 10 + f.odd * 2 + f.count / 60;

/** The transposition that sits best in a level's range, or null if none fits. */
function fit(events, tier) {
  const notes = events.filter((e) => e.midi !== null).map((e) => e.midi);
  const lo = Math.min(...notes);
  const hi = Math.max(...notes);
  let best = null;
  for (let t = LOW_E - lo; hi + t <= tier.hi; t++) {
    let cost = 0;
    let black = 0;
    for (const n0 of notes) {
      const n = n0 + t;
      if (BLACK.has(n % 12)) black++;
      if (tier.id === 'beginner') {
        // Home is C4-A4, the notes the first units teach.
        cost += n < 55 ? 0.7 : n < 59 ? 0.25 : n === 70 ? 0.5 : 0;
      } else if (tier.id === 'intermediate') {
        // Mostly across the break, in the easy clarion.
        cost += n < 55 ? 0.3 : n > 77 ? 0.3 : n >= 68 && n <= 70 ? 0.2 : 0;
      } else {
        cost += n < 57 ? 0.15 : 0;
      }
    }
    const top = hi + t;
    if (tier.id === 'intermediate' && top < 72) cost += notes.length * 0.5;
    if (tier.id === 'pro' && top < 79) cost += (79 - top) * notes.length * 0.08;
    cost += black * (tier.id === 'beginner' ? 1.2 : tier.id === 'intermediate' ? 0.7 : 0.35);
    if (!best || cost < best.cost) best = { t, cost, black: black / notes.length };
  }
  return best;
}

function eligible(tune, tier) {
  const ev = tune.whole && tune.count <= tier.maxNotes ? tune.base : excerpt(tune.base, tier.maxNotes);
  const f = features(ev, tune.fifths);
  if (f.count < 14) return null;
  // A melody that barely moves is no fun to practice (the hand-picked ones excepted).
  if (f.range < 5 && tune.fame < 100) return null;
  if (tune.whole && tune.count > tier.maxNotes * 1.6 && tier.id === 'beginner') return null;
  const placed = fit(ev, tier);
  if (!placed) return null;
  if (tier.id === 'beginner' && (placed.black > 0.12 || f.fast > 0.12 || f.veryFast > 0 || f.odd > 0.1)) return null;
  if (tier.id === 'intermediate' && (placed.black > 0.3 || f.veryFast > 0.12)) return null;
  return { events: ev, f, placed, d: difficulty(f) };
}

// ---------------------------------------------------------------------------
// Assembling the catalog
// ---------------------------------------------------------------------------

const sources = [...loadClassics(), ...loadHymns(args.hymnal), ...loadLieder(args.lieder)];

// The course's own starter songs (src/data/library.ts) also sit in the
// Beginner list. Those the catalog does not repeat take up free places there,
// so that the level still has exactly a hundred free.
const starterIds = [...fs.readFileSync(path.join(here, '../../src/data/library.ts'), 'utf8').matchAll(/^\s+id: '([^']+)'/gm)].map((m) => m[1]);
// The hymnal's Amazing Grace is the starter song of that name, with its rhythm.
for (const s of sources) if (s.kind === 'hymn' && /^amazing grace/i.test(s.title) && !sources.some((x) => x.id === 'amazing-grace')) s.id = 'amazing-grace';
console.log(`read ${sources.length} melodies`);

const pool = [];
const seenTitle = new Map();
const seenId = new Map();
for (const s of sources) {
  // A source can number two settings alike; ids must still be unique.
  const dup = seenId.get(s.id) ?? 0;
  seenId.set(s.id, dup + 1);
  if (dup) s.id = `${s.id}-${dup + 1}`;
  const base = tidy(s);
  const count = base.filter((e) => e.midi !== null).length;
  if (count < 14) continue;
  const tune = { ...s, base, count };
  tune.fit = TIERS.map((t) => eligible(tune, t));
  if (!tune.fit.some(Boolean)) continue;
  // Same title twice: name the second after where it comes from.
  const key = tune.title.toLowerCase();
  if (seenTitle.has(key)) tune.title = `${tune.title} (${tune.from ?? tune.by})`;
  seenTitle.set(key, true);
  pool.push(tune);
}
console.log(`${pool.length} fit the clarinet`);

const t_id = (t) => t.id;
const taken = new Set();
const chosen = TIERS.map(() => []);

// Hand-typed classics go to the easiest level they fit, and are always free.
// A tune the beginner course itself hands out is always filed under Beginner.
for (const tune of pool.filter((t) => t.fame >= 100 || starterIds.includes(t.id))) {
  if (starterIds.includes(t_id(tune))) tune.fame = Math.max(tune.fame, 100);
  const ti = starterIds.includes(tune.id) && tune.fit[0] ? 0 : tune.fit.findIndex(Boolean);
  chosen[ti].push(tune);
  taken.add(tune.id);
}

const classicIds = new Set(sources.map((s) => s.id));
const extraStarters = starterIds.filter((id) => !classicIds.has(id)).length;
TIERS[0].free = 100 - extraStarters;
const want = TIERS.map((t) => t.free + t.premium);
// Beginner takes the easiest that qualify; Pro the hardest; Intermediate the middle.
const byEase = (ti) => pool.filter((t) => !taken.has(t.id) && t.fit[ti]).sort((a, b) => a.fit[ti].d - b.fit[ti].d);
for (const tune of byEase(0)) {
  if (chosen[0].length >= want[0]) break;
  chosen[0].push(tune);
  taken.add(tune.id);
}
for (const tune of byEase(2).reverse()) {
  if (chosen[2].length >= want[2]) break;
  // A piece that suits Intermediate stays there unless it is properly hard.
  chosen[2].push(tune);
  taken.add(tune.id);
}
for (const tune of byEase(1).reverse()) {
  if (chosen[1].length >= want[1]) break;
  chosen[1].push(tune);
  taken.add(tune.id);
}

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
void NAMES;

const rows = [];
chosen.forEach((list, ti) => {
  const tier = TIERS[ti];
  // The best-known hundred are free; within each group, easiest first.
  const ranked = [...list].sort((a, b) => b.fame - a.fame || a.fit[ti].d - b.fit[ti].d);
  // The hand-typed classics are all free. The rest of the free hundred is
  // every other piece down the fame ranking, so the well-known composers are
  // shared evenly between the free list and Plus rather than all given away.
  const classics = ranked.filter((t) => t.fame >= 100);
  const others = ranked.filter((t) => t.fame < 100);
  const free = new Set(classics.map((t) => t.id));
  for (let i = 0; i < others.length && free.size < tier.free; i += 2) free.add(others[i].id);
  for (let i = 1; i < others.length && free.size < tier.free; i += 2) free.add(others[i].id);
  const ordered = [...list].sort((a, b) => Number(free.has(b.id)) - Number(free.has(a.id)) || a.fit[ti].d - b.fit[ti].d);
  for (const tune of ordered) {
    const { events, placed } = tune.fit[ti];
    const parts = [];
    let bar = events[0].bar;
    for (const e of events) {
      if (e.bar !== bar) {
        parts.push('|');
        bar = e.bar;
      }
      parts.push(`${e.midi === null ? 'r' : e.midi + placed.t}.${Math.max(1, Math.round(e.beats * 24))}`);
    }
    rows.push([
      tune.id,
      tune.title,
      tune.by,
      tune.kind,
      ti,
      free.has(tune.id) ? 0 : 1,
      Math.max(40, Math.min(200, Math.round(tune.tempo))),
      tune.timeSig,
      tune.beatsPerBar,
      parts.join(' '),
    ]);
  }
  const f = list.map((t) => t.fit[ti].f);
  console.log(
    `${tier.id.padEnd(13)} ${String(list.length).padStart(4)}  free ${free.size}  ` +
      `kinds ${['folk', 'classical', 'hymn', 'song'].map((k) => `${k}:${list.filter((t) => t.kind === k).length}`).join(' ')}  ` +
      `avg notes ${Math.round(f.reduce((s, x) => s + x.count, 0) / f.length)}`
  );
});

fs.mkdirSync(path.dirname(OUT), { recursive: true });
// One JSON string inside a TypeScript module: the type checker reads a single
// literal instead of a thousand tuples, and both Metro and Node can import it.
fs.writeFileSync(
  OUT,
  '// GENERATED by scripts/catalog/build-catalog.mjs. Do not edit.\n' +
    '// Rows: [id, title, by, kind, level, plus, tempo, timeSig, beatsPerBar, score]\n' +
    `export const CATALOG_JSON: string = ${JSON.stringify(JSON.stringify(rows))};\n`
);
const missing = starterIds.filter((id) => classicIds.has(id) && !rows.some((r) => r[0] === id));
if (missing.length) console.log(`note: starter songs not placed: ${missing.join(', ')}`);
console.log(`starter songs outside the catalog: ${extraStarters}; total with them: ${rows.length + extraStarters}`);
console.log(`wrote ${rows.length} tunes, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB → ${path.relative(process.cwd(), OUT)}`);
