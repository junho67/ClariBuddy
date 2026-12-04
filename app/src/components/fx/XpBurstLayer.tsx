import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { Text } from '../ui/Text';
import { onXpBurst, type ScreenRect, type XpBurst } from './xpFx';
import { colors, DISPLAY } from '../../theme/theme';

/**
 * Draws XP bursts over the whole app (see xpFx.ts).
 *
 * The show: a big "+N XP" swells up at the bottom of the screen under a pool
 * of light, then a spray of stars breaks out of it, arcs up the screen and
 * lands on the counter one after another. The last one sets off a shockwave
 * and a ring of sparks around the counter.
 */
export function XpBurstLayer() {
  const root = useRef<View>(null);
  const [bursts, setBursts] = useState<{ burst: XpBurst; origin: ScreenRect; target: ScreenRect }[]>([]);

  useEffect(
    () =>
      onXpBurst((burst) => {
        // Both rects in window coordinates; drawn relative to this layer, which
        // on web sits inside the phone-width frame rather than at the corner.
        root.current?.measureInWindow((x, y, width, height) => {
          burst.measureTarget((t) => {
            setBursts((list) => [
              ...list,
              { burst, origin: { x, y, width, height }, target: { ...t, x: t.x - x, y: t.y - y } },
            ]);
          });
        });
      }),
    []
  );

  return (
    <View ref={root} style={StyleSheet.absoluteFill} pointerEvents="none">
      {bursts.map(({ burst, origin, target }) => (
        <Burst
          key={burst.id}
          burst={burst}
          width={origin.width}
          height={origin.height}
          target={target}
          onFinished={() => setBursts((list) => list.filter((b) => b.burst.id !== burst.id))}
        />
      ))}
    </View>
  );
}

const STAR = 26;
/** The star's drawing, glow included: twice the star across. */
const HALO = STAR * 2;
/** When the stars leave, after the "+N XP" has landed. */
const LAUNCH_AT = 650;
const STAGGER = 55;
const FLIGHT = 950;

function Burst({
  burst,
  width,
  height,
  target,
  onFinished,
}: {
  burst: XpBurst;
  width: number;
  height: number;
  target: ScreenRect;
  onFinished: () => void;
}) {
  // Enough stars to feel like a shower, not so many that a big run floods it.
  const count = Math.min(26, 10 + burst.amount);
  const tx = target.x + target.width / 2;
  const ty = target.y + target.height / 2;
  const ox = width / 2;
  const oy = height - 150;

  const stars = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        // Fan out across the bottom, then sweep up and over to the counter.
        const sx = ox + (Math.random() - 0.5) * 120;
        const sy = oy + (Math.random() - 0.5) * 30;
        const cx = sx + (Math.random() - 0.5) * width * 0.9;
        const cy = oy - 220 - Math.random() * 200;
        return { sx, sy, cx, cy, delay: LAUNCH_AT + i * STAGGER, spin: Math.random() < 0.5 ? -1 : 1, size: 0.75 + Math.random() * 0.5 };
      }),
    // A burst's stars are laid out once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const label = useRef(new Animated.Value(0)).current;
  const pool = useRef(new Animated.Value(0)).current;
  const shock = useRef(new Animated.Value(0)).current;
  const hits = useRef(0);

  useEffect(() => {
    Animated.parallel([
      Animated.sequence([
        Animated.spring(label, { toValue: 1, friction: 4, tension: 70, useNativeDriver: true }),
        Animated.delay(STAGGER * count * 0.6),
        Animated.timing(label, { toValue: 2, duration: 450, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(pool, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.delay(LAUNCH_AT + STAGGER * count),
        Animated.timing(pool, { toValue: 0, duration: 500, useNativeDriver: true }),
      ]),
    ]).start();
  }, [label, pool, count]);

  const landed = () => {
    hits.current += 1;
    burst.onHit(hits.current, count);
    if (hits.current < count) return;
    burst.onDone();
    Animated.timing(shock, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(onFinished);
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Light rising from the bottom while the stars gather. */}
      <Animated.View style={[styles.pool, { left: ox - 260, top: oy - 260, opacity: pool }]}>
        <Svg width={520} height={520}>
          <Defs>
            <RadialGradient id="pool" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.accent} stopOpacity={0.35} />
              <Stop offset="0.5" stopColor={colors.accent} stopOpacity={0.1} />
              <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={260} cy={260} r={260} fill="url(#pool)" />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[
          styles.label,
          {
            top: oy - 40,
            opacity: label.interpolate({ inputRange: [0, 0.3, 1, 2], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateY: label.interpolate({ inputRange: [0, 1, 2], outputRange: [40, 0, -60] }) },
              { scale: label.interpolate({ inputRange: [0, 1, 2], outputRange: [0.3, 1, 1.25] }) },
            ],
          },
        ]}
      >
        <Text style={styles.labelText}>+{burst.amount} XP</Text>
      </Animated.View>

      {stars.map((s, i) => (
        <FlyingStar key={i} {...s} tx={tx} ty={ty} onLanded={landed} />
      ))}

      {/* The impact: a ring thrown out from the counter, and sparks. */}
      <Animated.View
        style={[
          styles.ring,
          {
            left: tx - 30,
            top: ty - 30,
            opacity: shock.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 0] }),
            transform: [{ scale: shock.interpolate({ inputRange: [0, 1], outputRange: [0.3, 2.6] }) }],
          },
        ]}
      />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return (
          <Animated.View
            key={`spark-${i}`}
            style={[
              styles.spark,
              {
                left: tx - 3,
                top: ty - 3,
                opacity: shock.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 0] }),
                transform: [
                  { translateX: shock.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(a) * 54] }) },
                  { translateY: shock.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(a) * 54] }) },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

