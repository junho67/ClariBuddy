/**
 * Checks the tuner's maths and the warm-up's choice of notes: a heard
 * frequency read as a written note on each clarinet, cents and barrel advice,
 * and the run of notes for a new and a returning learner.
 *
 * Run: node --import ./scripts/ts-resolve.mjs scripts/test-tuning.mjs
 */
import assert from 'node:assert/strict';
import { noteName, readPitch, tuningAdvice, writtenToSoundingHz } from '../src/audio/tuning.ts';
import { warmUpNotes } from '../src/data/warmup.ts';

const BB = -2;
const A = -3;
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

// Spellings follow the fingering table.
assert.equal(noteName(67), 'G4');
assert.equal(noteName(70), 'Bb4');
assert.equal(noteName(56), 'G#3');
assert.equal(noteName(61), 'C#4');

// Open G on a B♭ clarinet sounds concert F4 (349.23 Hz).
near(writtenToSoundingHz(67, BB), 349.228, 0.01);
let r = readPitch(349.228, BB);
assert.equal(r.note, 'G4');
near(r.cents, 0, 0.05);

// The same sound on an A clarinet is a written G#4.
assert.equal(readPitch(349.228, A).note, 'G#4');

// Concert B♭4 is the B♭ clarinet's written C5, the band's tuning note.
assert.equal(readPitch(466.164, BB).note, 'C5');

// Ten cents sharp and flat read as such, and the advice follows.
r = readPitch(349.228 * Math.pow(2, 10 / 1200), BB);
assert.equal(r.note, 'G4');
near(r.cents, 10, 0.05);
assert.equal(tuningAdvice(r.cents), 'sharp');
assert.equal(tuningAdvice(-12), 'flat');
assert.equal(tuningAdvice(5), 'ok');
assert.equal(tuningAdvice(-8), 'ok');

// Halfway between two notes rounds to one of them, never past ±50 cents.
for (let c = -49; c <= 49; c += 7) {
  const x = readPitch(349.228 * Math.pow(2, c / 1200), BB);
  assert.ok(Math.abs(x.cents) <= 50, `cents ${x.cents}`);
}

// A learner who knows nothing yet warms up on E, F and open G.
assert.deepEqual(warmUpNotes(new Set()), ['E4', 'F4', 'G4', 'F4', 'E4']);
assert.deepEqual(warmUpNotes(new Set(['C4', 'D4'])), ['E4', 'F4', 'G4', 'F4', 'E4']);

// One who knows the book's first notes runs up and down four of them, low to high.
assert.deepEqual(warmUpNotes(new Set(['C4', 'D4', 'E4', 'F4', 'G4', 'A4'])), ['C4', 'D4', 'E4', 'F4', 'E4', 'D4', 'C4']);
// Notes are taken in the book's order, then sorted by pitch.
assert.deepEqual(warmUpNotes(new Set(['G4', 'B3', 'A4'])), ['B3', 'G4', 'A4', 'G4', 'B3']);

console.log('tuning: all checks passed');
