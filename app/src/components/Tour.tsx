import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ui/Text';
import { PrimaryButton } from './ui/PrimaryButton';
import { Mascot, type MascotMood } from './Mascot';
import { colors, radius, space, DISPLAY } from '../theme/theme';

export interface TourStep {
  title: string;
  body: string;
  mood?: MascotMood;
}

/**
 * Hazel walks a first-time user through a screen, one short card at a time.
 * Skippable at any step; the caller records that it has been seen.
 */
export function Tour({ steps, visible, onDone }: { steps: TourStep[]; visible: boolean; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;

  const finish = () => {
    setI(0);
    onDone();
  };

  if (!step) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={finish}>
      <View style={styles.dim}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space(5) }]}>
          <View style={styles.hazelRow}>
            <Mascot size={150} mood={step.mood ?? 'idle'} />
          </View>
          <View style={styles.dots}>
            {steps.map((_, k) => (
              <View key={k} style={[styles.dot, k === i && styles.dotOn]} />
            ))}
          </View>
          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.body}>{step.body}</Text>
          <PrimaryButton
            label={last ? "Let's go!" : 'Next'}
            onPress={() => (last ? finish() : setI(i + 1))}
            style={styles.cta}
          />
          {!last && (
            <Pressable onPress={finish} hitSlop={8} style={styles.skip}>
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl * 1.5,
    borderTopRightRadius: radius.xl * 1.5,
    paddingHorizontal: space(6),
    paddingTop: space(2),
    alignItems: 'center',
  },
  hazelRow: { marginTop: -90 },
  dots: { flexDirection: 'row', gap: space(1.5), marginTop: space(3) },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.cardTop },
  dotOn: { width: 22, backgroundColor: colors.accent },
  title: {
    fontFamily: DISPLAY,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    color: colors.textHi,
    textAlign: 'center',
    marginTop: space(4),
  },
  body: { fontSize: 16, lineHeight: 23, color: colors.textMid, textAlign: 'center', marginTop: space(2) },
  cta: { alignSelf: 'stretch', marginTop: space(6) },
  skip: { paddingVertical: space(3) },
  skipText: { fontSize: 14, fontWeight: '700', color: colors.textLow },
});