/** Points along the quadratic curve start → control → end, for interpolation. */
function curve(a: number, c: number, b: number, n = 12): number[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
  });
}
const STEPS = Array.from({ length: 13 }, (_, i) => i / 12);

function FlyingStar({
  sx,
  sy,
  cx,
  cy,
  tx,
  ty,
  delay,
  spin,
  size,
  onLanded,
}: {
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  delay: number;
  spin: number;
  size: number;
  onLanded: () => void;
}) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, {
      toValue: 1,
      duration: FLIGHT,
      delay,
      // Leaps out, hangs for a moment at the top of its arc, then dives in.
      easing: Easing.bezier(0.25, 0.6, 0.35, 1),
      useNativeDriver: true,
    }).start(({ finished }) => finished && onLanded());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={[
        styles.star,
        {
          opacity: t.interpolate({ inputRange: [0, 0.06, 0.92, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: t.interpolate({ inputRange: STEPS, outputRange: curve(sx, cx, tx).map((v) => v - HALO / 2) }) },
            { translateY: t.interpolate({ inputRange: STEPS, outputRange: curve(sy, cy, ty).map((v) => v - HALO / 2) }) },
            { scale: t.interpolate({ inputRange: [0, 0.2, 0.7, 1], outputRange: [0.2, 1.5 * size, 1 * size, 0.45] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${spin * 540}deg`] }) },
          ],
        },
      ]}
    >
      {/* Glow and star in one drawing, so the glow can fade out softly. */}
      <Svg width={HALO} height={HALO} viewBox="-12 -12 48 48">
        <Defs>
          <RadialGradient id="starHalo" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFE680" stopOpacity={0.7} />
            <Stop offset="0.45" stopColor={colors.accent} stopOpacity={0.22} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={12} cy={12} r={24} fill="url(#starHalo)" />
        <Path
          d="M12 1.8l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9l7.1-.6z"
          fill={colors.accent}
          stroke="#FFF3B0"
          strokeWidth={1}
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pool: { position: 'absolute', width: 520, height: 520 },
  label: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  labelText: {
    fontFamily: DISPLAY,
    fontSize: 52,
    fontWeight: '800',
    color: colors.accent,
    textShadowColor: 'rgba(255,210,63,0.75)',
    textShadowRadius: 24,
    textShadowOffset: { width: 0, height: 0 },
  },
  star: { position: 'absolute', left: 0, top: 0, width: HALO, height: HALO, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 60, height: 60, borderRadius: 30, borderWidth: 3, borderColor: '#FFE680' },
  spark: { position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFF3B0' },
});
