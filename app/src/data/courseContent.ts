/**
 * Course material.
 *
 * Technique text is drawn from the method book the learner supplied
 * (Band Beginnings — Clarinet Book, kept in reference/) and marked with its
 * page. The troubleshooting entries are the part a beginner cannot get from a
 * fingering chart: what a wrong sound means and what to change.
 */

import type { KeyId } from './fingerings';
import type { Framing } from '../components/Clarinet3D';

/**
 * What the 3D clarinet shows beside a guide page. Either the instrument
 * pulled apart at a stage of assembly, or put together with hands on it and
 * some keys lit.
 */
export interface View3D {
  /** 0..6, the assembly tutorial's stages; 0 = every part laid out. Omit for the whole instrument. */
  assemblyStep?: number;
  /** Keys to light, and press when hands are shown. */
  keys?: KeyId[];
  hands?: boolean;
  framing?: Framing;
  /** Turn slowly; off when the point is a particular key facing the camera. */
  rotate?: boolean;
  /** A looping demonstration instead: 'cork' shows grease going onto a tenon cork. */
  demo?: 'cork';
}

/** Parts laid out and turning: the default for anything about the instrument itself. */
const APART: View3D = { assemblyStep: 0, framing: 'assembly', rotate: true };
/** Close on the mouthpiece with the reed on, reed towards the camera. */
const MOUTHPIECE: View3D = { assemblyStep: 1, framing: 'mouthpiece', rotate: false };
/** Hands on, facing the camera, with these keys pressed. */
const play = (keys: KeyId[], framing: Framing = 'keys'): View3D => ({ keys, hands: true, framing, rotate: false });

export interface Step {
  title: string;
  body: string;
  view?: View3D;
}

export interface Fault {
  /** What the learner hears or feels. */
  symptom: string;
  causes: string[];
  fix: string;
}

export interface Guide {
  id: string;
  title: string;
  /** One line on why this matters. */
  promise: string;
  minutes: number;
  steps: Step[];
  /** Self-checks — how to know it is right without a teacher. */
  checks: string[];
  tips: string[];
  faults: Fault[];
  source?: string;
  /** The 3D view on the intro page; each step can set its own. */
  view?: View3D;
}

