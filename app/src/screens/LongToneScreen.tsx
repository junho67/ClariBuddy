import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import {
  FINGERING_BY_NOTE,
  FINGERINGS_IN_TEACHING_ORDER,
  writtenMidiToSoundingFrequencyHz,
} from '../data/fingerings';
import { DRILL_BY_ID } from '../data/drills';
import { usePitchDetection } from '../audio/usePitchDetection';
import { recordAttempt } from '../storage/localStore';
import { TunerGauge } from '../components/TunerGauge';
import { FingeringChart } from '../components/FingeringChart';
import { Icon } from '../components/ui/Icon';
import { SectionHead, Meter } from '../components/ui/study';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { MascotSays } from '../components/Mascot';
import { colors, radius, space, type, SERIF } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'LongTone'>;

/** A gap this long means the player stopped; the hold is over. */
const BREAK_MS = 400;
/** Anything shorter than this was a squeak, not an attempt. */
const MIN_ATTEMPT_MS = 2000;
/** Inside this the note counts as steady. */
const STEADY_CENTS = 15;
/** Holds are graded against these. */
const TARGET_MS = 10000;
const TARGET_STEADY = 0.7;

const centsBetween = (heardHz: number, targetHz: number) =>
  1200 * Math.log2(heardHz / targetHz);

interface HoldResult {
  ms: number;
  steadiness: number;
  passed: boolean;
}

/**
 * Long tones, measured.
 *
 * Every other exercise in the app is graded on whether the right note came
 * out. This one is graded on how long it stayed out and how still it was —
 * which is the actual content of the tone domain, and the thing a beginner's
 * teacher spends the first month on. Without it the tone accuracy on the
 * analytics screen is a number about fingering wearing a different label.
 */
