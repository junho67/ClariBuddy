import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from '../ui/Text';
import { Mascot } from '../Mascot';
import { endTour, measureAnchor, nextStep, useTourState, type Box } from './tourStore';
import { colors, radius, space, type } from '../../theme/theme';

/** Room left around a highlighted button. */
const PAD = 8;
const MARGIN = space(4);
const ARROW = 14;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Hazel's guided tour, drawn over the whole app. The screen goes dark except
 * for the button she is talking about, which stays lit and pressable, with a
 * pulsing ring around it and her speech bubble beside it. Lives once at the
 * root (App.tsx), so it can point at the tab bar as well as the screen.
 */
export function TourLayer() {
  const tour = useTourState();
  const root = useRef<View>(null);
  const { width: winW, height: winH } = useWindowDimensions();
  const [size, setSize] = useState({ w: 0, h: 0 });
  /** Undefined while measuring; null when the step points at nothing. */
  const [hole, setHole] = useState<Box | null | undefined>(undefined);
  const fade = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  const step = tour?.step;
  const key = tour ? `${tour.id}:${tour.index}` : '';

  // Find the step's button, after letting the screen scroll or settle.
  useEffect(() => {
    if (!step) return;
    let live = true;
    setHole(undefined);
    fade.setValue(0);
    void (async () => {
      await step.before?.();
      let box: Box | null = null;
      if (step.target) {
        // A screen that is still sliding in has no size yet; try for a moment.
        for (let i = 0; i < 12 && live && !box; i++) {
          box = await measureAnchor(step.target);
          if (!box) await wait(120);
        }
      }
      const origin = await new Promise<{ x: number; y: number }>((resolve) =>
        root.current ? root.current.measureInWindow((x, y) => resolve({ x, y })) : resolve({ x: 0, y: 0 })
      );
      if (!live) return;
      setHole(box ? { x: box.x - origin.x - PAD, y: box.y - origin.y - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 } : null);
      Animated.timing(fade, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    })();
    return () => {
      live = false;
    };
    // Measured again when the window turns or resizes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, winW, winH]);

  const active = !!tour;
  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    // Android's back gesture closes the tour rather than the screen under it.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      endTour();
      return true;
    });
    return () => {
      loop.stop();
      sub.remove();
    };
  }, [active, pulse]);

  if (!tour || !step) return null;

  const { w, h } = size;
  const ready = hole !== undefined && w > 0;
  const round = hole ? Math.min(hole.height / 2, hole.width / 2, 22) : 0;
  const last = tour.index === tour.count - 1;

  // The dark sheet with the lit button cut out of it.
  const dim = hole
    ? `M0 0H${w}V${h}H0Z ${roundRect(hole, round)}`
    : `M0 0H${w}V${h}H0Z`;

  // Hazel talks from the side of the button with more room.
  const below = hole ? hole.y + hole.height / 2 < h * 0.5 : false;
  const bubblePos = !hole
    ? { top: Math.max(MARGIN, h * 0.28) }
    : below
      ? { top: hole.y + hole.height + ARROW + 4 }
      : { bottom: h - hole.y + ARROW + 4 };
  const arrowX = hole ? clamp(hole.x + hole.width / 2 - MARGIN - ARROW, 22, w - MARGIN * 2 - 22 - ARROW * 2) : 0;

  return (
    <View
      ref={root}
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {ready && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]} pointerEvents="box-none">
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width={w} height={h}>
              <Path d={dim} fill="rgba(0,0,0,0.76)" fillRule="evenodd" />
            </Svg>
          </View>

          {/* Everything but the lit button ignores touches while Hazel talks. */}
          {hole ? (
            <>
              <View style={[styles.block, { top: 0, left: 0, right: 0, height: Math.max(0, hole.y) }]} />
              <View style={[styles.block, { top: hole.y + hole.height, left: 0, right: 0, bottom: 0 }]} />
              <View style={[styles.block, { top: hole.y, left: 0, width: Math.max(0, hole.x), height: hole.height }]} />
              <View style={[styles.block, { top: hole.y, left: hole.x + hole.width, right: 0, height: hole.height }]} />
            </>
          ) : (
            <View style={[styles.block, StyleSheet.absoluteFill]} />
          )}

          {hole && (
            <>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.ring,
                  { left: hole.x, top: hole.y, width: hole.width, height: hole.height, borderRadius: round },
                  {
                    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, step.tap ? 1.35 : 1.18] }) }],
                  },
                ]}
              />
              <View pointerEvents="none" style={[styles.ring, { left: hole.x, top: hole.y, width: hole.width, height: hole.height, borderRadius: round }]} />
            </>
          )}

          <View style={[styles.bubbleWrap, bubblePos]} pointerEvents="box-none">
            {hole && below && <View style={[styles.arrow, styles.arrowUp, { left: arrowX }]} />}
            <View style={styles.bubble} accessibilityViewIsModal accessibilityLiveRegion="polite">
              <View style={styles.talk}>
                <Mascot size={70} mood={step.mood ?? (step.tap ? 'point' : 'idle')} />
                <View style={styles.words}>
                  <Text style={styles.title}>{step.title}</Text>
                  <Text style={styles.body}>{step.body}</Text>
                </View>
              </View>
              <View style={styles.foot}>
                <View style={styles.dots}>
                  {Array.from({ length: tour.count }, (_, k) => (
                    <View key={k} style={[styles.dot, k === tour.index && styles.dotOn, k < tour.index && styles.dotDone]} />
                  ))}
                </View>
                {(!last || step.tap) && (
                  <Pressable onPress={endTour} hitSlop={10} style={styles.skip} accessibilityRole="button">
                    <Text style={styles.skipText}>Skip</Text>
                  </Pressable>
                )}
                {step.tap && hole ? (
                  <View style={styles.tapChip}>
                    <Text style={styles.tapText}>Tap it! 👆</Text>
                  </View>
                ) : (
                  <Pressable onPress={nextStep} style={({ pressed }) => [styles.next, pressed && styles.nextPressed]} accessibilityRole="button">
                    <Text style={styles.nextText}>{last ? "Let's go!" : 'Next'}</Text>
                  </Pressable>
                )}
              </View>
            </View>
            {hole && !below && <View style={[styles.arrow, styles.arrowDown, { left: arrowX }]} />}
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A rounded rectangle as an SVG path, drawn the other way round so even-odd cuts it out. */
function roundRect({ x, y, width: w, height: h }: Box, r: number) {
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

const styles = StyleSheet.create({
  block: { position: 'absolute', backgroundColor: 'transparent' },
  ring: { position: 'absolute', borderWidth: 3, borderColor: colors.accent },
  bubbleWrap: { position: 'absolute', left: MARGIN, right: MARGIN },
  bubble: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.cardTop,
    paddingHorizontal: space(4),
    paddingTop: space(3),
    paddingBottom: space(3),
    gap: space(3),
  },
  talk: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  words: { flex: 1, gap: space(1) },
  title: { ...type.displayS },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.textMid },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  dots: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.cardTop },
  dotDone: { backgroundColor: colors.textLow },
  dotOn: { width: 18, backgroundColor: colors.accent },
  skip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space(1) },
  skipText: { fontSize: 14, fontWeight: '700', color: colors.textLow },
  next: { minHeight: 40, paddingHorizontal: space(5), borderRadius: 20, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  nextPressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  nextText: { fontSize: 15, fontWeight: '800', color: colors.onAccent },
  tapChip: { minHeight: 40, paddingHorizontal: space(4), borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  tapText: { fontSize: 15, fontWeight: '800', color: colors.accent },
  arrow: {
    position: 'absolute',
    width: ARROW * 2,
    height: ARROW * 2,
    marginLeft: 0,
    backgroundColor: colors.card,
    borderColor: colors.cardTop,
    transform: [{ rotate: '45deg' }],
  },
  arrowUp: { top: -ARROW + 1, borderLeftWidth: 1, borderTopWidth: 1 },
  arrowDown: { bottom: -ARROW + 1, borderRightWidth: 1, borderBottomWidth: 1 },
});
