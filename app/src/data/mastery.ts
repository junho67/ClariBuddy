import type { AttemptRecord } from '../storage/localStore';

/**
 * Mastery levels, Khan Academy style: a ladder every item climbs, so progress
 * reads as "how well do I know this" rather than a raw percentage.
 */
export type Mastery = 'new' | 'attempted' | 'familiar' | 'proficient' | 'mastered';

export const MASTERY_ORDER: Mastery[] = ['new', 'attempted', 'familiar', 'proficient', 'mastered'];

export const MASTERY_LABEL: Record<Mastery, string> = {
  new: 'Not started',
  attempted: 'Attempted',
  familiar: 'Familiar',
  proficient: 'Proficient',
  mastered: 'Mastered',
};

export const MASTERY_COLOR: Record<Mastery, string> = {
  new: '#3A3F48',
  attempted: '#FF9600',
  familiar: '#5BA8FF',
  proficient: '#A970FF',
  mastered: '#FFD23F',
};

/** Clean runs needed, at 80%+, to count as mastered. */
const MASTER_AFTER = 3;

export function masteryOf(rec: AttemptRecord | undefined): Mastery {
  if (!rec || rec.tries === 0) return 'new';
  const acc = rec.clean / rec.tries;
  if (acc < 0.5) return 'attempted';
  if (acc < 0.8) return 'familiar';
  return rec.clean >= MASTER_AFTER ? 'mastered' : 'proficient';
}

/** Mastery points for a set of items: 0 per new item up to 4 per mastered one. */
export function masteryPoints(levels: Mastery[]): { points: number; max: number } {
  return {
    points: levels.reduce((s, l) => s + MASTERY_ORDER.indexOf(l), 0),
    max: levels.length * (MASTERY_ORDER.length - 1),
  };
}
