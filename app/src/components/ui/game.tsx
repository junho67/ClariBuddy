import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { colors, radius, concentric, space, DISPLAY } from '../../theme/theme';
import { MASTERY_COLOR, type Mastery } from '../../data/mastery';
import { getShownXp, launchXpBurst, setShownXp } from '../fx/xpFx';

/**
 * The game layer: raised buttons on a path, the streak flame, XP, the daily
 * goal ring. These say "you're doing well, come back tomorrow" with shapes and
 * colour instead of sentences.
 */

export type NodeState = 'done' | 'current' | 'upcoming';

const FACE: Record<NodeState, string> = {
  done: colors.accent,
  current: colors.accent,
  upcoming: colors.lockedFace,
};
const EDGE: Record<NodeState, string> = {
  done: colors.accentEdge,
  current: colors.accentEdge,
  upcoming: colors.lockedEdge,
};

/** A big round button that sits on a darker rim and sinks into it when pressed. */
export function PathNode({
  icon,
  state,
  size = 72,
  onPress,
  label,
  shake = 0,
  tint,
}: {
  icon: IconName;
  state: NodeState;
  size?: number;
  onPress?: () => void;
  /** Speech bubble above the node, e.g. "START". */
  label?: string;
  /** Change this number to make the node shake its head (a locked node being tapped). */
  shake?: number;
  /** Face colour for a finished or current node; the unit's own colour. */
  tint?: { face: string; edge: string };
}) {
  const lift = Math.round(size * 0.09);
  const bob = useRef(new Animated.Value(0)).current;
  const wobble = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!shake) return;
    wobble.setValue(0);
    Animated.sequence(
      [1, -1, 0.6, -0.6, 0].map((v) =>
        Animated.timing(wobble, { toValue: v, duration: 60, easing: Easing.out(Easing.quad), useNativeDriver: true })
      )
    ).start();
  }, [shake, wobble]);
  const locked = state === 'upcoming';
  const face = locked ? FACE.upcoming : tint?.face ?? FACE[state];
  const edge = locked ? EDGE.upcoming : tint?.edge ?? EDGE[state];

  useEffect(() => {
    if (!label) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: -5, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [label, bob]);

  return (
    <Animated.View
      style={{ alignItems: 'center', transform: [{ translateX: wobble.interpolate({ inputRange: [-1, 1], outputRange: [-7, 7] }) }] }}
    >
      {label && (
        <Animated.View style={[styles.bubble, { transform: [{ translateY: bob }] }]}>
          <Text style={styles.bubbleText}>{label}</Text>
          <View style={styles.bubbleTail} />
        </Animated.View>
      )}
      {state === 'current' && <View style={[styles.halo, { width: size + 18, height: size + 18, borderRadius: (size + 18) / 2, top: (label ? 44 : 0) - 9 }]} />}
      <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityState={{ disabled: locked }}>
        {({ pressed }) => (
          <View style={{ width: size, height: size + lift }}>
            <View style={[styles.edge, { width: size, height: size, borderRadius: size / 2, top: lift, backgroundColor: edge }]} />
            <View
              style={[
                styles.face,
                {
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: face,
                  transform: [{ translateY: pressed ? lift : 0 }],
                },
              ]}
            >
              <Icon
                name={state === 'done' ? 'check' : locked ? 'lock' : icon}
                size={size * (locked ? 0.36 : 0.42)}
                color={state === 'upcoming' ? colors.textLow : colors.onAccent}
                weight={state === 'done' ? 3 : 2.2}
              />
            </View>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** 🔥 and the day count. Grey until today's practice is in. */
export function StreakFlame({ count, lit }: { count: number; lit: boolean }) {
  return (
    <View style={styles.stat}>
      <Icon name="flame" size={22} color={lit ? colors.streak : colors.textLow} fill={lit ? colors.streak : undefined} weight={2} />
      <Text style={[styles.statText, { color: lit ? colors.streak : colors.textLow }]}>{count}</Text>
    </View>
  );
}

/** Lets the screen it sits on settle (tab or stack transition) before stars fly at it. */
const BURST_DELAY = 350;

/**
 * ⚡ and the XP total.
 *
 * When the total has gone up since it was last on screen, it doesn't just
 * change: stars fly up into it from the bottom of the screen (fx/XpBurstLayer)
 * and it counts up as they land, with a bump on each and a big pop at the end.
 * `ready` holds that back until the real total has loaded, so the first
 * render's zero doesn't count as a jump.
 */
export function XpBadge({ xp, ready = true }: { xp: number; ready?: boolean }) {
  const ref = useRef<View>(null);
  const [shown, setShown] = useState(() => getShownXp() ?? xp);
  const bump = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!ready) return;
    const from = getShownXp();
    if (from === null || xp <= from) {
      setShownXp(xp);
      setShown(xp);
      return;
    }
    // Claimed now, so a re-render mid-show can't start a second one.
    setShownXp(xp);
    setShown(from);
    const timer = setTimeout(() => {
      const started = launchXpBurst({
        amount: xp - from,
        measureTarget: (cb) => ref.current?.measureInWindow((x, y, width, height) => cb({ x, y, width, height })),
        onHit: (hit, of) => {
          setShown(from + Math.round(((xp - from) * hit) / of));
          bump.setValue(0);
          Animated.timing(bump, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
        },
        onDone: () => {
          setShown(xp);
          flash.setValue(0);
          Animated.timing(flash, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
        },
      });
      if (!started) setShown(xp);
    }, BURST_DELAY);
    return () => clearTimeout(timer);
  }, [xp, ready, bump, flash]);

  const scale = Animated.add(
    bump.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.18, 0] }),
    flash.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1, 1.6, 1] })
  );

  return (
    <View ref={ref} style={styles.stat}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <Icon name="bolt" size={22} color={colors.accent} fill={colors.accent} weight={1.6} />
      </Animated.View>
      <Animated.View style={{ transform: [{ scale }] }}>
        <Text style={[styles.statText, { color: colors.accent }]}>{shown}</Text>
        {/* White-hot for a moment on the final landing. */}
        <Animated.Text
          style={[
            styles.statText,
            styles.statFlash,
            { opacity: flash.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }) },
          ]}
        >
          {shown}
        </Animated.Text>
      </Animated.View>
    </View>
  );
}

