import { FINGERING_BY_NOTE } from './fingerings';
import { SKILL_BY_ID, type DomainId } from './curriculum';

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
          title: `${labelOf(prev)} ↔ ${labelOf(n)}`,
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
          title: `${labelOf(up[i])} → ${labelOf(up[i + 2])} leap`,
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

  return out;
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
