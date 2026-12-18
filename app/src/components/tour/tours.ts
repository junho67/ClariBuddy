import type { LocalState } from '../../storage/localStore';
import { MASCOT_NAME } from '../Mascot';
import type { TourStep } from './tourStore';

export const HOME_TOUR_KEY = 'tour:home:v2';
export const PRACTICE_TOUR_KEY = 'tour:practice:v2';
export const ALL_TOURS = [HOME_TOUR_KEY, PRACTICE_TOUR_KEY];

/**
 * Whether to walk the learner through a screen: always when they asked for
 * it again in Settings, and otherwise once, for beginners and for anyone who
 * has not practiced yet.
 */
export function wantsTour(state: Pick<LocalState, 'seen' | 'level' | 'attempts'>, key: string): boolean {
  const seen = state.seen?.[key];
  if (seen === false) return true;
  if (seen) return false;
  return (state.level ?? 'beginner') === 'beginner' || Object.keys(state.attempts ?? {}).length === 0;
}

/** Home: where everything is, ending with the learner starting their first lesson. */
export function homeTour(go: { top: () => Promise<void>; lesson: () => Promise<void> }): TourStep[] {
  return [
    {
      title: `Hi, I'm ${MASCOT_NAME}!`,
      body: 'Let me show you around. It only takes a minute.',
      mood: 'wave',
      before: go.top,
    },
    {
      target: 'home.lesson',
      title: 'Your next lesson',
      body: 'The glowing button is where you are on the path. Each lesson opens the next one.',
      mood: 'point',
      before: go.lesson,
    },
    {
      target: 'home.stats',
      title: 'Streak and XP',
      body: 'Practice a little every day to keep the flame lit. Every lesson earns XP for new looks in my closet.',
      mood: 'cheer',
      before: go.top,
    },
    {
      target: 'home.doors',
      title: 'Quests and the room',
      body: 'Quests are small goals for today. The room shows who is practicing right now.',
      mood: 'think',
    },
    {
      target: 'tab.Library',
      title: 'Songs',
      body: 'Tap here for songs to play along with.',
      mood: 'point',
    },
    {
      target: 'tab.Bank',
      title: 'Drills',
      body: 'Quick exercises, a tuner and a warm-up.',
      mood: 'point',
    },
    {
      target: 'tab.Analytics',
      title: 'Stats and Settings',
      body: 'Your progress. Settings are at the bottom, if you want me to show you around again.',
      mood: 'point',
    },
    {
      target: 'home.lesson',
      title: 'Your turn!',
      body: 'Tap the glowing button, then START.',
      mood: 'wow',
      tap: true,
      before: go.lesson,
    },
  ];
}

/** Practice: how a run works, one part of the screen at a time. */
export const PRACTICE_TOUR: TourStep[] = [
  {
    target: 'practice.staff',
    title: 'Read the note 🎵',
    body: 'The yellow note is the one to play now.',
    mood: 'point',
  },
  {
    target: 'practice.fingers',
    title: 'Cover the yellow holes',
    body: 'Yellow means press it. Cover those holes and keys with your fingers.',
    mood: 'think',
  },
  {
    target: 'practice.tuner',
    title: 'Blow!',
    body: 'I listen through the mic. Play the right note and the next one lights up.',
    mood: 'play',
  },
  {
    target: 'practice.hands',
    title: 'See the hands',
    body: 'Tap here to see where each finger goes on the 3D clarinet.',
    mood: 'point',
  },
  {
    target: 'practice.camera',
    title: 'Finger camera',
    body: 'If you like, the camera checks your fingers too. It is off until you tap it.',
    mood: 'idle',
  },
];
