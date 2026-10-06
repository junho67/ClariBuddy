import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Text } from './ui/Text';
import { hazelSvg, HAZEL_VIEWBOX, type HazelFace, type HazelFur, type HazelItem, type HazelPose } from './hazel/hazelSvg';
import { outfitFor, unitsCompleted } from './hazel/outfit';
import { loadLocalState } from '../storage/localStore';
import { colors, radius, space } from '../theme/theme';

/** The guide. Change the name here and it changes everywhere. */
export const MASCOT_NAME = 'Hazel';

const ASPECT = HAZEL_VIEWBOX.w / HAZEL_VIEWBOX.h;

/** What Hazel is feeling or doing; each picks a pose, a face and a motion. */
export type MascotMood = 'idle' | 'wave' | 'cheer' | 'think' | 'oops' | 'play' | 'point' | 'sleepy' | 'wow';

const LOOK: Record<MascotMood, { pose: HazelPose; face: HazelFace }> = {
  idle: { pose: 'stand', face: 'happy' },
  wave: { pose: 'wave', face: 'happy' },
  cheer: { pose: 'cheer', face: 'grin' },
  think: { pose: 'think', face: 'think' },
  oops: { pose: 'sad', face: 'sad' },
  play: { pose: 'play', face: 'happy' },
  point: { pose: 'point', face: 'wink' },
  sleepy: { pose: 'stand', face: 'sleepy' },
  wow: { pose: 'stand', face: 'wow' },
};

/** Faces with open eyes blink now and then. */
const BLINKS: HazelFace[] = ['happy', 'think', 'wow'];

// Outfit and fur are the same everywhere, so they are loaded once and shared.
interface Look {
  items: HazelItem[];
  fur: HazelFur;
}
let cached: Look | null = null;
const listeners = new Set<(look: Look) => void>();
/**
 * Call after anything that may finish a unit or change the fur (the shop), so
 * every Hazel on screen re-dresses.
 */
export async function refreshHazelOutfit() {
  const state = await loadLocalState();
  cached = { items: outfitFor(unitsCompleted(state)), fur: state.fur };
  listeners.forEach((l) => l(cached!));
}

function useOutfit(): Look {
  const [look, setLook] = useState<Look>(cached ?? { items: [], fur: 'classic' });
  useEffect(() => {
    listeners.add(setLook);
    if (!cached) void refreshHazelOutfit();
    return () => {
      listeners.delete(setLook);
    };
  }, []);
  return look;
}

export function Mascot({
  size = 120,
  mood = 'idle',
  flip = false,
  items,
  fur,
  style,
}: {
  /** Height in points. */
  size?: number;
  mood?: MascotMood;
  /** Face left instead of right. */
  flip?: boolean;
  /** Override the progress-based outfit (e.g. to preview one). */
  items?: HazelItem[];
  /** Fur colour; by default the one the learner has on (see the shop). */
  fur?: HazelFur;
  style?: StyleProp<ViewStyle>;
}) {
  const outfit = useOutfit();
  const worn = items ?? outfit.items;
  const coat = fur ?? outfit.fur;
  const look = LOOK[mood];

  // Blink: close the eyes for a moment every few seconds.
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (!BLINKS.includes(look.face)) return;
    let t: ReturnType<typeof setTimeout>;
    const schedule = () => {
      t = setTimeout(() => {
        setBlink(true);
        t = setTimeout(() => {
          setBlink(false);
          schedule();
        }, 140);
      }, 2400 + Math.random() * 2600);
    };
    schedule();
    return () => clearTimeout(t);
  }, [look.face]);

  const xml = useMemo(
    () => hazelSvg({ pose: look.pose, face: blink ? 'blink' : look.face, items: worn, fur: coat }),
    [look.pose, look.face, blink, worn, coat]
  );

  // Motion carries the rest of the mood.
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    t.setValue(0);
    const ease = Easing.inOut(Easing.quad);
    const loop = (ms: number, pause = 0) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(t, { toValue: 1, duration: ms, easing: ease, useNativeDriver: true }),
          Animated.timing(t, { toValue: 0, duration: ms, easing: ease, useNativeDriver: true }),
          ...(pause ? [Animated.delay(pause)] : []),
        ])
      );
    const anim =
      mood === 'oops'
        ? Animated.sequence([
            Animated.timing(t, { toValue: 1, duration: 70, useNativeDriver: true }),
            Animated.timing(t, { toValue: -1, duration: 110, useNativeDriver: true }),
            Animated.timing(t, { toValue: 1, duration: 110, useNativeDriver: true }),
            Animated.timing(t, { toValue: 0, duration: 70, useNativeDriver: true }),
          ])
        : mood === 'cheer'
          ? loop(260, 380)
          : mood === 'wave'
            ? loop(380)
            : mood === 'play'
              ? loop(700)
              : mood === 'sleepy'
                ? loop(2000)
                : loop(1400);
    anim.start();
    return () => anim.stop();
  }, [mood, t]);

  const transform =
    mood === 'cheer'
      ? [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.12] }) }]
      : mood === 'oops'
        ? [{ translateX: t.interpolate({ inputRange: [-1, 1], outputRange: [-size * 0.05, size * 0.05] }) }]
        : mood === 'wave' || mood === 'play'
          ? [{ rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] }) }]
          : mood === 'think'
            ? [{ rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-3deg'] }) }]
            : [
                { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.02] }) },
                { scaleY: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] }) },
              ];

  const w = size * ASPECT;
  return (
    <Animated.View style={[{ width: w, height: size, transform }, style]} pointerEvents="none">
      <View style={flip ? styles.flip : undefined} accessibilityLabel={MASCOT_NAME}>
        <SvgXml xml={xml} width={w} height={size} />
      </View>
    </Animated.View>
  );
}

/** Hazel with a speech bubble — how the app talks to the learner. */
export function MascotSays({
  message,
  size = 96,
  mood = 'idle',
  side = 'left',
  children,
  style,
}: {
  message: string;
  size?: number;
  mood?: MascotMood;
  /** Which side Hazel stands on. */
  side?: 'left' | 'right';
  /** Extra content under the message (e.g. a progress bar). */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const hazel = <Mascot size={size} mood={mood} flip={side === 'right'} />;
  return (
    <View style={[styles.row, style]}>
      {side === 'left' && hazel}
      <View style={[styles.bubbleWrap, children ? styles.bubbleWide : null]}>
        <View style={[styles.tail, side === 'left' ? styles.tailLeft : styles.tailRight]} />
        <View style={styles.bubble}>
          <Text style={styles.message}>{message}</Text>
          {children}
        </View>
      </View>
      {side === 'right' && hazel}
    </View>
  );
}

const styles = StyleSheet.create({
  flip: { transform: [{ scaleX: -1 }] },

  row: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  // Hug the text: short lines get a small bubble, long ones wrap.
  bubbleWrap: { flexShrink: 1, justifyContent: 'center' },
  bubbleWide: { flex: 1 },
  bubble: {
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.cardTop,
    backgroundColor: colors.card,
    gap: space(2),
  },
  tail: {
    position: 'absolute',
    top: '50%',
    width: 14,
    height: 14,
    marginTop: -7,
    backgroundColor: colors.card,
    borderColor: colors.cardTop,
    transform: [{ rotate: '45deg' }],
    zIndex: 1,
  },
  tailLeft: { left: -6, borderLeftWidth: 2, borderBottomWidth: 2 },
  tailRight: { right: -6, borderRightWidth: 2, borderTopWidth: 2 },
  message: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: colors.textHi },
});
