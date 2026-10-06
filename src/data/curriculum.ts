import { COURSES, ALL_LESSONS, type Lesson } from './courses';

/**
 * The taxonomy everything else hangs off.
 *
 * Progress is reported per skill rather than as a single score, because "you
 * are 62% through" tells a learner nothing they can act on, whereas "crossing
 * the break 41%" points at the next practice session. Domains exist only to
 * group skills in the analytics view.
 */
export type DomainId = 'fingering' | 'reading' | 'rhythm' | 'tone';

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

  { id: 'r-staff', domain: 'reading', label: 'On the staff', blurb: 'Reading notes between the five lines' },
  { id: 'r-ledger', domain: 'reading', label: 'Ledger lines', blurb: 'Notes that go below the staff' },
  { id: 'r-leap', domain: 'reading', label: 'Leaps', blurb: 'Jumps of a third or more' },

  { id: 'y-quarter', domain: 'rhythm', label: 'Quarter notes', blurb: 'The basic beat, and rests' },
  { id: 'y-long', domain: 'rhythm', label: 'Long notes', blurb: 'Holding halves and wholes' },

  { id: 't-embouchure', domain: 'tone', label: 'Embouchure', blurb: 'Mouth shape and how you hold the reed' },
  { id: 't-air', domain: 'tone', label: 'Breath support', blurb: 'A steady, unbroken stream of air' },
  { id: 't-attack', domain: 'tone', label: 'Tonguing', blurb: 'Starting and stopping notes with your tongue' },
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
  lessons: Lesson[];
  checkpoint?: Checkpoint;
}

export const UNITS: Unit[] = COURSES.map((c) => ({
  id: c.id,
  title: c.title,
  summary: c.summary,
  lessons: c.lessons,
  checkpoint: checkpointOfUnit(c.id),
}));

export function unitOfLesson(lessonId: string): Unit | undefined {
  return UNITS.find((u) => u.lessons.some((l) => l.id === lessonId));
}

export { ALL_LESSONS };
