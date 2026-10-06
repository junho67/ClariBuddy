/**
 * The XP burst: stars fly from the bottom of the screen into the XP counter.
 *
 * The counter (XpBadge) and the layer that draws the stars (XpBurstLayer) sit
 * in different parts of the tree, so they meet here. The badge notices its
 * number went up, asks for a burst and says where it is on screen; the layer,
 * mounted once over the whole app, flies the stars there and reports each
 * landing so the badge can count up in step.
 */

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface XpBurst {
  id: number;
  amount: number;
  /** Where the counter is right now, in window coordinates. */
  measureTarget: (cb: (r: ScreenRect) => void) => void;
  /** A star landed; `hit` counts from 1 to `of`. */
  onHit: (hit: number, of: number) => void;
  onDone: () => void;
}

type Listener = (b: XpBurst) => void;
const listeners = new Set<Listener>();
let seq = 0;

/**
 * The XP total the counter last showed. Kept outside the badge because the
 * badge unmounts whenever Home does, and the total has to survive that for
 * the next Home visit to know how much is new.
 */
let shownXp: number | null = null;

export function getShownXp(): number | null {
  return shownXp;
}

export function setShownXp(xp: number) {
  shownXp = xp;
}

export function launchXpBurst(b: Omit<XpBurst, 'id'>): boolean {
  if (!listeners.size) return false;
  const burst = { ...b, id: ++seq };
  listeners.forEach((l) => l(burst));
  return true;
}

export function onXpBurst(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
