/**
 * Validates every concert piece: tokens parse, every pitch has a fingering,
 * and every bar adds up to the time signature (the last bar may be short).
 *
 * Run: node --import ./scripts/ts-resolve.mjs scripts/check-repertoire.mjs
 */
import { PIECES, eventsOf, barCount, stepsOf, piecePitches } from '../src/data/repertoire.ts';

let bad = 0;
for (const p of PIECES) {
  let ev;
  try {
    ev = eventsOf(p);
  } catch (e) {
    console.log(`✗ ${p.id}: ${e.message}`);
    bad++;
    continue;
  }
  const sums = new Map();
  for (const e of ev) sums.set(e.bar, (sums.get(e.bar) ?? 0) + e.beats);
  const bars = barCount(p);
  const wrong = [...sums].filter(([b, s]) => Math.abs(s - p.beatsPerBar) > 1e-6 && b !== bars - 1 && b !== 0);
  const range = piecePitches(p);
  const status = wrong.length ? '✗' : '✓';
  if (wrong.length) bad++;
  console.log(
    `${status} ${p.id.padEnd(20)} ${String(bars).padStart(2)} bars  ${stepsOf(p).length} steps  ${range[0]}–${range[range.length - 1]}` +
      (wrong.length ? `  bad bars: ${wrong.map(([b, s]) => `${b + 1}=${s}`).join(', ')}` : '')
  );
}
if (bad) {
  console.log(`\n${bad} piece(s) need fixing`);
  process.exit(1);
}
console.log('\nall pieces valid');

// The song catalog: a thousand tunes, a hundred free in each level, every
// note with a fingering, and no id used twice.
const { TUNES, TIERS, tunesOfTier, tuneEvents } = await import('../src/data/catalog.ts');
const { FINGERING_BY_NOTE } = await import('../src/data/fingerings.ts');
const problems = [];
if (TUNES.length !== 1000) problems.push(`expected 1000 tunes, found ${TUNES.length}`);
if (new Set(TUNES.map((t) => t.id)).size !== TUNES.length) problems.push('duplicate tune ids');
for (const tier of TIERS) {
  const list = tunesOfTier(tier);
  const free = list.filter((t) => !t.premium).length;
  if (free !== 100) problems.push(`${tier}: ${free} free tunes, expected 100`);
  console.log(`✓ ${tier.padEnd(13)} ${list.length} tunes, ${free} free, ${list.length - free} Plus`);
}
for (const t of TUNES) {
  const ev = tuneEvents(t.id);
  const notes = ev.filter((e) => e.pitch);
  if (notes.length < 10) problems.push(`${t.id}: only ${notes.length} notes`);
  if (notes.some((e) => !FINGERING_BY_NOTE[e.pitch])) problems.push(`${t.id}: a note has no fingering`);
  if (ev.some((e) => !(e.beats > 0))) problems.push(`${t.id}: a note has no length`);
}
if (problems.length) {
  console.log(problems.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log('catalog valid');
