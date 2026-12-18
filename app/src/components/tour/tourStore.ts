import { useEffect, useState } from 'react';
import type { MascotMood } from '../Mascot';

/** A box on screen, in window coordinates. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * One step of a guided tour. With `target`, Hazel points at that anchor (see
 * TourAnchor) and everything else is dimmed; without one she talks from the
 * middle of the screen. With `tap`, the step waits for the learner to press
 * the highlighted button itself instead of offering "Next".
 */
export interface TourStep {
  target?: string;
  title: string;
  body: string;
  mood?: MascotMood;
  tap?: boolean;
  /** Runs before the target is measured, e.g. to scroll it into view. */
  before?: () => void | Promise<void>;
}

interface Running {
  id: string;
  steps: TourStep[];
  index: number;
  onDone?: () => void;
}

type Measure = () => Promise<Box | null>;

const anchors = new Map<string, Measure[]>();
let running: Running | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/** Called by TourAnchor. The newest anchor with an id wins, so a pushed screen's copy is the one measured. */
export function registerAnchor(id: string, measure: Measure): () => void {
  const list = anchors.get(id) ?? [];
  list.push(measure);
  anchors.set(id, list);
  return () => {
    const now = anchors.get(id)?.filter((m) => m !== measure) ?? [];
    if (now.length) anchors.set(id, now);
    else anchors.delete(id);
  };
}

export async function measureAnchor(id: string): Promise<Box | null> {
  const list = anchors.get(id);
  if (!list?.length) return null;
  return list[list.length - 1]();
}

/** Starts a tour unless one is already showing. */
export function startTour(id: string, steps: TourStep[], onDone?: () => void) {
  if (running || !steps.length) return;
  running = { id, steps, index: 0, onDone };
  emit();
}

export function nextStep() {
  if (!running) return;
  if (running.index >= running.steps.length - 1) return endTour();
  running = { ...running, index: running.index + 1 };
  emit();
}

/** Ends the tour, finished or skipped; either way it counts as seen. */
export function endTour() {
  const done = running?.onDone;
  running = null;
  emit();
  done?.();
}

/** Ends a tour without marking it seen, e.g. when its screen goes away mid-tour. */
export function dropTour(id: string) {
  if (running?.id !== id) return;
  running = null;
  emit();
}

/** A highlighted button was pressed: a `tap` step that points at it moves on. */
export function anchorPressed(id: string) {
  const step = running?.steps[running.index];
  if (step?.tap && step.target === id) nextStep();
}

export function useTourState(): { id: string; step: TourStep; index: number; count: number } | null {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  if (!running) return null;
  return { id: running.id, step: running.steps[running.index], index: running.index, count: running.steps.length };
}
