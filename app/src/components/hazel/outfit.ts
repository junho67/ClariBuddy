import { UNITS } from '../../data/curriculum';
import type { LocalState } from '../../storage/localStore';
import type { HazelItem } from './hazelSvg';

/** How many units have every lesson and the check-in played at least once. */
export function unitsCompleted(state: Pick<LocalState, 'attempts'>): number {
  const done = (k: string) => (state.attempts[k]?.tries ?? 0) > 0;
  return UNITS.filter((u) => u.lessons.every((l) => done(l.id)) && (!u.checkpoint || done(u.checkpoint.id))).length;
}

/**
 * Hazel dresses up as you progress: one new item per finished unit, and a
 * crown for the whole course.
 */
export const OUTFIT_STEPS: { item: HazelItem; label: string }[] = [
  { item: 'bowtie', label: 'a bow tie' },
  { item: 'beret', label: 'a beret' },
  { item: 'medal', label: 'a gold medal' },
  { item: 'crown', label: 'a crown' },
];

export function outfitFor(units: number): HazelItem[] {
  return OUTFIT_STEPS.slice(0, Math.min(units, OUTFIT_STEPS.length)).map((s) => s.item);
}
