import { SKILLS, SKILL_OF_LESSON, CHECKPOINT_BY_ID, type Skill, type DomainId, DOMAINS } from './curriculum';
import { DRILL_BY_ID } from './drills';
import type { AttemptRecord } from '../storage/localStore';

/**
 * Turns the raw attempt log into the numbers the app reports.
 *
 * Everything here is derived, never stored: a stored score drifts out of sync
 * with the log the moment the curriculum changes, and the log is small enough
 * that recomputing it costs nothing.
 */

/** Which skill an attempt key belongs to, whatever kind of item it was. */
export function skillOfKey(key: string): string | undefined {
  if (SKILL_OF_LESSON[key]) return SKILL_OF_LESSON[key];
  if (DRILL_BY_ID[key]) return DRILL_BY_ID[key].skillId;
  const cp = CHECKPOINT_BY_ID[key];
  if (cp) return cp.skillIds[0];
  return undefined;
}

export interface SkillStat {
  skill: Skill;
  tries: number;
  clean: number;
  /** Clean-run rate, 0-1. Undefined until the skill has been attempted. */
  accuracy?: number;
}

export function skillStats(attempts: Record<string, AttemptRecord>): SkillStat[] {
  const totals: Record<string, { tries: number; clean: number }> = {};
  for (const [key, rec] of Object.entries(attempts)) {
    const skillId = skillOfKey(key);
    if (!skillId) continue;
    const t = (totals[skillId] ??= { tries: 0, clean: 0 });
    t.tries += rec.tries;
    t.clean += rec.clean;
  }
  return SKILLS.map((skill) => {
    const t = totals[skill.id];
    return {
      skill,
      tries: t?.tries ?? 0,
      clean: t?.clean ?? 0,
      accuracy: t && t.tries > 0 ? t.clean / t.tries : undefined,
    };
  });
}

/** Accuracy keyed by skill id, for the planner. */
export function accuracyBySkill(attempts: Record<string, AttemptRecord>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of skillStats(attempts)) {
    if (s.accuracy !== undefined) out[s.skill.id] = s.accuracy;
  }
  return out;
}

export interface DomainStat {
  id: DomainId;
  label: string;
  tries: number;
  accuracy?: number;
  /** Skills in this domain that have been attempted at all. */
  covered: number;
  total: number;
}

export function domainStats(attempts: Record<string, AttemptRecord>): DomainStat[] {
  const stats = skillStats(attempts);
  return DOMAINS.map((d) => {
    const inDomain = stats.filter((s) => s.skill.domain === d.id);
    const tries = inDomain.reduce((n, s) => n + s.tries, 0);
    const clean = inDomain.reduce((n, s) => n + s.clean, 0);
    return {
      id: d.id,
      label: d.label,
      tries,
      accuracy: tries > 0 ? clean / tries : undefined,
      covered: inDomain.filter((s) => s.tries > 0).length,
      total: inDomain.length,
    };
  });
}

/** The skills most worth practicing next: attempted, and scoring lowest. */
export function weakestSkills(attempts: Record<string, AttemptRecord>, n = 3): SkillStat[] {
  return skillStats(attempts)
    .filter((s) => s.tries > 0)
    .sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0))
    .slice(0, n);
}

/** Skills never attempted, in curriculum order — what to start next. */
export function untouchedSkills(attempts: Record<string, AttemptRecord>): SkillStat[] {
  return skillStats(attempts).filter((s) => s.tries === 0);
}

export interface OverallStat {
  tries: number;
  clean: number;
  accuracy?: number;
  itemsAttempted: number;
}

export function overall(attempts: Record<string, AttemptRecord>): OverallStat {
  const list = Object.values(attempts);
  const tries = list.reduce((n, r) => n + r.tries, 0);
  const clean = list.reduce((n, r) => n + r.clean, 0);
  return {
    tries,
    clean,
    accuracy: tries > 0 ? clean / tries : undefined,
    itemsAttempted: list.length,
  };
}

export const pct = (v: number | undefined) => (v === undefined ? '—' : `${Math.round(v * 100)}%`);
