import { FINGERING_BY_NOTE } from './fingerings';
import { SKILL_BY_ID, type DomainId } from './curriculum';
import type { Articulation, Dynamic, NoteMark } from '../components/StaffNotation';

/**
 * The drill bank.
 *
 * A course lesson teaches; a drill only asks. Each one is a short run of notes
 * the learner plays into the mic, tagged with the skill it exercises and a
 * difficulty, so the bank can be filtered the way a question bank is — by
 * topic, by difficulty, by whether you have got it right yet.
 *
 * The bank is generated rather than typed out: the useful axes are the note
 * set and the shape (hold, alternate, run, leap), and enumerating them by hand
 * would guarantee gaps. Generation is deterministic, so ids are stable.
 */
export interface Drill {
  id: string;
  skillId: string;
  domain: DomainId;
  /** 1 easiest, 3 hardest. */
  difficulty: 1 | 2 | 3;
  title: string;
  prompt: string;
  notes: string[];
  /** Roughly how long a clean run takes, in minutes. */
  minutes: number;
  /** Articulation, slurs and dynamics printed on the staff, one per note. */
  marks?: (NoteMark | undefined)[];
}

/** Note groups in the order the method book unlocks them. */
const GROUPS: Array<{ skillId: string; notes: string[]; leaps?: boolean }> = [
  { skillId: 'f-left3', notes: ['E4', 'D4', 'C4'] },
  { skillId: 'f-five', notes: ['C4', 'D4', 'E4', 'F4', 'G4'] },
  { skillId: 'f-side', notes: ['G4', 'A4', 'F4'] },
  { skillId: 'f-pinky', notes: ['B3', 'C4', 'D4'] },
  { skillId: 'f-low', notes: ['G3', 'A3', 'F3', 'E3'] },
  // In pitch order, so each switch is a half step. Skipping one note here is
  // only a whole step, not a leap, so the leap drills are left out.
  {
    skillId: 'f-accidentals',
    notes: ['C4', 'C#4', 'D4', 'Eb4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'Bb4'],
    leaps: false,
  },
];

const labelOf = (note: string) => FINGERING_BY_NOTE[note]?.label ?? note;

/**
 * Adds a drill unless it already exists.
 *
 * The note groups deliberately overlap — C4 is both the last of the left-hand
 * three and the first of the five — so the same drill is reachable from two
 * groups. First one in wins, which keeps it filed under the earlier skill.
 */
function push(list: Drill[], d: Drill) {
  if (!d.notes.every((n) => FINGERING_BY_NOTE[n])) return;
  if (list.some((x) => x.id === d.id)) return;
  list.push(d);
}

function build(): Drill[] {
  const out: Drill[] = [];

  for (const group of GROUPS) {
    const skill = SKILL_BY_ID[group.skillId];
    if (!skill) continue;
    const ns = group.notes;

    // Hold — one note, sustained. The plainest thing there is, and the one
    // most beginners skip, which is why it sits at the front of every group.
    ns.forEach((n, i) => {
      push(out, {
        id: `d-hold-${n}`,
        skillId: 't-air',
        domain: 'tone',
        difficulty: 1,
        title: `Hold ${labelOf(n)}`,
        prompt: 'Four beats, four times. If the sound wobbles or breaks, start over.',
        notes: [n, n, n, n],
        minutes: 2,
      });
      if (i > 0) {
        const prev = ns[i - 1];
        push(out, {
          id: `d-alt-${prev}-${n}`,
          skillId: group.skillId,
          domain: 'fingering',
          difficulty: 1,
          title: `${labelOf(prev)} and ${labelOf(n)}`,
          prompt: 'Switch between the two. Only your fingers move; keep your mouth still.',
          notes: [prev, n, prev, n, prev, n],
          minutes: 2,
        });
      }
    });

    // Run — the whole group up and back down.
    if (ns.length >= 3) {
      const up = [...ns].sort(
        (a, b) => FINGERING_BY_NOTE[a].writtenMidi - FINGERING_BY_NOTE[b].writtenMidi
      );
      push(out, {
        id: `d-run-${group.skillId}`,
        skillId: group.skillId,
        domain: 'fingering',
        difficulty: 2,
        title: `${skill.label}: up and down`,
        prompt: 'Step up one note at a time, then back down. Even beats matter more than speed.',
        notes: [...up, ...up.slice(0, -1).reverse()],
        minutes: 3,
      });

      // Leap — skip a step. Where fingerings stop being muscle memory.
      for (let i = 0; group.leaps !== false && i + 2 < up.length; i++) {
        push(out, {
          id: `d-leap-${up[i]}-${up[i + 2]}`,
          skillId: 'r-leap',
          domain: 'reading',
          difficulty: 3,
          title: `${labelOf(up[i])} up to ${labelOf(up[i + 2])}`,
          prompt: 'Skip the note in between. Your fingers need to land together.',
          notes: [up[i], up[i + 2], up[i], up[i + 2], up[i]],
          minutes: 2,
        });
      }

      // Shuffled recall — the same notes with the order taken away.
      const shuffled = up
        .map((_, i) => up[(i * 3 + 1) % up.length])
        .concat(up.map((_, i) => up[(i * 2 + 2) % up.length]));
      push(out, {
        id: `d-recall-${group.skillId}`,
        skillId: group.skillId,
        domain: 'reading',
        difficulty: 3,
        title: `${skill.label}: shuffled`,
        prompt: 'Mixed up so you can\'t memorize it. Read each note and play it.',
        notes: shuffled,
        minutes: 3,
      });
    }
  }

  // Rhythm — one note, the length carrying all the difficulty.
  const rhythmNotes = ['E4', 'G4', 'C4'];
  rhythmNotes.forEach((n) => {
    push(out, {
      id: `d-quarter-${n}`,
      skillId: 'y-quarter',
      domain: 'rhythm',
      difficulty: 1,
      title: `Eight quarter notes on ${labelOf(n)}`,
      prompt: 'Nice and clean with the metronome at 60. Stop cleanly on every rest.',
      notes: Array(8).fill(n),
      minutes: 2,
    });
    push(out, {
      id: `d-long-${n}`,
      skillId: 'y-long',
      domain: 'rhythm',
      difficulty: 2,
      title: `Whole notes on ${labelOf(n)}`,
      prompt: 'Fill all four beats. End by stopping the air, not with your tongue.',
      notes: [n, n],
      minutes: 2,
    });
  });

  // Attack — the same note started cleanly, over and over.
  ['E4', 'F4', 'C4'].forEach((n) => {
    push(out, {
      id: `d-attack-${n}`,
      skillId: 't-attack',
      domain: 'tone',
      difficulty: 2,
      title: `Tonguing on ${labelOf(n)}`,
      prompt: 'Start each note by lightly touching the reed with the tip of your tongue. Say "too" and let it ring into "oo".',
      notes: [n, n, n, n, n, n],
      minutes: 2,
    });
  });

  // Staff reading across the break of the two note groups.
  push(out, {
    id: 'd-staff-mixed',
    skillId: 'r-staff',
    domain: 'reading',
    difficulty: 2,
    title: 'Reading the five staff notes',
    prompt: 'Just check: on a line or in a space? Then play it.',
    notes: ['E4', 'G4', 'C4', 'F4', 'D4', 'G4', 'E4', 'C4'],
    minutes: 3,
  });
  push(out, {
    id: 'd-ledger-mixed',
    skillId: 'r-ledger',
    domain: 'reading',
    difficulty: 3,
    title: 'Reading below the staff',
    prompt: 'Notes that drop below the staff. Get in the habit of counting ledger lines.',
    notes: ['C4', 'B3', 'A3', 'B3', 'G3', 'A3', 'B3', 'C4'],
    minutes: 3,
  });
  push(out, {
    id: 'd-embouchure-long',
    skillId: 't-embouchure',
    domain: 'tone',
    difficulty: 1,
    title: 'Embouchure check: long G',
    prompt: 'Play in front of a mirror. If your cheeks puff or your chin bunches up, stop and reset.',
    notes: ['G4', 'G4', 'G4', 'G4'],
    minutes: 3,
  });

  buildExpression(out);

  return out;
}

// ---------------------------------------------------------------------------
// Expression: articulation, slurs and dynamics
// ---------------------------------------------------------------------------

/** The same articulation on every note. */
const every = (n: number, art: Articulation): NoteMark[] => Array.from({ length: n }, () => ({ art }));

/** Slurs over consecutive pairs: 0–1, 2–3, … */
const pairSlurs = (n: number): NoteMark[] =>
  Array.from({ length: n }, (_, i) => ({ slur: i % 2 === 0 ? ('start' as const) : ('end' as const) }));

/** Merges mark lists note by note. */
function merge(...lists: Array<(NoteMark | undefined)[]>): (NoteMark | undefined)[] {
  const len = Math.max(...lists.map((l) => l.length));
  return Array.from({ length: len }, (_, i) => {
    const m = Object.assign({}, ...lists.map((l) => l[i] ?? {}));
    return Object.keys(m).length ? m : undefined;
  });
}

/** A dynamic on one note, nothing elsewhere. */
const dynAt = (n: number, at: Record<number, Dynamic>): (NoteMark | undefined)[] =>
  Array.from({ length: n }, (_, i) => (at[i] ? { dyn: at[i] } : undefined));

/** A hairpin from one note to another. */
const hairpin = (n: number, from: number, to: number, kind: 'cresc' | 'dim'): (NoteMark | undefined)[] =>
  Array.from({ length: n }, (_, i) => (i === from ? { hairpin: kind } : i === to ? { hairpin: 'end' as const } : undefined));

function buildExpression(out: Drill[]) {
  const five = ['C4', 'D4', 'E4', 'F4', 'G4'];
  const upDown = [...five, ...five.slice(0, -1).reverse()];

  // Articulation. The pitch is easy on purpose: all the work is in the tongue.
  ['E4', 'G4', 'C4'].forEach((n) => {
    push(out, {
      id: `d-stacc-${n}`,
      skillId: 'e-articulation',
      domain: 'expression',
      difficulty: 1,
      title: `Staccato on ${labelOf(n)}`,
      prompt: 'Short and light, with space between. Stop each note with the tongue back on the reed, not by cutting the air.',
      notes: Array(6).fill(n),
      minutes: 2,
      marks: every(6, 'staccato'),
    });
  });
  ['E4', 'G4'].forEach((n) => {
    push(out, {
      id: `d-tenuto-${n}`,
      skillId: 'e-articulation',
      domain: 'expression',
      difficulty: 1,
      title: `Tenuto on ${labelOf(n)}`,
      prompt: 'Full length, every note touching the next. Tongue softly ("doo") so the sound never stops.',
      notes: Array(4).fill(n),
      minutes: 2,
      marks: every(4, 'tenuto'),
    });
    push(out, {
      id: `d-accent-${n}`,
      skillId: 'e-articulation',
      domain: 'expression',
      difficulty: 2,
      title: `Accents on ${labelOf(n)}`,
      prompt: 'Lean on the marked notes with a firmer push of air, then back off. The tongue stays light.',
      notes: Array(8).fill(n),
      minutes: 2,
      marks: Array.from({ length: 8 }, (_, i) => (i % 4 === 0 ? { art: 'accent' as const } : undefined)),
    });
  });
  push(out, {
    id: 'd-stacc-run',
    skillId: 'e-articulation',
    domain: 'expression',
    difficulty: 2,
    title: 'Staccato scale: C to G',
    prompt: 'Up and down, every note short. Keep the air moving even while the notes are separated.',
    notes: upDown,
    minutes: 3,
    marks: every(upDown.length, 'staccato'),
  });
  {
    const notes = ['C4', 'D4', 'E4', 'F4', 'G4', 'G4', 'F4', 'E4', 'D4', 'C4'];
    const arts: Articulation[] = ['tenuto', 'tenuto', 'staccato', 'staccato', 'accent', 'accent', 'staccato', 'staccato', 'tenuto', 'tenuto'];
    push(out, {
      id: 'd-art-mixed',
      skillId: 'e-articulation',
      domain: 'expression',
      difficulty: 3,
      title: 'Long, short, strong',
      prompt: 'Read every mark: tenuto full length, staccato short, accents with a push of air.',
      notes,
      minutes: 3,
      marks: arts.map((art) => ({ art })),
    });
  }

  // Slurs. Only the first note of each slur is tongued.
  [
    ['E4', 'D4'],
    ['D4', 'C4'],
    ['F4', 'G4'],
    ['G4', 'A4'],
  ].forEach(([a, b]) => {
    push(out, {
      id: `d-slur-${a}-${b}`,
      skillId: 'e-slur',
      domain: 'expression',
      difficulty: 1,
      title: `Slur ${labelOf(a)} to ${labelOf(b)}`,
      prompt: 'Tongue the first note of each pair, then just move your fingers. Keep blowing through the change.',
      notes: [a, b, a, b, a, b],
      minutes: 2,
      marks: pairSlurs(6),
    });
  });
  push(out, {
    id: 'd-slur-run',
    skillId: 'e-slur',
    domain: 'expression',
    difficulty: 2,
    title: 'Slur up, tongue down',
    prompt: 'One breath, one tongue, all the way up to G. Then tongue every note on the way back down.',
    notes: upDown,
    minutes: 3,
    marks: upDown.map((_, i) => (i === 0 ? { slur: 'start' as const } : i === 4 ? { slur: 'end' as const } : undefined)),
  });
  {
    const notes = ['C4', 'D4', 'E4', 'F4', 'G4', 'F4', 'E4', 'D4', 'C4'];
    // Slur two, tongue two: the pattern every band warm-up uses.
    const marks = merge(
      notes.map((_, i) => (i === notes.length - 1 ? undefined : i % 4 === 0 ? { slur: 'start' as const } : i % 4 === 1 ? { slur: 'end' as const } : undefined)),
      notes.map((_, i) => (i % 4 >= 2 ? { art: 'staccato' as const } : undefined))
    );
    push(out, {
      id: 'd-slur-two',
      skillId: 'e-slur',
      domain: 'expression',
      difficulty: 3,
      title: 'Slur two, tongue two',
      prompt: 'Two notes smooth, two notes short, all the way through. Keep the pattern even.',
      notes,
      minutes: 3,
      marks,
    });
  }

  // Dynamics. Loud and soft should change the volume, not the pitch.
  ['G4', 'E4', 'C4'].forEach((n) => {
    push(out, {
      id: `d-echo-${n}`,
      skillId: 'e-dynamics',
      domain: 'expression',
      difficulty: 1,
      title: `Loud and echo on ${labelOf(n)}`,
      prompt: 'Four notes forte, then four piano like an echo. Soft still needs steady air; don\'t let the pitch sag.',
      notes: Array(8).fill(n),
      minutes: 2,
      marks: dynAt(8, { 0: 'f', 4: 'p' }),
    });
  });
  ['G4', 'E4'].forEach((n) => {
    push(out, {
      id: `d-cresc-${n}`,
      skillId: 'e-dynamics',
      domain: 'expression',
      difficulty: 2,
      title: `Crescendo on ${labelOf(n)}`,
      prompt: 'Start soft and grow a little on every note until you reach forte. Spread it out evenly.',
      notes: Array(4).fill(n),
      minutes: 2,
      marks: merge(dynAt(4, { 0: 'p', 3: 'f' }), hairpin(4, 0, 3, 'cresc')),
    });
    push(out, {
      id: `d-dim-${n}`,
      skillId: 'e-dynamics',
      domain: 'expression',
      difficulty: 2,
      title: `Diminuendo on ${labelOf(n)}`,
      prompt: 'Start loud and fade on every note. Keep the air supported so the last soft note stays in tune.',
      notes: Array(4).fill(n),
      minutes: 2,
      marks: merge(dynAt(4, { 0: 'f', 3: 'p' }), hairpin(4, 0, 3, 'dim')),
    });
  });
  push(out, {
    id: 'd-dyn-scale',
    skillId: 'e-dynamics',
    domain: 'expression',
    difficulty: 3,
    title: 'Swell: C to G and back',
    prompt: 'Grow from piano to forte on the way up, then fade back to piano on the way down.',
    notes: upDown,
    minutes: 3,
    marks: merge(dynAt(upDown.length, { 0: 'p', 4: 'f', 8: 'p' }), hairpin(upDown.length, 0, 4, 'cresc'), hairpin(upDown.length, 4, 8, 'dim')),
  });
  {
    const notes = ['C4', 'E4', 'G4', 'E4', 'F4', 'D4', 'E4', 'C4'];
    push(out, {
      id: 'd-expr-etude',
      skillId: 'e-dynamics',
      domain: 'expression',
      difficulty: 3,
      title: 'Expression étude',
      prompt: 'Everything at once: dynamics, slurs and articulation. Play it like music, not a test.',
      notes,
      minutes: 3,
      marks: merge(
        dynAt(8, { 0: 'mp', 4: 'mf' }),
        [{ slur: 'start' }, undefined, { slur: 'end' }, undefined, { slur: 'start' }, { slur: 'end' }],
        [undefined, undefined, undefined, { art: 'accent' }, undefined, undefined, { art: 'tenuto' }, { art: 'tenuto' }],
        hairpin(8, 4, 7, 'dim')
      ),
    });
  }
}

export const DRILLS: Drill[] = build();

export const DRILL_BY_ID: Record<string, Drill> = Object.fromEntries(
  DRILLS.map((d) => [d.id, d])
);

export function drillsOfSkill(skillId: string): Drill[] {
  return DRILLS.filter((d) => d.skillId === skillId);
}

export const DIFFICULTY_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Easy',
  2: 'Medium',
  3: 'Hard',
};
