import { UNITS, SKILL_OF_LESSON, SKILL_BY_ID } from './curriculum';
import { DRILLS, type Drill } from './drills';

/**
 * The study plan.
 *
 * A plan is not a list of everything there is to do — that already exists, and
 * it is the reason people stall. It is one answer to "what do I do today",
 * sized to the minutes the learner said they have, rebuilt whenever the target
 * date moves. Completed work is never regenerated away: the plan is a pure
 * function of the spec, so day N holds the same items every time it is drawn.
 */
export interface PlanItem {
  kind: 'lesson' | 'drill' | 'checkpoint';
  refId: string;
  title: string;
  skillId: string;
  minutes: number;
}

export interface PlanDay {
  /** 1-based day number within the plan. */
  index: number;
  dateISO: string;
  items: PlanItem[];
  minutes: number;
  /** True for the days the learner said they would not practice. */
  rest: boolean;
}

export interface PlanSpec {
  startISO: string;
  weeks: number;
  minutesPerDay: number;
  /** Practice days per week, 3–7. */
  daysPerWeek: number;
  /**
   * Which weekdays are practice days, 0 = Sunday. Plans saved before the
   * learner could pick days have none; they rest on the last days of each
   * week counted from the start date, as they always did.
   */
  practiceDays?: number[];
}

/** The weekdays a plan starts with for a number of days: weekdays first, spread out. */
export function defaultPracticeDays(daysPerWeek: number): number[] {
  const n = Math.max(1, Math.min(7, Math.round(daysPerWeek)));
  const picks: Record<number, number[]> = {
    1: [3],
    2: [2, 4],
    3: [1, 3, 5],
    4: [1, 2, 4, 5],
    5: [1, 2, 3, 4, 5],
    6: [1, 2, 3, 4, 5, 6],
    7: [0, 1, 2, 3, 4, 5, 6],
  };
  return picks[n];
}

/** The weekdays a plan practices on, for plans saved with or without a choice. */
export function practiceDaysOf(spec: PlanSpec): number[] {
  if (spec.practiceDays?.length) return [...new Set(spec.practiceDays)].sort((a, b) => a - b);
  const start = new Date(`${spec.startISO}T00:00:00`).getDay();
  const n = Math.max(1, Math.min(7, spec.daysPerWeek));
  return Array.from({ length: n }, (_, k) => (start + k) % 7).sort((a, b) => a - b);
}

export const DEFAULT_SPEC: PlanSpec = {
  startISO: todayISO(),
  weeks: 8,
  minutesPerDay: 20,
  daysPerWeek: 5,
};

export function todayISO(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(`${fromISO}T00:00:00`).getTime();
  const b = new Date(`${toISO}T00:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

/** Whether a date is a rest day under the plan's chosen weekdays. */
function restDay(dateISO: string, days: Set<number>): boolean {
  return !days.has(new Date(`${dateISO}T00:00:00`).getDay());
}

/** Every teachable item, in the order the course introduces it. */
function syllabusQueue(): PlanItem[] {
  const out: PlanItem[] = [];
  for (const unit of UNITS) {
    for (const lesson of unit.lessons) {
      out.push({
        kind: 'lesson',
        refId: lesson.id,
        title: lesson.title,
        skillId: SKILL_OF_LESSON[lesson.id] ?? 'f-left3',
        minutes: 6,
      });
    }
    if (unit.checkpoint) {
      out.push({
        kind: 'checkpoint',
        refId: unit.checkpoint.id,
        title: unit.checkpoint.title,
        skillId: unit.checkpoint.skillIds[0],
        minutes: 8,
      });
    }
  }
  return out;
}

const asItem = (d: Drill): PlanItem => ({
  kind: 'drill',
  refId: d.id,
  title: d.title,
  skillId: d.skillId,
  minutes: d.minutes,
});

/**
 * Builds the day-by-day plan.
 *
 * `accuracy` is per-skill, 0-1, and only reorders the *review* slot: the new
 * material still arrives in teaching order, because reshuffling a curriculum
 * by score teaches notes before the fingerings they need.
 */
export function buildPlan(spec: PlanSpec, accuracy: Record<string, number> = {}): PlanDay[] {
  const queue = syllabusQueue();
  const totalDays = spec.weeks * 7;
  const days: PlanDay[] = [];
  const practice = new Set(practiceDaysOf(spec));

  let cursor = 0;
  /** Skills the plan has introduced so far, oldest first. */
  const seen: string[] = [];

  for (let i = 0; i < totalDays; i++) {
    const dateISO = addDaysISO(spec.startISO, i);
    const rest = restDay(dateISO, practice);
    const day: PlanDay = {
      index: i + 1,
      dateISO,
      items: [],
      minutes: 0,
      rest,
    };

    if (!rest) {
      // New material first, while attention is fresh.
      if (cursor < queue.length) {
        const next = queue[cursor++];
        day.items.push(next);
        day.minutes += next.minutes;
        if (!seen.includes(next.skillId)) seen.push(next.skillId);
      }

      // Then drills for today's skill, then review of the weakest earlier one.
      const todaySkill = day.items[0]?.skillId;
      const support = todaySkill
        ? DRILLS.filter((d) => d.skillId === todaySkill)
        : [];
      for (const d of support) {
        if (day.minutes + d.minutes > spec.minutesPerDay) break;
        day.items.push(asItem(d));
        day.minutes += d.minutes;
      }

      const weakest = [...seen]
        .filter((s) => s !== todaySkill)
        .sort((a, b) => (accuracy[a] ?? 0) - (accuracy[b] ?? 0));
      for (const skillId of weakest) {
        const pool = DRILLS.filter((d) => d.skillId === skillId);
        const pick = pool[i % Math.max(1, pool.length)];
        if (!pick) continue;
        if (day.minutes + pick.minutes > spec.minutesPerDay) break;
        if (day.items.some((it) => it.refId === pick.id)) continue;
        day.items.push(asItem(pick));
        day.minutes += pick.minutes;
      }
    }

    days.push(day);
    if (cursor >= queue.length && i > 0 && days.slice(-3).every((d) => d.items.length === 0)) {
      break;
    }
  }

  return days;
}

/** The day the learner is on: today if it is in range, else the first unfinished. */
export function currentDay(plan: PlanDay[], doneKeys: Set<string>): PlanDay | undefined {
  const today = todayISO();
  const exact = plan.find((d) => d.dateISO === today && !d.rest);
  if (exact) return exact;
  return plan.find((d) => !d.rest && d.items.some((it) => !doneKeys.has(it.refId)));
}

export function planItemDone(item: PlanItem, doneKeys: Set<string>): boolean {
  return doneKeys.has(item.refId);
}

export function skillLabel(skillId: string): string {
  return SKILL_BY_ID[skillId]?.label ?? skillId;
}
