import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from '../components/ui/Text';
import { SongCover } from '../components/ui/SongCover';
import { MascotSays } from '../components/Mascot';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { useLocalState } from '../storage/useLocalState';
import type { LocalState } from '../storage/localStore';
import { SONGS } from '../data/library';
import { PIECES, stepKey, medalFor, MEDAL_EMOJI } from '../data/repertoire';
import { useFrameSize } from '../hooks/useFrameSize';
import { Stars, starsFor } from './LibraryScreen';
import { colors, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Collection'>;

interface Finished {
  key: string;
  title: string;
  subtitle: string;
  /** "⭐⭐⭐ · played 4×" style summary. */
  stars: number;
  medal: string | null;
  plays: number;
  at: string;
  open: () => void;
}

/** Everything the learner has played through, most recent first. */
function finishedItems(state: LocalState, navigation: Props['navigation']): Finished[] {
  const out: Finished[] = [];
  for (const s of SONGS) {
    const p = state.progress[s.id];
    if (!p) continue;
    out.push({
      key: `song:${s.id}`,
      title: s.title,
      subtitle: s.origin,
      stars: starsFor(p),
      medal: null,
      plays: p.playCount,
      at: p.lastPlayedAt,
      open: () => navigation.navigate('SongDetail', { songId: s.id }),
    });
  }
  for (const sc of state.scores) {
    const p = state.progress[sc.id];
    if (!p) continue;
    out.push({
      key: `score:${sc.id}`,
      title: sc.title,
      subtitle: sc.composer ?? 'My score',
      stars: starsFor(p),
      medal: null,
      plays: p.playCount,
      at: p.lastPlayedAt,
      open: () => navigation.navigate('MyScore', { scoreId: sc.id }),
    });
  }
  for (const piece of PIECES) {
    const rec = state.attempts[stepKey(piece.id, 'perform')];
    if (!rec || rec.tries <= 0) continue;
    const medal = medalFor(rec.bestMistakes);
    out.push({
      key: `piece:${piece.id}`,
      title: piece.title,
      subtitle: piece.composer,
      stars: 0,
      medal: medal ? MEDAL_EMOJI[medal] : null,
      plays: rec.tries,
      at: rec.lastAt,
      open: () => navigation.navigate('Piece', { pieceId: piece.id }),
    });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

// The track: each card one step to the right, up and away from the viewer.
// Adapted from "Collection Surfer" by Harsh Jadhav (componentry.dev, MIT),
// rebuilt for React Native with a swipe in place of page scroll.
const STEP_X = 92;
const STEP_Y = -104;
const STEP_Z = -240;
const PERSPECTIVE = 900;
const CARD_W = 200;
const CARD_H = 268;
/** Swipe distance that moves one card. */
const SWIPE_PER_CARD = 120;
/** Below this many, the track has ends instead of looping. */
const LOOP_FROM = 4;

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * The songs you have finished, surfed as a 3D track of cards. Swipe up to
 * travel forward, down to go back; with enough cards it loops forever. The
 * card at the front grows a little (the original's magnetic hover); tap any
 * card to open it.
 */
export function CollectionScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useFrameSize();
  const { state, loaded } = useLocalState();
  const items = useMemo(() => finishedItems(state, navigation), [state, navigation]);
  const n = items.length;
  const loops = n >= LOOP_FROM;

  // Where along the track we are, in cards. Driven by swipes and springs, and
  // mirrored into state so the visible window of cards re-lays out each frame.
  const pos = useRef(new Animated.Value(0)).current;
  const posNow = useRef(0);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const id = pos.addListener(({ value }) => {
      posNow.current = value;
      setAt(value);
    });
    return () => pos.removeListener(id);
  }, [pos]);

  const clamp = (v: number) => (loops ? v : Math.max(0, Math.min(n - 1, v)));
  const settle = (target: number) => {
    Animated.spring(pos, { toValue: clamp(Math.round(target)), friction: 9, tension: 50, useNativeDriver: false }).start();
  };

  const startPos = useRef(0);
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Capture: the cards are buttons and would otherwise keep the touch,
        // so a swipe that starts on a card still moves the track.
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 6 || Math.abs(g.dx) > 6,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          pos.stopAnimation();
          startPos.current = posNow.current;
        },
        onPanResponderMove: (_, g) => {
          // Up (or left) goes forward, like scrolling down a page.
          const moved = (-g.dy - g.dx * 0.6) / SWIPE_PER_CARD;
          const next = startPos.current + moved;
          pos.setValue(loops ? next : Math.max(-0.4, Math.min(n - 0.6, next)));
        },
        onPanResponderRelease: (_, g) => {
          // A flick carries on a few cards.
          settle(posNow.current + (-g.vy - g.vx * 0.6) * 2.2);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [n, loops]
  );

  if (loaded && n === 0) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + space(2) }]}>
        <BackButton onPress={() => navigation.goBack()} top={insets.top + space(3)} />
        <View style={styles.empty}>
          <Text style={styles.headline}>MY{'\n'}COLLECTION</Text>
          <MascotSays size={84} mood="point" message="Finish a song and it lands here 🎵" />
          {/* Opened from the Songs tab, so the songs are one step back. */}
          <PrimaryButton label="Find a song" onPress={() => navigation.goBack()} />
        </View>
      </View>
    );
  }

  // Cards from just behind the viewer to six ahead, wrapped round the list.
  const first = Math.floor(at) - 1;
  const window: { k: number; r: number }[] = [];
  for (let k = first; k <= first + 7; k++) {
    if (!loops && (k < 0 || k >= n)) continue;
    window.push({ k, r: k - at });
  }
  const front = n ? items[mod(Math.round(at), n)] : null;

  // The track's anchor: low and left, so cards climb away to the upper right.
  const ox = width * 0.34;
  const oy = height * 0.66;

  return (
    <View style={styles.screen} {...pan.panHandlers}>
      {window
        .sort((a, b) => b.r - a.r)
        .map(({ k, r }) => {
          const item = items[mod(k, n)];
          const z = r * STEP_Z;
          const depth = PERSPECTIVE / (PERSPECTIVE - z);
          // Passing the viewer: fade out; far away: fade in.
          const opacity = r < -0.9 ? 0 : r < 0 ? 1 + r / 0.9 : r > 5 ? Math.max(0, 6 - r) : 1;
          const nearFront = Math.max(0, 1 - Math.abs(r));
          const lift = 1 + 0.14 * nearFront;
          return (
            <Pressable
              key={k}
              onPress={item.open}
              style={[
                styles.card,
                {
                  left: ox + r * STEP_X * depth - CARD_W / 2,
                  top: oy + r * STEP_Y * depth - CARD_H / 2,
                  opacity,
                  zIndex: Math.round(1000 - r * 10),
                  transform: [{ perspective: 1400 }, { scale: depth * lift }, { rotateY: '-38deg' }],
                },
              ]}
            >
              <Text style={styles.index}>{String(mod(k, n) + 1).padStart(2, '0')}</Text>
              <SongCover seed={item.key} title={item.title} by={item.subtitle} size={CARD_W} radius={0} />
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {item.title}
                </Text>
                {item.medal ? <Text style={styles.medal}>{item.medal}</Text> : <Stars n={item.stars} size={12} />}
              </View>
              {/* Cards away from the front sit in shadow. */}
              <View pointerEvents="none" style={[styles.shade, { opacity: 0.55 * (1 - nearFront) }]} />
            </Pressable>
          );
        })}

      {/* Overlays, as in the original: a big title and a quiet instruction. */}
      <View pointerEvents="none" style={[styles.titleBlock, { top: insets.top + space(16) }]}>
        <Text style={styles.headline}>MY</Text>
        <Text style={styles.headline}>
          COLLECTION<Text style={styles.count}> ({n})</Text>
        </Text>
      </View>

      {front && (
        <View pointerEvents="none" style={[styles.nowCard, { bottom: insets.bottom + space(6) }]}>
          <Text style={styles.nowTitle} numberOfLines={1}>
            {front.title}
          </Text>
          <Text style={styles.nowMeta} numberOfLines={1}>
            {front.subtitle} · played {front.plays}×
          </Text>
        </View>
      )}
      <Text pointerEvents="none" style={[styles.surf, { bottom: insets.bottom + space(6) }]}>
        SWIPE TO SURF
      </Text>

      <BackButton onPress={() => navigation.goBack()} top={insets.top + space(3)} />
    </View>
  );
}

