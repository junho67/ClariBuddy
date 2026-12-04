import type { RootStackParamList } from './types';
import { DRILL_BY_ID } from '../data/drills';

export interface ItemRef {
  kind: 'lesson' | 'drill' | 'checkpoint';
  refId: string;
}

/**
 * Long tones are measured, not played through.
 *
 * A sustained-note drill has one note and no sequence, so the practice screen
 * — which exists to walk a list of notes — would call it finished the instant
 * a sound came out. These go to their own screen, which grades the thing the
 * drill is actually about: how long, and how still.
 */
export function isLongTone(drillId: string): boolean {
  const d = DRILL_BY_ID[drillId];
  return !!d && (d.skillId === 't-air' || d.skillId === 't-embouchure');
}

/**
 * Where an item opens.
 *
 * Returned rather than navigated to, so every caller stays responsible for
 * push-versus-replace while only this file knows the mapping.
 */
export type ItemRoute =
  | { screen: 'Practice'; params: RootStackParamList['Practice'] }
  | { screen: 'LongTone'; params: RootStackParamList['LongTone'] };

export function routeForItem(item: ItemRef): ItemRoute {
  if (item.kind === 'lesson') {
    return { screen: 'Practice', params: { lessonId: item.refId } };
  }
  if (item.kind === 'checkpoint') {
    return { screen: 'Practice', params: { checkpointId: item.refId } };
  }
  if (isLongTone(item.refId)) {
    return { screen: 'LongTone', params: { drillId: item.refId } };
  }
  return { screen: 'Practice', params: { drillId: item.refId } };
}

/** Structural view of a navigator, wide enough for both screens. */
interface Navigable {
  navigate(screen: 'Practice', params: RootStackParamList['Practice']): void;
  navigate(screen: 'LongTone', params: RootStackParamList['LongTone']): void;
  replace(screen: 'Practice', params: RootStackParamList['Practice']): void;
  replace(screen: 'LongTone', params: RootStackParamList['LongTone']): void;
}

export function openItem(nav: Navigable, item: ItemRef, mode: 'push' | 'replace' = 'push') {
  const route = routeForItem(item);
  if (route.screen === 'LongTone') {
    if (mode === 'replace') nav.replace('LongTone', route.params);
    else nav.navigate('LongTone', route.params);
    return;
  }
  if (mode === 'replace') nav.replace('Practice', route.params);
  else nav.navigate('Practice', route.params);
}
