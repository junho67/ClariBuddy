import { COURSES, ALL_LESSONS, type Lesson } from './courses';
import type { ExperienceLevel } from '../navigation/types';

/**
 * The taxonomy everything else hangs off.
 *
 * Progress is reported per skill rather than as a single score, because "you
 * are 62% through" tells a learner nothing they can act on, whereas "crossing
 * the break 41%" points at the next practice session. Domains exist only to
 * group skills in the analytics view.
 */
export type DomainId = 'fingering' | 'reading' | 'rhythm' | 'tone' | 'expression';

export interface Domain {
  id: DomainId;
  label: string;
  blurb: string;
}

export const DOMAINS: Domain[] = [
  { id: 'fingering', label: 'Fingering', blurb: 'Which holes and keys to press' },
  { id: 'reading', label: 'Reading', blurb: 'See a note on the staff, play it' },
  { id: 'rhythm', label: 'Rhythm', blurb: 'Note lengths and rests, on time' },
  { id: 'tone', label: 'Tone', blurb: 'The sound your mouth and air make' },
  { id: 'expression', label: 'Expression', blurb: 'Articulation, slurs and dynamics' },
];

export const DOMAIN_BY_ID: Record<DomainId, Domain> = Object.fromEntries(
  DOMAINS.map((d) => [d.id, d])
) as Record<DomainId, Domain>;

export interface Skill {
  id: string;
  domain: DomainId;
  label: string;
  blurb: string;
}

export const SKILLS: Skill[] = [
  { id: 'f-left3', domain: 'fingering', label: 'Left-hand three', blurb: 'E · D · C. No right hand yet' },
  { id: 'f-five', domain: 'fingering', label: 'Five notes', blurb: 'Add F and G: C all the way up to G' },
  { id: 'f-side', domain: 'fingering', label: 'Side keys', blurb: 'The A key, pressed with the side of your index finger' },
  { id: 'f-accidentals', domain: 'fingering', label: 'Sharps & flats', blurb: 'Half steps: F♯, B♭, G♯, C♯ and E♭' },
  { id: 'f-pinky', domain: 'fingering', label: 'Pinky keys', blurb: 'The four levers at the bottom' },
  { id: 'f-low', domain: 'fingering', label: 'Low register', blurb: 'Long fingerings down in the chalumeau' },
  { id: 'f-break', domain: 'fingering', label: 'The break', blurb: 'Moving between A and B without a bump' },
  { id: 'f-clarion', domain: 'fingering', label: 'Clarion register', blurb: 'The middle register, with the register key' },
  { id: 'f-scales', domain: 'fingering', label: 'Scales', blurb: 'Major and minor scales across both registers' },
  { id: 'f-chromatic', domain: 'fingering', label: 'Chromatic', blurb: 'Every half step, low E to top C' },
  { id: 'f-patterns', domain: 'fingering', label: 'Thirds & arpeggios', blurb: 'Broken chords and skipping patterns' },

  { id: 'r-staff', domain: 'reading', label: 'On the staff', blurb: 'Reading notes between the five lines' },
  { id: 'r-ledger', domain: 'reading', label: 'Ledger lines', blurb: 'Notes that go below the staff' },
  { id: 'r-leap', domain: 'reading', label: 'Leaps', blurb: 'Jumps of a third or more' },

  { id: 'y-quarter', domain: 'rhythm', label: 'Quarter notes', blurb: 'The basic beat, and rests' },
  { id: 'y-long', domain: 'rhythm', label: 'Long notes', blurb: 'Holding halves and wholes' },

  { id: 't-embouchure', domain: 'tone', label: 'Embouchure', blurb: 'Mouth shape and how you hold the reed' },
  { id: 't-air', domain: 'tone', label: 'Breath support', blurb: 'A steady, unbroken stream of air' },
  { id: 't-attack', domain: 'tone', label: 'Tonguing', blurb: 'Starting and stopping notes with your tongue' },

  { id: 'e-articulation', domain: 'expression', label: 'Articulation', blurb: 'Staccato, accents and tenuto' },
  { id: 'e-slur', domain: 'expression', label: 'Slurs', blurb: 'Tongue the first note, then only the fingers move' },
  { id: 'e-dynamics', domain: 'expression', label: 'Dynamics', blurb: 'Soft, loud, and getting from one to the other' },
];

