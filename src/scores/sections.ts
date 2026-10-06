import type { ScoreEvent } from '../data/repertoire';
import type { ImportedScore } from '../storage/localStore';
import type { RootStackParamList } from '../navigation/types';

/** How many bars one practice section of an imported score covers. */
export const BARS_PER_SECTION = 8;

export interface ScoreSection {
  /** Index of the section, 0-based; used in the attempt key. */
  index: number;
  /** First and last bar, 1-based, for display. */
  fromBar: number;
  toBar: number;
  events: ScoreEvent[];
}

/**
 * An imported score cut into short sections, the way concert pieces are
 * learned in steps. Sections with no notes in them (all rests) are skipped.
 */
export function sectionsOf(score: ImportedScore): ScoreSection[] {
  const groups = new Map<number, ScoreEvent[]>();
  for (const e of score.events) {
    const i = Math.floor(e.bar / BARS_PER_SECTION);
    const list = groups.get(i) ?? [];
    list.push(e);
    groups.set(i, list);
  }
  return Array.from(groups.entries())
    .filter(([, events]) => events.some((e) => e.pitch))
    .sort(([a], [b]) => a - b)
    .map(([index, events]) => ({
      index,
      fromBar: Math.min(...events.map((e) => e.bar)) + 1,
      toBar: Math.max(...events.map((e) => e.bar)) + 1,
      events,
    }));
}

/** The attempt key for a run of one section, or the whole score. */
export function scoreRunKey(scoreId: string, section?: number): string {
  return section === undefined ? scoreId : `${scoreId}:s${section}`;
}

export function sectionLabel(s: ScoreSection): string {
  return s.fromBar === s.toBar ? `Bar ${s.fromBar}` : `Bars ${s.fromBar}–${s.toBar}`;
}

/** Practice params for one section of a score, or the whole of it. */
export function practiceParams(score: ImportedScore, section?: ScoreSection): RootStackParamList['Practice'] {
  return {
    imported: {
      scoreId: score.id,
      key: scoreRunKey(score.id, section?.index),
      section: section?.index,
      title: section ? `${score.title} · ${sectionLabel(section)}` : score.title,
      subtitle: score.composer ?? 'My score',
      events: section ? section.events : score.events,
    },
  };
}

export function newScoreId(): string {
  return `score-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
