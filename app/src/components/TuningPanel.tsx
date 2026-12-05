import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './ui/Text';
import { Icon, type IconName } from './ui/Icon';
import { TunerGauge } from './TunerGauge';
import { FingeringChart } from './FingeringChart';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { tuningAdvice, type NoteReading } from '../audio/tuning';
import { colors, radius, space, DISPLAY } from '../theme/theme';

/** The notes clarinettists tune on: open G for the barrel, then high C to check it. */
export const TUNING_NOTES = [
  { note: 'G4', name: 'Open G', ask: 'Play open G with no keys down, and hold it.' },
  { note: 'C5', name: 'High C', ask: 'Play high C and hold it.' },
] as const;
export type TuningNote = (typeof TUNING_NOTES)[number]['note'];

const ADVICE: Record<'sharp' | 'flat' | 'ok', { icon: IconName; color: string; text: string }> = {
  sharp: { icon: 'swap', color: colors.danger, text: 'A little sharp. Pull the barrel out about 1 mm, then play again.' },
  flat: {
    icon: 'swap',
    color: colors.danger,
    text: 'A little flat. Push the barrel in a little. Already all the way in? Play for a minute to warm the clarinet up.',
  },
  ok: { icon: 'check', color: colors.success, text: 'In tune! Leave the barrel where it is.' },
};

/**
 * The tuner: the water tank, what to do with the barrel, and the note to
 * tune on with its fingering. With `goalMs`, a bar fills while the note is
 * held in tune (the warm-up waits for it).
 */
export function TuningPanel({
  reading,
  target,
  onTarget,
  heldMs,
  goalMs,
}: {
  reading: NoteReading | null;
  target: TuningNote;
  onTarget: (note: TuningNote) => void;
  heldMs?: number;
  goalMs?: number;
}) {
  const ask = TUNING_NOTES.find((n) => n.note === target)!;
  const fingering = FINGERING_BY_NOTE[target];
  const label = reading ? FINGERING_BY_NOTE[reading.note]?.label ?? reading.note : '';
  const advice = reading ? ADVICE[tuningAdvice(reading.cents)] : null;
  const done = goalMs !== undefined && (heldMs ?? 0) >= goalMs;

  return (
    <View style={styles.wrap}>
      <TunerGauge cents={reading ? reading.cents : null} noteName={label} frequencyHz={reading?.frequencyHz ?? null} />

      {goalMs !== undefined && (
        <View style={styles.hold}>
          <View style={styles.holdTrack}>
            <View
              style={[
                styles.holdFill,
                { width: `${Math.min(100, ((heldMs ?? 0) / goalMs) * 100)}%`, backgroundColor: done ? colors.success : colors.accent },
              ]}
            />
          </View>
          <Text style={styles.holdText}>Hold it in tune for 2 seconds</Text>
        </View>
      )}

      <View style={[styles.advice, advice && { borderColor: advice.color }]}>
        <Icon name={advice?.icon ?? 'mic'} size={20} color={advice?.color ?? colors.textMid} weight={2.3} />
        <Text style={styles.adviceText}>{advice ? advice.text : ask.ask}</Text>
      </View>

      <View style={styles.targetCard}>
        <View style={{ flex: 1, gap: space(2) }}>
          <Text style={styles.targetHead}>Tuning note</Text>
          <View style={styles.chips}>
            {TUNING_NOTES.map((n) => {
              const on = n.note === target;
              return (
                <Pressable
                  key={n.note}
                  onPress={() => onTarget(n.note)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={[styles.chip, on && styles.chipOn]}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{n.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        {fingering && (
          <FingeringChart activeKeys={fingering.keys} style={styles.chart} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space(4) },
  hold: { gap: space(1.5) },
  holdTrack: { height: 10, borderRadius: 5, backgroundColor: colors.cardHi, overflow: 'hidden' },
  holdFill: { height: 10, borderRadius: 5 },
  holdText: { fontSize: 13, fontWeight: '700', color: colors.textMid, textAlign: 'center' },
  advice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.line,
    minHeight: 72,
  },
  adviceText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '700', color: colors.textHi },
  targetCard: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card },
  targetHead: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', color: colors.textHi },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: { height: 38, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.accent },
  chipText: { fontSize: 14, fontWeight: '800', color: colors.textMid },
  chipTextOn: { color: colors.onAccent },
  chart: { width: 92 },
});
