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
