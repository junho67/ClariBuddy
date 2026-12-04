import React, { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Metronome, type AudioState } from '../components/Metronome';
import { SectionHead } from '../components/ui/study';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { MascotSays } from '../components/Mascot';
import { colors, radius, space, type, SERIF } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Metronome'>;

const PRESETS = [60, 72, 84, 96, 108, 120];
const BARS = [2, 3, 4, 6];

/** The Italian a teacher would say. Handy, and it dates the tempo for the ear. */
function tempoTerm(bpm: number): string {
  if (bpm < 60) return 'Largo';
  if (bpm < 76) return 'Adagio';
  if (bpm < 108) return 'Andante';
  if (bpm < 120) return 'Moderato';
  if (bpm < 168) return 'Allegro';
  return 'Presto';
}

export function MetronomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [bpm, setBpm] = useState(80);
  const [beatsPerBar, setBeats] = useState(4);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [audio, setAudio] = useState<AudioState>('pending');

  /** Timestamps of recent taps, for tap tempo. */
  const taps = useRef<number[]>([]);

  const onBeat = useCallback((b: number) => setBeat(b), []);

  const nudge = (delta: number) => setBpm((v) => Math.max(30, Math.min(240, v + delta)));

  const tap = () => {
    const now = Date.now();
    const list = taps.current.filter((t) => now - t < 2500);
    list.push(now);
    taps.current = list.slice(-5);
    if (taps.current.length >= 2) {
      const gaps: number[] = [];
      for (let i = 1; i < taps.current.length; i++) {
        gaps.push(taps.current[i] - taps.current[i - 1]);
      }
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      const next = Math.round(60000 / mean);
      if (next >= 30 && next <= 240) setBpm(next);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(10) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Metronome
        running={running}
        bpm={bpm}
        beatsPerBar={beatsPerBar}
        onBeat={onBeat}
        onAudioState={setAudio}
      />

      <ScreenHeader title="Metronome" onBack={() => navigation.goBack()} />

      <MascotSays
        size={78}
        mood={running ? 'play' : 'point'}
        message={running ? `${tempoTerm(bpm)} 🎶` : 'Pick a speed!'}
      />

      {/* Beat lights. These keep working even if the audio context is blocked,
          which is why the metronome is usable at all in that case. */}
      <View style={styles.beats}>
        {Array.from({ length: beatsPerBar }).map((_, i) => {
          const on = running && beat === i;
          return (
            <View
              key={i}
              style={[
                styles.beatDot,
                i === 0 && styles.beatDotStrong,
                on && (i === 0 ? styles.beatOnStrong : styles.beatOn),
              ]}
            />
          );
        })}
      </View>

      <View style={styles.bpmRow}>
        <Pressable onPress={() => nudge(-1)} onLongPress={() => nudge(-10)} style={styles.step}>
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <View style={styles.bpmBox}>
          <Text style={styles.bpm}>{bpm}</Text>
          <Text style={styles.bpmUnit}>BPM</Text>
        </View>
        <Pressable onPress={() => nudge(1)} onLongPress={() => nudge(10)} style={styles.step}>
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>

      <Pressable
        onPress={() => setRunning((r) => !r)}
        style={[styles.cta, running && styles.ctaOff]}
      >
        <Text style={[styles.ctaText, running && styles.ctaTextOff]}>
          {running ? 'Stop' : 'Start'}
        </Text>
      </Pressable>

      {running && audio !== 'running' && (
        <Text style={styles.warn}>
          {audio === 'unavailable'
            ? 'No sound — watch the lights 💡'
            : 'Sound blocked 🔇 Check volume'}
        </Text>
      )}

      <View style={styles.block}>
        <SectionHead title="Tempo" />
        <View style={styles.grid}>
          {PRESETS.map((n) => (
            <Pressable
              key={n}
              onPress={() => setBpm(n)}
              style={[styles.cell, bpm === n && styles.cellOn]}
            >
              <Text style={[styles.cellText, bpm === n && styles.cellTextOn]}>{n}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.block}>
        <SectionHead title="Time signature" />
        <View style={styles.grid}>
          {BARS.map((n) => (
            <Pressable
              key={n}
              onPress={() => setBeats(n)}
              style={[styles.cell, beatsPerBar === n && styles.cellOn]}
            >
              <Text style={[styles.cellText, beatsPerBar === n && styles.cellTextOn]}>{n}/4</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.block}>
        <SectionHead title="Tap tempo" />
        <Text style={styles.hint}>Tap four times at the speed you want and we'll set the BPM.</Text>
        <Pressable onPress={tap} style={styles.tap}>
          <Text style={styles.tapText}>Tap</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.warmBg },
  content: { paddingHorizontal: space(5), gap: space(5) },

  beats: { flexDirection: 'row', gap: space(3), justifyContent: 'center' },
  beatDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.hair,
  },
  beatDotStrong: { borderColor: colors.hairStrong },
  beatOn: { backgroundColor: colors.paperDim, borderColor: colors.paperDim },
  beatOnStrong: { backgroundColor: colors.accent, borderColor: colors.accent },

  bpmRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(6) },
  step: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.hair,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 24, color: colors.paperDim, fontWeight: '400', marginTop: -2 },
  bpmBox: { alignItems: 'center', minWidth: 110 },
  bpm: {
    fontFamily: SERIF,
    fontSize: 64,
    lineHeight: 70,
    fontWeight: '700',
    color: colors.paper,
    fontVariant: ['tabular-nums'],
  },
  bpmUnit: { ...type.micro, color: colors.textLow, marginTop: -space(1) },

  cta: {
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaOff: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.hairStrong },
  ctaText: { fontSize: 15, fontWeight: '700', color: '#111111' },
  ctaTextOff: { color: colors.paper },
  warn: { fontSize: 12.5, lineHeight: 18, color: colors.gold, textAlign: 'center' },

  block: { gap: space(2) },
  hint: { fontSize: 12.5, lineHeight: 18, color: colors.textLow },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  cell: {
    width: '31%',
    flexGrow: 1,
    height: 42,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.hair,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellOn: { backgroundColor: colors.paper, borderColor: colors.paper },
  cellText: { fontSize: 14, fontWeight: '700', color: colors.paperDim },
  cellTextOn: { color: '#111111' },

  tap: {
    height: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tapText: { fontSize: 15, fontWeight: '700', color: colors.paper },
});