export const GUIDES: Guide[] = [
  {
    id: 'embouchure',
    title: 'Mouth shape',
    promise: 'Get this right and the sound comes.',
    minutes: 5,
    source: 'Book pp. 3–5',
    view: MOUTHPIECE,
    steps: [
      { title: 'Flat bottom lip', body: 'Lip just over your bottom teeth.', view: MOUTHPIECE },
      { title: 'Reed on the lip', body: 'Reed faces down, resting on your lip.', view: MOUTHPIECE },
      { title: 'Top teeth on top', body: 'About 6 mm in. Keep them there.', view: MOUTHPIECE },
      { title: 'Corners in', body: 'Say "ee—oo". Seal all around.', view: MOUTHPIECE },
      { title: 'Chin down', body: 'Flat, pointed chin. Keep the seal.', view: { framing: 'hero', rotate: true } },
      { title: 'Blow', body: 'Fast, cool air. Breathe through the corners.', view: play(['T', 'L1', 'L2', 'L3']) },
    ],
    checks: ['Chin flat?', 'Cheeks in?', 'Top teeth stay on?', 'Bottom teeth covered?'],
    tips: ['Thick milkshake, thin straw 🥤', 'Wet the reed 30 s first', 'Use a mirror 🪞', 'Rotate 2–3 reeds'],
    faults: [
      {
        symptom: 'No sound',
        causes: ['Dry reed', 'Too little mouthpiece', 'Biting', 'Slow air'],
        fix: 'Wet reed, 6 mm in, lip over teeth, fast air.',
      },
      {
        symptom: 'Squeak!',
        causes: ['Too much mouthpiece', 'Lip curled in', 'Leaky hole'],
        fix: 'Less mouthpiece, chin down, cover holes fully.',
      },
      {
        symptom: 'Airy sound',
        causes: ['Leaky corners', 'Puffed cheeks'],
        fix: 'Corners in, cheeks flat, steady air.',
      },
      {
        symptom: 'Lip hurts',
        causes: ['Biting too hard'],
        fix: 'Less bite, faster air. Take a break.',
      },
    ],
  },
  {
    id: 'assembly',
    title: 'Build & care',
    promise: 'Same way, every time.',
    minutes: 4,
    source: 'Book pp. 6–8',
    view: APART,
    steps: [
      { title: 'Case right-side up', body: 'Logo on top before you open.', view: APART },
      {
        title: 'Cork grease',
        body: 'A tiny bit, every 2–3 days. Draw a ring round the cork, then rub it in.',
        view: { demo: 'cork', framing: 'cork', rotate: false },
      },
      { title: 'Bottom up', body: 'Bell first. Twist, don’t push.', view: { assemblyStep: 2, framing: 'assembly', rotate: true } },
      { title: 'Mind the bridge key', body: 'Press the rings, then join.', view: { assemblyStep: 3, framing: 'assembly', rotate: true } },
      {
        title: 'Barrel, then mouthpiece',
        body: 'Thumb hole lines up with the register key.',
        view: { assemblyStep: 5, framing: 'assembly', rotate: true },
      },
      { title: 'After playing', body: 'Take apart, swab it dry.', view: APART },
    ],
    checks: ['Bridge keys line up?', 'All straight?', 'Reed centered?'],
    tips: ['Twist the wood, not the keys', 'Stiff? More grease 🧈', 'Store reeds flat'],
    faults: [
      { symptom: 'Won’t go on', causes: ['Dry cork', 'Pushing'], fix: 'Grease it and twist gently.' },
      { symptom: 'One note won’t play', causes: ['Bridge key off', 'Bent key'], fix: 'Re-join with the rings pressed.' },
    ],
  },
  {
    id: 'holding',
    title: 'How to hold it',
    promise: 'Good hands = fast fingers.',
    minutes: 3,
    source: 'Book pp. 9–10',
    view: play([], 'full'),
    steps: [
      { title: 'Right hand low', body: 'Thumb under the thumb rest.', view: play(['R1', 'R2', 'R3']) },
      { title: 'Left hand high', body: 'Thumb covers the back hole.', view: play(['T', 'L1', 'L2', 'L3']) },
      { title: 'Finger pads', body: 'Cover with the pad, not the tip.', view: play(['T', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3']) },
      { title: 'Sit tall', body: 'Clarinet at 30°. Head up.', view: { hands: true, framing: 'hero', rotate: true } },
    ],
    checks: ['Wrists straight?', 'Fingers low?', 'Head up?'],
    tips: ['Don’t look down 👀', 'Cover, don’t press', 'Keep fingers close'],
    faults: [
      { symptom: 'Low notes fail', causes: ['Leaky hole'], fix: 'Check for full rings on your fingertips.' },
      { symptom: 'Slow fingers', causes: ['Lifting too high', 'Tense'], fix: 'Fingers low, shoulders down, go slow.' },
    ],
  },
  {
    id: 'practice-method',
    title: 'How to practice',
    promise: '15 smart minutes.',
    minutes: 3,
    view: { framing: 'hero', rotate: true },
    steps: [
      { title: '1′ wet the reed', body: 'Plan today’s goal.', view: MOUTHPIECE },
      { title: '2′ mouthpiece only', body: 'Steady "eee" sound.', view: MOUTHPIECE },
      { title: '4′ long tones', body: 'One note, steady as you can.', view: play(['T', 'L1']) },
      { title: '5′ new note', body: 'Slow and correct.', view: play(['T', 'L1', 'L2']) },
      { title: '3′ a song', body: 'End on your best bar 🎵', view: { hands: true, framing: 'hero', rotate: true } },
    ],
    checks: ['Same order daily?', 'Slowed down hard spots?', 'Know what improved?'],
    tips: ['Daily beats long 📅', '3 slow in a row, then faster', 'End on a win 🏆'],
    faults: [
      { symptom: 'Lost my sound', causes: ['Days off'], fix: 'Normal! 10 min a day brings it back.' },
      { symptom: 'Not improving', causes: ['Only full run-throughs'], fix: 'Loop the 2 hard bars slowly.' },
    ],
  },
  {
    id: 'accidentals',
    title: 'Sharps & flats',
    promise: 'The notes between the notes.',
    minutes: 4,
    view: play(['ThGs']),
    steps: [
      {
        title: '♯ means a half step up',
        body: 'F♯ sits just above F. Lift your thumb, keep your left index down.',
        view: play(['L1']),
      },
      {
        title: '♭ means a half step down',
        body: 'B♭ sits just below B. Press the A key and the register key with your thumb.',
        view: play(['REG', 'ThA']),
      },
      {
        title: 'One key, two names',
        body: 'G♯ and A♭ are the same sound. Press the small key just below the A key.',
        view: play(['ThGs']),
      },
      {
        title: 'Pinky levers',
        body: 'C♯: finger C, then add your left pinky on the C♯ key, just below your ring finger.',
        view: play(['T', 'L1', 'L2', 'L3', 'LpGs']),
      },
      {
        title: 'Side keys',
        body: 'E♭: finger D, then roll your right index onto the lowest side key.',
        view: play(['T', 'L1', 'L2', 'RS4']),
      },
      {
        title: 'A sign lasts the whole bar',
        body: 'Once a ♯ or ♭ appears, every same note after it in that bar keeps it. The bar line resets it.',
      },
    ],
    checks: ['F♯ without the thumb?', 'B♭ with the register key?', 'C♯ pinky on the right lever?', 'Know G♯ = A♭?'],
    tips: ['Say the note name out loud ♯♭', 'Practice each one next to its neighbour', 'Check the key signature first 🔑'],
    faults: [
      { symptom: 'B♭ squeaks', causes: ['Thumb still on the hole'], fix: 'Thumb only on the register key, hole open.' },
      { symptom: 'E♭ sounds like D', causes: ['Side key not fully down'], fix: 'Roll the index further; press the key until it stops.' },
      { symptom: 'Missed a sharp mid-bar', causes: ['Forgot it carries on'], fix: 'Circle the first ♯/♭ in each bar until it sticks.' },
    ],
  },
];

export const GUIDE_BY_ID: Record<string, Guide> = Object.fromEntries(
  GUIDES.map((g) => [g.id, g])
);

/** Extra material attached to a specific lesson. */
export interface LessonNote {
  goal: string;
  tips: string[];
  advanceWhen: string;
  /** Guide to read alongside this lesson. */
  guideId?: string;
}

export const LESSON_NOTES: Record<string, LessonNote> = {
  'l1-e': {
    goal: 'Hold E steady for at least four beats.',
    tips: [
      'Your left thumb covers the hole on the back — keep your thumbnail off the register key.',
      'Index finger low over its hole. Let the other fingers relax and hover.',
      'Once you get a sound, don\'t worry about pitch yet. First make sure it doesn\'t cut out.',
    ],
    advanceWhen: 'Move on when it starts cleanly four times in a row.',
    guideId: 'embouchure',
  },
  'l1-ed': {
    goal: 'Switch between the two notes without the sound breaking.',
    tips: [
      'Only your fingers move — keep the air flowing. Stopping your breath when you change notes is the most common mistake.',
      'When your middle finger goes down, check your index finger doesn\'t lift with it.',
    ],
    advanceWhen: 'Move on when there\'s no blip between the two notes.',
    guideId: 'holding',
  },
  'l1-edc': {
    goal: 'Play the three notes in order, and backwards too.',
    tips: [
      'Your ring finger is the least cooperative one. It\'s fine to spend extra time here.',
      'Try putting all three fingers down at once as a separate exercise.',
    ],
    advanceWhen: 'Move on when E→D→C and C→D→E both flow without getting stuck.',
    guideId: 'holding',
  },
  'l2-f': {
    goal: 'Lift everything except your thumb to play F.',
    tips: [
      'Don\'t flick your fingers up — just lift them slightly off the holes.',
      'F tends to sound thin. Speed your air up a little.',
    ],
    advanceWhen: 'Move on when E and F sound about the same when you switch.',
  },
  'l2-g': {
    goal: 'Lift every finger and play a steady open G.',
    tips: [
      'With no fingers down, open G can feel wobbly. Rest your right hand lightly on the clarinet for balance.',
      'Squeaking a lot on this note? Take in a little less mouthpiece.',
    ],
    advanceWhen: 'Move on when you can hold G for four beats and step down cleanly to F.',
    guideId: 'embouchure',
  },
  'five-note-scale': {
    goal: 'Go up and down from C to G at an even speed with an even sound.',
    tips: [
      'At a slow tempo, listen for whether every note is the same volume. G usually gets quieter.',
      'Coming down is harder than going up. Practice the way down more.',
    ],
    advanceWhen: 'Move on when you can go up and back down in one breath.',
    guideId: 'practice-method',
  },
  'tone-builder': {
    goal: 'Hold one long note without it wobbling, right to the end.',
    tips: [
      'Don\'t stop the note with your tongue — let the air fade out to finish it.',
      'How long the tuner needle stays in the middle is your real score.',
    ],
    advanceWhen: 'Move on when you can hold one note evenly for eight beats or more.',
    guideId: 'practice-method',
  },
};

export function lessonNote(lessonId: string): LessonNote | undefined {
  return LESSON_NOTES[lessonId];
}

/** Everything the course promises, for the overview screen. */
export const COURSE_INCLUDES = [
  { label: 'Step-by-step lessons', detail: '22 lessons: the method book, then sharps & flats' },
  { label: 'Technique guides', detail: 'Mouth shape · posture · assembly · practice · sharps & flats, in 3D' },
  { label: 'Troubleshooting', detail: '12 common problems, what causes them, how to fix them' },
  { label: 'Songs', detail: '20 folk and classical tunes that unlock as you learn notes' },
  { label: '3D fingerings', detail: 'See exactly which keys, with real hand shapes' },
  { label: 'Pitch check', detail: 'Listens through the mic and tells you instantly' },
];