export const SKILL_BY_ID: Record<string, Skill> = Object.fromEntries(
  SKILLS.map((s) => [s.id, s])
);

export function skillsOfDomain(domain: DomainId): Skill[] {
  return SKILLS.filter((s) => s.domain === domain);
}

/**
 * Which skill each course lesson exercises.
 *
 * Kept as an explicit table rather than derived from the notes, because a
 * lesson's teaching point is not always its hardest note — `l3-review` uses
 * six notes but is there to drill reading, not fingering.
 */
export const SKILL_OF_LESSON: Record<string, string> = {
  'l1-e': 'f-left3',
  'l1-ed': 'f-left3',
  'l1-edc': 'f-left3',
  'hot-cross-buns': 'r-staff',
  'one-note-boogie': 'y-quarter',
  'au-claire': 'y-long',
  'l2-f': 'f-five',
  'l2-g': 'f-five',
  'five-note-scale': 'f-five',
  'tone-builder': 't-air',
  'l3-a': 'f-side',
  'l3-lowb': 'f-pinky',
  'l3-review': 'r-ledger',
  'l5-fs': 'f-accidentals',
  'l5-bb': 'f-accidentals',
  'l5-gs': 'f-accidentals',
  'l5-cs': 'f-accidentals',
  'l5-eb': 'f-accidentals',
  'l5-chromatic': 'f-accidentals',
  'l4-g3': 'f-low',
  'l4-f3': 'f-low',
  'l4-scale': 'f-low',
  'l6-b4': 'f-break',
  'l6-c5': 'f-break',
  'l6-ab': 'f-break',
  'l6-over': 'f-break',
  'l6-d5': 'f-break',
  'l7-efg': 'f-clarion',
  'l7-scale': 'f-clarion',
  'l7-twelfths': 'f-clarion',
  'l7-sharps': 'f-clarion',
  'l7-top': 'f-clarion',
  'l8-c': 'f-scales',
  'l8-g': 'f-scales',
  'l8-f': 'f-scales',
  'l8-arp': 'f-patterns',
  'l9-low': 'f-chromatic',
  'l9-mid': 'f-chromatic',
  'l9-high': 'f-chromatic',
  'l9-full': 'f-chromatic',
  'l10-d': 'f-scales',
  'l10-bb': 'f-scales',
  'l10-a': 'f-scales',
  'l10-eb': 'f-scales',
  'l10-am': 'f-scales',
  'l11-c3': 'f-patterns',
  'l11-g3': 'f-patterns',
  'l11-f3': 'f-patterns',
  'l11-arps': 'f-patterns',
  'l11-dom7': 'f-patterns',
};

export function skillOfLesson(lessonId: string): Skill | undefined {
  const id = SKILL_OF_LESSON[lessonId];
  return id ? SKILL_BY_ID[id] : undefined;
}

/**
 * A unit-closing assessment.
 *
 * The course teaches one thing at a time; a checkpoint is the only place the
 * unit's material shows up shuffled and unannounced, which is the difference
 * between recognising a fingering and recalling it.
 */
export interface Checkpoint {
  id: string;
  unitId: string;
  title: string;
  summary: string;
  notes: string[];
  skillIds: string[];
  /** Clean-run accuracy needed to count as passed, 0-1. */
  passAccuracy: number;
}

