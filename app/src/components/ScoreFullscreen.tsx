import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ui/Text';
import { StaffNotation, type NoteMark } from './StaffNotation';
import { useFrameSize } from '../hooks/useFrameSize';
import { colors, radius, space, DISPLAY } from '../theme/theme';

/** StaffNotation's own drawing height, which the full-screen view enlarges. */
const STAFF_H = 168;
const MAX_ZOOM = 2.4;

/**
 * Score only: the practice run with everything but the music taken away.
 *
 * Meant for a phone turned sideways, where the staff can run across the whole
 * screen in large print. Held upright, it asks the player to turn the phone
 * instead of squeezing the score in. The run carries on underneath (the mic
 * still listens and the playhead still moves); ✕ returns to the full screen.
 */
export function ScoreFullscreen({
  title,
  step,
  noteLabel,
  notes,
  beats,
  bars,
  marks,
  plain,
  currentIndex,
  hint,
  wrong,
  onClose,
}: {
  title: string;
  /** "3 / 20". */
  step: string;
  /** The note to play now, e.g. "F♯". */
  noteLabel: string;
  notes: (string | null)[];
  beats?: number[];
  marks?: (NoteMark | undefined)[];
  /** Bar of each note, for bar lines. */
  bars?: number[];
  /** Plain black-on-white sheet music (see Settings). */
  plain?: boolean;
  currentIndex: number;
  /** One line under the score: "Play E!", "Almost! 👆", a camera hint. */
  hint: string;
  wrong: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useFrameSize();
  const sideways = width > height;

  const close = (
    <Pressable
      onPress={onClose}
      hitSlop={12}
      style={[styles.close, { top: insets.top + space(3), left: insets.left + space(4) }]}
      accessibilityLabel="Close score view"
    >
      <Text style={styles.closeText}>✕</Text>
    </Pressable>
  );

  if (!sideways) {
    return (
      <View style={styles.screen}>
        <RotatePrompt />
        {close}
      </View>
    );
  }

  // Draw the staff at its normal size and scale it up to fill the height
  // that's left, keeping the line spacing crisp at any zoom.
  const sideInset = Math.max(insets.left, insets.right);
  const topRow = insets.top + 64;
  const bottomRow = insets.bottom + 44;
  const zoom = Math.max(1, Math.min(MAX_ZOOM, (height - topRow - bottomRow) / STAFF_H));
  const fullW = width - 2 * sideInset - space(8);

  return (
    <View style={styles.screen}>
      {close}
      <View style={[styles.head, { paddingTop: insets.top + space(3), paddingHorizontal: sideInset + space(4) }]}>
        <View style={{ width: 44 }} />
        <View style={styles.headMid}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.step}>{step}</Text>
        </View>
        <View style={[styles.noteChip, wrong && styles.noteChipWrong]}>
          <Text style={[styles.noteText, wrong && { color: colors.danger }]}>{noteLabel}</Text>
        </View>
      </View>

      <View style={styles.staffArea}>
        <View style={{ width: fullW / zoom, height: STAFF_H, transform: [{ scale: zoom }] }}>
          <StaffNotation notes={notes} beats={beats} bars={bars} marks={marks} plain={plain} currentIndex={currentIndex} width={fullW / zoom} height={STAFF_H} gestureScale={zoom} />
        </View>
      </View>

      <Text style={[styles.hint, wrong && { color: colors.danger }, { paddingBottom: insets.bottom + space(3) }]}>
        {hint}
      </Text>
    </View>
  );
}

/** A phone that keeps turning onto its side, and what to do about it. */
function RotatePrompt() {
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.delay(900),
        Animated.timing(turn, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [turn]);

  return (
    <View style={styles.prompt}>
      <Animated.View
        style={[
          styles.phone,
          {
            transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-90deg'] }) }],
            opacity: turn.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0.6, 1, 1] }),
          },
        ]}
      >
        <View style={styles.phoneStaff}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={styles.phoneLine} />
          ))}
        </View>
      </Animated.View>
      <Text style={styles.promptTitle}>Turn your phone sideways</Text>
      <Text style={styles.promptBody}>The score fills the screen in landscape.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  close: {
    position: 'absolute',
    zIndex: 2,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.cardHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 18, fontWeight: '800', color: colors.textHi },

  head: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  headMid: { flex: 1, alignItems: 'center' },
  title: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', color: colors.textHi },
  step: { fontSize: 12, fontWeight: '700', color: colors.textLow },
  noteChip: {
    minWidth: 56,
    height: 44,
    paddingHorizontal: space(3),
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteChipWrong: { backgroundColor: colors.dangerSoft },
  noteText: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.accent },

  staffArea: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  hint: { textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.textMid },

  prompt: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space(3), paddingHorizontal: space(8) },
  phone: {
    width: 64,
    height: 108,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space(6),
  },
  // Drawn across the upright phone, so they read as a staff once it turns.
  phoneStaff: { height: 60, flexDirection: 'row', gap: 5 },
  phoneLine: { width: 2, borderRadius: 1, backgroundColor: 'rgba(255,210,63,0.6)' },
  promptTitle: { fontFamily: DISPLAY, fontSize: 24, fontWeight: '800', color: colors.textHi, textAlign: 'center' },
  promptBody: { fontSize: 15, color: colors.textMid, textAlign: 'center' },
});