/** A ring that fills toward the daily goal. */
export function GoalRing({
  value,
  size = 56,
  stroke = 7,
  color = colors.accent,
  children,
}: {
  /** 0-1. */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.cardTop} strokeWidth={stroke} fill="none" />
        {v > 0 && (
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        )}
      </Svg>
      {children}
    </View>
  );
}

/** The coloured header that opens each unit on the path. */
export function UnitBanner({
  index,
  title,
  color,
  onPress,
  style,
}: {
  index: number;
  title: string;
  color: string;
  onPress?: () => void;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.unit, { backgroundColor: color }, style]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.unitKicker}>UNIT {index}</Text>
        <Text style={styles.unitTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {onPress && (
        <Pressable onPress={onPress} hitSlop={8} style={styles.unitBtn}>
          <Icon name="note" size={20} color={colors.onAccent} weight={2} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', left: 0 },
  face: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', borderWidth: 4, borderColor: 'rgba(255,210,63,0.28)' },

  bubble: {
    marginBottom: space(3),
    paddingHorizontal: space(3),
    height: 32,
    borderRadius: radius.lg,
    backgroundColor: colors.textHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleText: { fontFamily: DISPLAY, fontSize: 14, fontWeight: '800', letterSpacing: 0.6, color: colors.onAccent },
  bubbleTail: {
    position: 'absolute',
    bottom: -6,
    width: 12,
    height: 12,
    backgroundColor: colors.textHi,
    transform: [{ rotate: '45deg' }],
  },

  stat: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  statText: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800' },
  statFlash: { position: 'absolute', left: 0, top: 0, color: '#FFFFFF' },

  unit: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space(4),
    paddingHorizontal: space(5),
    borderRadius: radius.xl,
  },
  unitKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: 'rgba(17,17,17,0.6)' },
  unitTitle: { fontFamily: DISPLAY, fontSize: 21, fontWeight: '800', color: colors.onAccent, marginTop: 2 },
  unitBtn: {
    width: 44,
    height: 44,
    borderRadius: concentric(radius.xl, space(4)),
    borderWidth: 2,
    borderColor: 'rgba(17,17,17,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

// ---------------------------------------------------------------------------
// Cards and badges shared by the list screens
// ---------------------------------------------------------------------------

/** A raised, chunky card that sinks when pressed, like the path buttons. */
export function ChunkyCard({
  children,
  onPress,
  color = colors.cardHi,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  /** Border colour; the bottom edge uses the same, thicker. */
  color?: string;
  style?: ViewStyle;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress}>
      {({ pressed }) => (
        <View
          style={[
            cardStyles.card,
            { borderColor: color },
            pressed && cardStyles.pressed,
            style,
          ]}
        >
          {children}
        </View>
      )}
    </Pressable>
  );
}

/** An icon on a coloured disc. */
export function IconBubble({ icon, color, size = 44 }: { icon: IconName; color: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={size * 0.5} color={colors.onAccent} weight={2.1} />
    </View>
  );
}

/** Khan-style mastery square: empty outline, then fills and finally crowns. */
export function MasteryBadge({ level, size = 22 }: { level: Mastery; size?: number }) {
  const c = MASTERY_COLOR[level];
  const empty = level === 'new';
  const fill = level === 'attempted' ? 0.35 : level === 'familiar' ? 0.6 : 1;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        borderWidth: 2,
        borderColor: empty ? colors.cardTop : c,
        overflow: 'hidden',
        justifyContent: 'flex-end',
        alignItems: 'center',
      }}
    >
      {!empty && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${fill * 100}%`, backgroundColor: c }} />}
      {level === 'mastered' && (
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={size * 0.6} color={colors.onAccent} weight={3} />
        </View>
      )}
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    backgroundColor: colors.bg,
    padding: space(4),
  },
  pressed: { borderBottomWidth: 2, marginTop: 3, backgroundColor: colors.card },
});