export function LongToneScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const drill = route.params?.drillId ? DRILL_BY_ID[route.params.drillId] : undefined;

  const [note, setNote] = useState(
    route.params?.note ?? drill?.notes[0] ?? 'G4'
  );
  const fingering = FINGERING_BY_NOTE[note];
  const targetHz = useMemo(
    () => (fingering ? writtenMidiToSoundingFrequencyHz(fingering.writtenMidi) : 0),
    [fingering]
  );

  const [micError, setMicError] = useState(false);
  const [cents, setCents] = useState<number | null>(null);
  const [heardHz, setHeardHz] = useState<number | null>(null);
  const [heldMs, setHeldMs] = useState(0);
  const [steadiness, setSteadiness] = useState(0);
  const [best, setBest] = useState<HoldResult | null>(null);
  const [last, setLast] = useState<HoldResult | null>(null);
  const [holds, setHolds] = useState(0);

  // Everything about the current hold lives in refs: it is updated ten times a
  // second from the audio callback, and rendering on each sample would drop
  // frames on the dial for no gain.
  const startedAt = useRef<number | null>(null);
  const lastHeardAt = useRef(0);
  const samples = useRef<number[]>([]);
  const steadyCount = useRef(0);

  const attemptKey = drill?.id ?? `longtone-${note}`;

  const finishHold = useCallback(() => {
    const began = startedAt.current;
    startedAt.current = null;
    if (began === null) return;
    const ms = Date.now() - began;
    const total = samples.current.length;
    const steady = total > 0 ? steadyCount.current / total : 0;
    samples.current = [];
    steadyCount.current = 0;
    setHeldMs(0);
    setSteadiness(0);
    if (ms < MIN_ATTEMPT_MS) return;

    const result: HoldResult = {
      ms,
      steadiness: steady,
      passed: ms >= TARGET_MS && steady >= TARGET_STEADY,
    };
    setLast(result);
    setHolds((n) => n + 1);
    setBest((b) => (!b || result.ms > b.ms ? result : b));
    void recordAttempt(attemptKey, { mistakes: result.passed ? 0 : 1 });
  }, [attemptKey]);

  const onPitch = useCallback(
    ({ frequencyHz }: { frequencyHz: number }) => {
      if (!targetHz) return;
      const now = Date.now();
      const off = centsBetween(frequencyHz, targetHz);

      // More than a fifth away is a different note, not a wobble on this one.
      if (Math.abs(off) > 700) return;

      if (startedAt.current === null || now - lastHeardAt.current > BREAK_MS) {
        if (startedAt.current !== null) finishHold();
        startedAt.current = now;
        samples.current = [];
        steadyCount.current = 0;
      }
      lastHeardAt.current = now;
      samples.current.push(off);
      if (Math.abs(off) <= STEADY_CENTS) steadyCount.current += 1;

      setCents(off);
      setHeardHz(frequencyHz);
    },
    [targetHz, finishHold]
  );

  const { start, stop } = usePitchDetection(onPitch);

  useEffect(() => {
    start().catch(() => setMicError(true));
    return () => {
      void stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One timer drives the whole readout: it closes a hold that has gone quiet
  // and advances the elapsed counter while one is running.
  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      if (startedAt.current !== null && now - lastHeardAt.current > BREAK_MS) {
        finishHold();
        setCents(null);
        setHeardHz(null);
        return;
      }
      if (startedAt.current !== null) {
        setHeldMs(now - startedAt.current);
        const total = samples.current.length;
        setSteadiness(total > 0 ? steadyCount.current / total : 0);
      }
    }, 100);
    return () => clearInterval(t);
  }, [finishHold]);

  const seconds = (heldMs / 1000).toFixed(1);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(10) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title={drill?.title ?? 'Long tones'} onBack={() => navigation.goBack()} />

      <MascotSays
        size={78}
        mood="play"
        message={`Hold ${TARGET_MS / 1000}s, keep it steady 🎯`}
      />

      <View style={styles.readout}>
        <View style={styles.timerBox}>
          <Text style={styles.timer}>{seconds}</Text>
          <Text style={styles.timerUnit}>sec</Text>
        </View>
        <View style={styles.gaugeBox}>
          <TunerGauge
            cents={cents}
            noteName={fingering?.label ?? note}
            frequencyHz={heardHz}
            compact
          />
        </View>
      </View>

      <View style={styles.block}>
        <View style={styles.meterHead}>
          <Text style={styles.meterLabel}>Steadiness</Text>
          <Text style={styles.meterValue}>{Math.round(steadiness * 100)}%</Text>
        </View>
        <Meter
          value={steadiness}
          height={6}
          tint={steadiness >= TARGET_STEADY ? colors.brass : colors.accent}
        />
        <View style={styles.meterHead}>
          <Text style={styles.meterLabel}>Length</Text>
          <Text style={styles.meterValue}>
            {seconds} / {TARGET_MS / 1000}s
          </Text>
        </View>
        <Meter value={Math.min(1, heldMs / TARGET_MS)} height={6} />
      </View>

      {micError && (
        <Text style={styles.warn}>Can't use the microphone. Check the permission.</Text>
      )}

      {last && (
        <View style={[styles.result, last.passed && styles.resultPass]}>
          <Text style={styles.resultTitle}>
            {last.passed ? 'Passed' : 'Almost'} · {(last.ms / 1000).toFixed(1)}s
          </Text>
          <Text style={styles.resultBody}>
            {last.passed
              ? `${Math.round(last.steadiness * 100)}% steady 🎉`
              : last.ms < TARGET_MS
                ? `${((TARGET_MS - last.ms) / 1000).toFixed(1)}s more — deeper breath 🫁`
                : 'Long enough! Now steadier 🎯'}
          </Text>
        </View>
      )}

      <View style={styles.block}>
        <SectionHead title="This session" />
        <View style={styles.summary}>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryValue}>{holds}</Text>
            <Text style={styles.summaryCaption}>Tries</Text>
          </View>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryValue}>
              {best ? `${(best.ms / 1000).toFixed(1)}s` : '—'}
            </Text>
            <Text style={styles.summaryCaption}>Longest</Text>
          </View>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryValue}>
              {best ? `${Math.round(best.steadiness * 100)}%` : '—'}
            </Text>
            <Text style={styles.summaryCaption}>Steadiest</Text>
          </View>
        </View>
      </View>

      <View style={styles.block}>
        <SectionHead title="Pick a note" />
        <View style={styles.notes}>
          {FINGERINGS_IN_TEACHING_ORDER.slice(0, 7).map((f) => (
            <Pressable
              key={f.note}
              onPress={() => setNote(f.note)}
              style={[styles.noteCell, note === f.note && styles.noteCellOn]}
            >
              <Text style={[styles.noteText, note === f.note && styles.noteTextOn]}>
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {fingering && (
        <View style={styles.block}>
          <SectionHead title="Fingering" />
          <View style={styles.chart}>
            <FingeringChart activeKeys={fingering.keys} caption={fingering.notation} />
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.warmBg },
  content: { paddingHorizontal: space(5), gap: space(5) },



  readout: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  timerBox: { width: 104, alignItems: 'center' },
  timer: {
    fontFamily: SERIF,
    fontSize: 52,
    lineHeight: 56,
    fontWeight: '700',
    color: colors.paper,
    fontVariant: ['tabular-nums'],
  },
  timerUnit: { ...type.micro, color: colors.textLow },
  gaugeBox: { flex: 1 },

  block: { gap: space(2) },
  meterHead: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space(1) },
  meterLabel: { fontSize: 12.5, fontWeight: '600', color: colors.paperDim },
  meterValue: { fontSize: 12.5, fontWeight: '700', color: colors.paper, fontVariant: ['tabular-nums'] },

  warn: { fontSize: 13, color: colors.accent },

  result: {
    padding: space(4),
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hair,
    gap: space(1.5),
  },
  resultPass: { borderColor: colors.brass },
  resultTitle: { fontSize: 15, fontWeight: '700', color: colors.paper },
  resultBody: { fontSize: 13, lineHeight: 19, color: colors.paperDim },

  summary: { flexDirection: 'row', gap: space(3) },
  summaryCell: { flex: 1 },
  summaryValue: {
    fontFamily: SERIF,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '700',
    color: colors.paper,
  },
  summaryCaption: { fontSize: 11, color: colors.textLow, marginTop: 2, fontWeight: '600' },

  notes: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  noteCell: {
    minWidth: 56,
    height: 40,
    paddingHorizontal: space(3),
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.hair,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteCellOn: { backgroundColor: colors.paper, borderColor: colors.paper },
  noteText: { fontSize: 13.5, fontWeight: '700', color: colors.paperDim },
  noteTextOn: { color: '#111111' },

  chart: { alignItems: 'center' },
});
