import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ExperienceLevel } from '../navigation/types';
import type { PlanSpec } from '../data/plan';
import type { ScoreEvent } from '../data/repertoire';
import type { HazelFur } from '../components/hazel/hazelSvg';

const STORAGE_KEY = 'claribuddy:v1';

export interface SongProgress {
  bestMistakeCount: number;
  bestElapsedMs: number;
  playCount: number;
  lastPlayedAt: string; // ISO timestamp
}

/**
 * One practice item's record.
 *
 * Accuracy, not points: `clean / tries` is a number a learner can act on,
 * whereas an XP total only ever goes up and so says nothing about whether the
 * thing is learned.
 */
export interface AttemptRecord {
  tries: number;
  /** Runs finished with no wrong notes. */
  clean: number;
  /** Best (lowest) wrong-note count across all tries. */
  bestMistakes: number;
  lastAt: string;
}

/** A score the learner brought in from a MusicXML or MIDI file. */
export interface ImportedScore {
  id: string;
  title: string;
  composer: string | null;
  /** Quarter notes per minute, from the file; used for the listen button. */
  tempo: number | null;
  /** Written pitch for B♭ clarinet, rhythm and bars kept. */
  events: ScoreEvent[];
  /** The file it came from, for the learner's reference. */
  sourceFile: string;
  createdAt: string;
}

export interface LocalState {
  onboardingComplete: boolean;
  level: ExperienceLevel | null;
  /** Which clarinet the learner owns; see data/instruments.ts. */
  instrumentId: string | null;
  progress: Record<string, SongProgress>;
  /** Per lesson / drill / checkpoint id. */
  attempts: Record<string, AttemptRecord>;
  /** The active study plan, or null before the learner sets one up. */
  plan: PlanSpec | null;
  /** Non-lesson completions, e.g. a guide the learner has read. */
  marks: Record<string, string>;
  /** Song ids the learner starred in the library. */
  favorites: string[];
  /** Consecutive days with any activity. */
  streak: number;
  /** ISO date (yyyy-mm-dd) of the last activity, for the streak. */
  lastActiveDay: string | null;
  /** Lifetime XP. */
  xp: number;
  /** XP earned on `xpDay`; reads as 0 on any other day. */
  xpToday: number;
  xpDay: string | null;
  /** XP a day counts as "goal met". */
  dailyGoal: number;
  /** One-off UI moments already shown, e.g. the first-visit tour. */
  seen: Record<string, boolean>;
  /** Which path Home shows; null until the learner picks (defaults by level). */
  homeMode: 'course' | 'concert' | null;
  /** Scores the learner imported, newest first. */
  scores: ImportedScore[];
  /**
   * XP spent in the shop. Lifetime `xp` never goes down, so the stats and
   * the daily goal are unaffected by shopping; what can be spent is the
   * difference (see spendableXp).
   */
  spentXp: number;
  /** Furs bought, 'classic' included from the start. */
  ownedFurs: HazelFur[];
  /** The fur Hazel wears everywhere. */
  fur: HazelFur;
  /** Daily practice reminder time, or null when reminders are off. */
  reminder: { hour: number; minute: number } | null;
  /** Whether the learner has been offered reminders (asked once, after a first run). */
  reminderAsked: boolean;
}

const DEFAULT_STATE: LocalState = {
  onboardingComplete: false,
  level: null,
  instrumentId: null,
  progress: {},
  attempts: {},
  plan: null,
  marks: {},
  favorites: [],
  streak: 0,
  lastActiveDay: null,
  xp: 0,
  xpToday: 0,
  xpDay: null,
  dailyGoal: 30,
  seen: {},
  homeMode: null,
  scores: [],
  spentXp: 0,
  ownedFurs: ['classic'],
  fur: 'classic',
  reminder: null,
  reminderAsked: false,
};

/** XP for finishing a run, and the bonus when it had no wrong notes. */
export const XP_PER_RUN = 10;
export const XP_CLEAN_BONUS = 5;
export const XP_PER_MARK = 5;

/**
 * On-device persistence for the local (no-backend) MVP — see PRD 5.1/5.3.
 * There is exactly one "user": this device. If a real backend is added
 * later (e.g. for the admin dashboard in user story 4), this is the shape
 * to sync up rather than replace wholesale.
 */