export const CHECKPOINTS: Checkpoint[] = [
  {
    id: 'cp-first-three',
    unitId: 'first-three',
    title: 'Check-in: first three notes',
    summary: 'E, D and C in a mixed-up order. Can you read each one and play it straight away?',
    notes: ['C4', 'E4', 'D4', 'E4', 'C4', 'D4', 'C4', 'E4'],
    skillIds: ['f-left3', 'r-staff'],
    passAccuracy: 0.8,
  },
  {
    id: 'cp-five-notes',
    unitId: 'five-notes',
    title: 'Check-in: five notes',
    summary: 'C to G, with steps and leaps mixed together.',
    notes: ['C4', 'G4', 'D4', 'F4', 'E4', 'G4', 'C4', 'F4', 'D4', 'E4'],
    skillIds: ['f-five', 'r-leap'],
    passAccuracy: 0.8,
  },
  {
    id: 'cp-more-notes',
    unitId: 'more-notes',
    title: 'Check-in: more notes',
    summary: 'A and low B join in. Some spots need all your fingers to move at once.',
    notes: ['B3', 'E4', 'A4', 'C4', 'G4', 'B3', 'F4', 'A4', 'D4', 'B3'],
    skillIds: ['f-side', 'f-pinky', 'r-ledger'],
    passAccuracy: 0.75,
  },
  {
    id: 'cp-accidentals',
    unitId: 'accidentals',
    title: 'Check-in: sharps & flats',
    summary: 'Each sharp or flat next to a natural note. Watch the sign in front of every note.',
    notes: ['F#4', 'G4', 'Bb4', 'A4', 'C#4', 'D4', 'Eb4', 'E4', 'G#4', 'F#4', 'Bb4', 'C4'],
    skillIds: ['f-accidentals', 'r-staff'],
    passAccuracy: 0.75,
  },
  {
    id: 'cp-chalumeau',
    unitId: 'chalumeau',
    title: 'Check-in: low register',
    summary: 'Low notes that use your right pinky too. Go slow and keep the sound from cracking.',
    notes: ['G3', 'A3', 'F3', 'G3', 'E3', 'F3', 'G3', 'A3'],
    skillIds: ['f-low', 'f-pinky', 't-air'],
    passAccuracy: 0.7,
  },
  {
    id: 'cp-the-break',
    unitId: 'the-break',
    title: 'Check-in: the break',
    summary: 'Back and forth across the break, in no set order.',
    notes: ['G4', 'B4', 'A4', 'C5', 'A4', 'D5', 'B4', 'G4', 'C5', 'A4'],
    skillIds: ['f-break'],
    passAccuracy: 0.75,
  },
  {
    id: 'cp-clarion',
    unitId: 'clarion',
    title: 'Check-in: clarion',
    summary: 'Leaps around the clarion register.',
    notes: ['C5', 'G5', 'E5', 'A5', 'D5', 'B5', 'F5', 'C6', 'G5', 'C5'],
    skillIds: ['f-clarion', 'r-leap'],
    passAccuracy: 0.75,
  },
  {
    id: 'cp-scales',
    unitId: 'scales',
    title: 'Check-in: scales',
    summary: 'Pieces of C, G and F major, joined end to end.',
    notes: ['C4', 'E4', 'G4', 'C5', 'D5', 'E5', 'F#5', 'G5', 'F5', 'E5', 'D5', 'C5', 'Bb4', 'A4', 'G4', 'F4'],
    skillIds: ['f-scales'],
    passAccuracy: 0.75,
  },
  {
    id: 'cp-chromatic',
    unitId: 'chromatic',
    title: 'Check-in: chromatic',
    summary: 'Half steps that change direction without warning.',
    notes: ['E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'Bb4', 'B4', 'C5', 'B4', 'Bb4', 'A4', 'G#4', 'A4', 'Bb4', 'B4', 'C5', 'C#5', 'D5'],
    skillIds: ['f-chromatic'],
    passAccuracy: 0.7,
  },
  {
    id: 'cp-keys',
    unitId: 'keys',
    title: 'Check-in: keys',
    summary: 'A phrase each in D, B♭ and A major.',
    notes: ['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5', 'Bb4', 'C5', 'D5', 'Eb5', 'F5', 'A4', 'B4', 'C#5', 'D5', 'E5', 'F#5', 'G#5', 'A5'],
    skillIds: ['f-scales'],
    passAccuracy: 0.7,
  },
  {
    id: 'cp-patterns',
    unitId: 'patterns',
    title: 'Check-in: patterns',
    summary: 'Thirds and broken chords, mixed.',
    notes: ['C4', 'E4', 'D4', 'F4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'C5', 'G4', 'B4', 'D5', 'F5', 'D5', 'B4', 'G4'],
    skillIds: ['f-patterns'],
    passAccuracy: 0.7,
  },
];

export const CHECKPOINT_BY_ID: Record<string, Checkpoint> = Object.fromEntries(
  CHECKPOINTS.map((c) => [c.id, c])
);

export function checkpointOfUnit(unitId: string): Checkpoint | undefined {
  return CHECKPOINTS.find((c) => c.unitId === unitId);
}

/** Units in teaching order, each with its lessons and closing checkpoint. */
export interface Unit {
  id: string;
  title: string;
  summary: string;
  /** The level whose path this unit is on. */
  level: ExperienceLevel;
  lessons: Lesson[];
  checkpoint?: Checkpoint;
}

export const UNITS: Unit[] = COURSES.map((c) => ({
  id: c.id,
  title: c.title,
  summary: c.summary,
  level: c.level,
  lessons: c.lessons,
  checkpoint: checkpointOfUnit(c.id),
}));

export const LEVELS: ExperienceLevel[] = ['beginner', 'intermediate', 'pro'];
export const LEVEL_LABEL: Record<ExperienceLevel, string> = { beginner: 'Beginner', intermediate: 'Intermediate', pro: 'Pro' };

export function unitsOfLevel(level: ExperienceLevel): Unit[] {
  return UNITS.filter((u) => u.level === level);
}

/** Every lesson and check-in of a unit, in the order the path walks them. */
export function unitItemIds(unit: Unit): string[] {
  return [...unit.lessons.map((l) => l.id), ...(unit.checkpoint ? [unit.checkpoint.id] : [])];
}

type Tried = Record<string, { tries: number } | undefined>;
const played = (attempts: Tried, id: string) => (attempts[id]?.tries ?? 0) > 0;

export function unitDone(unit: Unit, attempts: Tried): boolean {
  return unitItemIds(unit).every((id) => played(attempts, id));
}

/** Whether every unit on a level's path has been played through. */
export function levelDone(level: ExperienceLevel, attempts: Tried): boolean {
  return unitsOfLevel(level).every((u) => unitDone(u, attempts));
}

/** The next level up, or null at the top. */
export function nextLevel(level: ExperienceLevel): ExperienceLevel | null {
  return LEVELS[LEVELS.indexOf(level) + 1] ?? null;
}

/**
 * The first item on a level's path that has not been played. Everything
 * after it is locked: the path opens one step at a time.
 */
export function nextOnPath(level: ExperienceLevel, attempts: Tried): string | null {
  for (const u of unitsOfLevel(level)) {
    const id = unitItemIds(u).find((i) => !played(attempts, i));
    if (id) return id;
  }
  return null;
}

/** Written notes a learner at this level is taken to know already: everything the levels below teach. */
export function notesBelowLevel(level: ExperienceLevel): string[] {
  const below = LEVELS.slice(0, LEVELS.indexOf(level));
  const out = new Set<string>();
  UNITS.filter((u) => below.includes(u.level)).forEach((u) => {
    u.lessons.forEach((l) => l.notes.forEach((n) => out.add(n)));
    u.checkpoint?.notes.forEach((n) => out.add(n));
  });
  return [...out];
}

export function unitOfLesson(lessonId: string): Unit | undefined {
  return UNITS.find((u) => u.lessons.some((l) => l.id === lessonId));
}

export { ALL_LESSONS };