function BackButton({ onPress, top }: { onPress: () => void; top: number }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} style={[styles.back, { top }]} accessibilityLabel="Back">
      <Text style={styles.backText}>‹</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  back: {
    position: 'absolute',
    left: space(4),
    zIndex: 2000,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { fontSize: 28, lineHeight: 30, color: '#fff', fontWeight: '600', marginTop: -3 },

  titleBlock: { position: 'absolute', left: space(5), zIndex: 1500 },
  headline: { fontFamily: DISPLAY, fontSize: 44, lineHeight: 42, fontWeight: '800', color: '#fff', letterSpacing: -1.5 },
  count: { fontSize: 16, fontWeight: '700', color: colors.accent, letterSpacing: 0 },

  card: { position: 'absolute', width: CARD_W, height: CARD_H, backgroundColor: '#141414', overflow: 'visible' },
  index: { position: 'absolute', top: -18, left: 0, fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.5)', fontVariant: ['tabular-nums'] },
  cardBody: { flex: 1, paddingHorizontal: space(3), paddingVertical: space(2), gap: 4, justifyContent: 'center' },
  cardTitle: { fontFamily: DISPLAY, fontSize: 15, lineHeight: 18, fontWeight: '800', color: '#fff' },
  medal: { fontSize: 16 },
  shade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000' },

  nowCard: { position: 'absolute', left: space(5), right: space(28), zIndex: 1500 },
  nowTitle: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: '#fff' },
  nowMeta: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.6)', marginTop: 2 },
  surf: {
    position: 'absolute',
    right: space(5),
    zIndex: 1500,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.6)',
  },

  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: space(5), gap: space(6) },
});