export async function loadLocalState(): Promise<LocalState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STATE;
  }
}

async function saveLocalState(state: LocalState): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export async function completeOnboarding(level: ExperienceLevel): Promise<LocalState> {
  const state = await loadLocalState();
  const updated: LocalState = { ...state, onboardingComplete: true, level };
  await saveLocalState(updated);
  return updated;
}

export async function setInstrument(instrumentId: string): Promise<LocalState> {
  const state = await loadLocalState();
  const updated: LocalState = { ...state, instrumentId };
  await saveLocalState(updated);
  return updated;
}

/**
 * Local calendar day. toISOString() would give the UTC day, which rolls over
 * at 9 a.m. in Korea — a streak has to follow the learner's own midnight.
 */
const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The streak as it stands right now: a streak whose last day is before yesterday is already broken. */
export function currentStreak(state: LocalState): number {
  const today = dayKey(new Date());
  const yesterday = dayKey(new Date(Date.now() - 86400000));
  return state.lastActiveDay === today || state.lastActiveDay === yesterday ? state.streak : 0;
}

export function practicedToday(state: LocalState): boolean {
  return state.lastActiveDay === dayKey(new Date());
}

export function xpEarnedToday(state: LocalState): number {
  return state.xpDay === dayKey(new Date()) ? state.xpToday : 0;
}

function withXp(state: LocalState, gained: number): LocalState {
  const today = dayKey(new Date());
  const base = state.xpDay === today ? state.xpToday : 0;
  return { ...state, xp: state.xp + gained, xpToday: base + gained, xpDay: today };
}

/** Advances the streak: same day is a no-op, yesterday extends, older resets. */
function withStreak(state: LocalState): LocalState {
  const today = dayKey(new Date());
  if (state.lastActiveDay === today) return state;
  const yesterday = dayKey(new Date(Date.now() - 86400000));
  const streak = state.lastActiveDay === yesterday ? state.streak + 1 : 1;
  return { ...state, streak, lastActiveDay: today };
}

/**
 * Records one run of a lesson, drill or checkpoint.
 *
 * `mistakes` is the count of wrong notes; a run with none is "clean", and it
 * is the clean-run rate that the plan and the analytics screen read.
 */
export async function recordAttempt(
  key: string,
  result: { mistakes: number }
): Promise<LocalState> {
  const state = await loadLocalState();
  const prev = state.attempts[key];
  const next: AttemptRecord = {
    tries: (prev?.tries ?? 0) + 1,
    clean: (prev?.clean ?? 0) + (result.mistakes === 0 ? 1 : 0),
    bestMistakes: prev ? Math.min(prev.bestMistakes, result.mistakes) : result.mistakes,
    lastAt: new Date().toISOString(),
  };
  const gained = XP_PER_RUN + (result.mistakes === 0 ? XP_CLEAN_BONUS : 0);
  const updated = withXp(withStreak({ ...state, attempts: { ...state.attempts, [key]: next } }), gained);
  await saveLocalState(updated);
  return updated;
}

export async function setPlan(plan: PlanSpec | null): Promise<LocalState> {
  const state = await loadLocalState();
  const updated: LocalState = { ...state, plan };
  await saveLocalState(updated);
  return updated;
}

export async function markDone(key: string): Promise<LocalState> {
  const state = await loadLocalState();
  const updated = withXp(
    withStreak({
      ...state,
      marks: { ...state.marks, [key]: new Date().toISOString() },
    }),
    state.marks[key] ? 0 : XP_PER_MARK
  );
  await saveLocalState(updated);
  return updated;
}

export async function setHomeMode(homeMode: 'course' | 'concert'): Promise<LocalState> {
  const state = await loadLocalState();
  const updated: LocalState = { ...state, homeMode };
  await saveLocalState(updated);
  return updated;
}

export async function setDailyGoal(xp: number): Promise<LocalState> {
  const state = await loadLocalState();
  const updated: LocalState = { ...state, dailyGoal: xp };
  await saveLocalState(updated);
  return updated;
}

