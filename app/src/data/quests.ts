import type { QuestLog } from '../storage/localStore';
import type { IconName } from '../components/ui/Icon';

/**
 * Daily quests: three small targets that reset at midnight, each paying a
 * little XP when collected. They count what a session already produces
 * (see QuestLog), so nothing extra has to be recorded for them.
 */
export interface Quest {
  id: string;
  /** The title, in English (also its translation key); `{n}` is the target. */
  titleKey: string;
  icon: IconName;
  target: number;
  xp: number;
  count: (q: QuestLog, xpToday: number) => number;
}

/** A few of each kind; the day picks one of each so tomorrow is a little different. */
const POOL: Quest[][] = [
  [
    { id: 'runs-2', titleKey: 'Finish {n} lessons', icon: 'target', target: 2, xp: 10, count: (q) => q.runs },
    { id: 'runs-3', titleKey: 'Finish {n} lessons', icon: 'target', target: 3, xp: 15, count: (q) => q.runs },
    { id: 'runs-4', titleKey: 'Finish {n} lessons', icon: 'target', target: 4, xp: 20, count: (q) => q.runs },
  ],
  [
    { id: 'clean-1', titleKey: 'Play {n} with no wrong notes', icon: 'spark', target: 1, xp: 10, count: (q) => q.clean },
    { id: 'clean-2', titleKey: 'Play {n} with no wrong notes', icon: 'spark', target: 2, xp: 20, count: (q) => q.clean },
  ],
  [
    { id: 'song-1', titleKey: 'Finish a song', icon: 'note', target: 1, xp: 15, count: (q) => q.songs },
    { id: 'xp-40', titleKey: 'Earn {n} XP', icon: 'bolt', target: 40, xp: 15, count: (_, xp) => xp },
    { id: 'xp-60', titleKey: 'Earn {n} XP', icon: 'bolt', target: 60, xp: 20, count: (_, xp) => xp },
  ],
];

/** Today's three quests. The same all day, different tomorrow. */
export function questsFor(day: string): Quest[] {
  const n = day.split('-').reduce((s, part) => s * 31 + parseInt(part, 10), 7);
  return POOL.map((group, i) => group[(n + i * 3) % group.length]);
}