export async function markSeen(key: string): Promise<LocalState> {
  const state = await loadLocalState();
  const updated: LocalState = { ...state, seen: { ...state.seen, [key]: true } };
  await saveLocalState(updated);
  return updated;
}

/**
 * The days of the current streak, newest last, as local yyyy-mm-dd strings.
 * Only the run ending at the last active day is known — older history isn't
 * stored — which is exactly what a streak calendar needs.
 */
export function streakDays(state: LocalState): string[] {
  const n = currentStreak(state);
  if (!n || !state.lastActiveDay) return [];
  const end = new Date(`${state.lastActiveDay}T00:00:00`);
  return Array.from({ length: n }, (_, i) => dayKey(new Date(end.getFullYear(), end.getMonth(), end.getDate() - (n - 1 - i))));
}

export function todayKey(): string {
  return dayKey(new Date());
}

export async function toggleFavorite(songId: string): Promise<LocalState> {
  const state = await loadLocalState();
  const has = state.favorites.includes(songId);
  const updated: LocalState = {
    ...state,
    favorites: has ? state.favorites.filter((id) => id !== songId) : [...state.favorites, songId],
  };
  await saveLocalState(updated);
  return updated;
}

export async function recordSongResult(
  songId: string,
  result: { mistakeCount: number; elapsedMs: number }
): Promise<LocalState> {
  const state = await loadLocalState();
  const prev = state.progress[songId];
  const next: SongProgress = {
    bestMistakeCount: prev ? Math.min(prev.bestMistakeCount, result.mistakeCount) : result.mistakeCount,
    bestElapsedMs: prev ? Math.min(prev.bestElapsedMs, result.elapsedMs) : result.elapsedMs,
    playCount: (prev?.playCount ?? 0) + 1,
    lastPlayedAt: new Date().toISOString(),
  };
  const updated = withStreak({ ...state, progress: { ...state.progress, [songId]: next } });
  await saveLocalState(updated);
  return updated;
}

/** Adds a score, or replaces the one with the same id. */
export async function saveScore(score: ImportedScore): Promise<LocalState> {
  const state = await loadLocalState();
  const updated: LocalState = {
    ...state,
    scores: state.scores.some((s) => s.id === score.id)
      ? state.scores.map((s) => (s.id === score.id ? score : s))
      : [score, ...state.scores],
  };
  await saveLocalState(updated);
  return updated;
}

export async function deleteScore(id: string): Promise<LocalState> {
  const state = await loadLocalState();
  const progress = { ...state.progress };
  delete progress[id];
  const updated: LocalState = { ...state, scores: state.scores.filter((s) => s.id !== id), progress };
  await saveLocalState(updated);
  return updated;
}

export async function setReminder(reminder: LocalState['reminder']): Promise<LocalState> {
  const state = await loadLocalState();
  const updated: LocalState = { ...state, reminder, reminderAsked: true };
  await saveLocalState(updated);
  return updated;
}

export async function markReminderAsked(): Promise<LocalState> {
  const state = await loadLocalState();
  const updated: LocalState = { ...state, reminderAsked: true };
  await saveLocalState(updated);
  return updated;
}

export function spendableXp(state: LocalState): number {
  return Math.max(0, state.xp - state.spentXp);
}

/**
 * Buys a fur and puts it on. Returns null, changing nothing, when it is
 * already owned or there isn't enough XP.
 */
export async function buyFur(fur: HazelFur, price: number): Promise<LocalState | null> {
  const state = await loadLocalState();
  if (state.ownedFurs.includes(fur) || spendableXp(state) < price) return null;
  const updated: LocalState = {
    ...state,
    spentXp: state.spentXp + price,
    ownedFurs: [...state.ownedFurs, fur],
    fur,
  };
  await saveLocalState(updated);
  return updated;
}

export async function equipFur(fur: HazelFur): Promise<LocalState> {
  const state = await loadLocalState();
  if (!state.ownedFurs.includes(fur)) return state;
  const updated: LocalState = { ...state, fur };
  await saveLocalState(updated);
  return updated;
}

export async function resetLocalState(): Promise<LocalState> {
  await saveLocalState(DEFAULT_STATE);
  return DEFAULT_STATE;
}

export { DEFAULT_STATE };
