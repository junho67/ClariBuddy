import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { FingerCam, type CamStatus } from '../components/FingerCam';
import { FingeringChart } from '../components/FingeringChart';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { ProgressSegments } from '../components/ui/ProgressSegments';
import { MascotSays } from '../components/Mascot';
import {
  buildCalibration,
  describeWrong,
  FINGER_LABEL,
  FINGERS,
  type Calibration,
  type FingerReading,
  type FramePair,
  type Pose,
  type Sample,
} from '../vision/fingerModel';
import { loadCalibration, saveCalibration } from '../vision/calibrationStore';
import { FINGERINGS_IN_TEACHING_ORDER, FINGERING_BY_NOTE } from '../data/fingerings';
import { colors, radius, space, type } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'FingerCalibration'>;

interface Step {
  pose: Pose;
  round: number;
  title: string;
  body: string;
}

const POSE_TEXT: Record<Pose, { title: string; body: string }> = {
  open: {
    title: 'All fingers up ✋',
    body: 'Hover 1 cm above the holes.',
  },
  closed: {
    title: 'All fingers down ✊',
    body: 'Every hole + both pinky keys.',
  },
  a: {
    title: 'A key only ☝️',
    body: 'Left index on the top A key.',
  },
};

// Two takes of each pose, re-placing the hands in between, so accuracy can be
// checked on frames the model was not fit to.
const STEPS: Step[] = [1, 2].flatMap((round) =>
  (['open', 'closed', 'a'] as Pose[]).map((pose) => ({ pose, round, ...POSE_TEXT[pose] }))
);

/** Settle time before recording, then how long to record. */
const SETTLE_MS = 2000;
const RECORD_MS = 1600;
/** Give up on a step after this long without enough two-hand frames. */
const STEP_TIMEOUT_MS = 6000;
const MIN_STEP_FRAMES = 15;

type Phase = 'intro' | 'settle' | 'record' | 'retry' | 'result' | 'test';

export function FingerCalibrationScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [camStatus, setCamStatus] = useState<CamStatus>('loading');
  const [phase, setPhase] = useState<Phase>('intro');
  const [stepIndex, setStepIndex] = useState(0);
  const [handsInView, setHandsInView] = useState(0);
  const [result, setResult] = useState<Calibration | null>(null);
  const [saved, setSaved] = useState<Calibration | null>(null);
  const [testNote, setTestNote] = useState('C4');
  const [reading, setReading] = useState<FingerReading | null>(null);

  const samples = useRef<Sample[]>([]);
  const stepFrames = useRef<Sample[]>([]);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const stepRef = useRef(stepIndex);
  stepRef.current = stepIndex;
  const lastHandsCount = useRef(0);

  useEffect(() => {
    void loadCalibration().then(setSaved);
  }, []);

  const onFrame = (frame: FramePair) => {
    const count = (frame.L ? 1 : 0) + (frame.R ? 1 : 0);
    if (count !== lastHandsCount.current) {
      lastHandsCount.current = count;
      setHandsInView(count);
    }
    if (phaseRef.current === 'record' && frame.L && frame.R) {
      const step = STEPS[stepRef.current];
      stepFrames.current.push({ pose: step.pose, round: step.round, frame });
    }
  };

  // Drives one step: settle, record, then advance or ask for a retry.
  useEffect(() => {
    if (phase === 'settle') {
      const t = setTimeout(() => {
        stepFrames.current = [];
        setPhase('record');
      }, SETTLE_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'record') {
      const started = Date.now();
      const t = setInterval(() => {
        const elapsed = Date.now() - started;
        const n = stepFrames.current.length;
        if (elapsed >= RECORD_MS && n >= MIN_STEP_FRAMES) {
          clearInterval(t);
          samples.current.push(...stepFrames.current);
          if (stepRef.current + 1 < STEPS.length) {
            setStepIndex((i) => i + 1);
            setPhase('settle');
          } else {
            setResult(buildCalibration(samples.current));
            setPhase('result');
          }
        } else if (elapsed >= STEP_TIMEOUT_MS) {
          clearInterval(t);
          setPhase('retry');
        }
      }, 100);
      return () => clearInterval(t);
    }
  }, [phase, stepIndex]);

  const start = () => {
    samples.current = [];
    setResult(null);
    setStepIndex(0);
    setPhase('settle');
  };

  const save = async () => {
    if (!result) return;
    await saveCalibration(result);
    setSaved(result);
    setPhase('test');
  };

  const step = STEPS[stepIndex];
  const testing = phase === 'test' && saved;
  const testKeys = FINGERING_BY_NOTE[testNote]?.keys ?? [];
  const graded = result ? FINGERS.filter((f) => result.fingers[f].reliable).length : 0;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + space(2) }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.back}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Finger tracking setup</Text>
        <Text style={styles.counter}>
          {phase === 'settle' || phase === 'record' || phase === 'retry' ? `${stepIndex + 1}/${STEPS.length}` : ''}
        </Text>
      </View>

      <View style={styles.camWrap}>
        <FingerCam
          style={styles.cam}
          onFrame={onFrame}
          onStatus={(s) => setCamStatus(s)}
          calibration={testing ? saved : null}
          targetKeys={testing ? testKeys : undefined}
          onReading={testing ? setReading : undefined}
        />
        {camStatus === 'ready' && phase !== 'result' && (
          <View style={styles.handBadge} pointerEvents="none">
            <Text style={[styles.handBadgeText, handsInView === 2 && styles.handBadgeOk]}>
              {handsInView === 2 ? '🙌 ✅' : `🙌 ${handsInView}/2`}
            </Text>
          </View>
        )}
        {phase === 'record' && <View style={styles.recDot} />}
      </View>

      <ScrollView
        style={styles.panel}
        contentContainerStyle={[styles.panelInner, { paddingBottom: insets.bottom + space(4) }]}
      >
        {phase === 'intro' && (
          <>
            <MascotSays
              size={84}
              mood="wave"
              message="Teach me your fingers! 30s"
            />
            <View style={styles.steps}>
              {/* Side-on, a lifted finger moves across the picture instead of toward the lens. */}
              <Text style={styles.stepLine}>📱  60 cm away, 45° to the side</Text>
              <Text style={styles.stepLine}>✋  At hand height, not in front</Text>
              <Text style={styles.stepLine}>🙌  Both hands, big</Text>
              <Text style={styles.stepLine}>✋  3 poses × 2</Text>
            </View>
            <PrimaryButton
              label={camStatus === 'ready' ? 'Start' : 'Starting camera…'}
              disabled={camStatus !== 'ready'}
              onPress={start}
              style={styles.cta}
            />
            {saved && (
              <PrimaryButton label="Test my saved setup" variant="ghost" onPress={() => setPhase('test')} />
            )}
          </>
        )}

        {(phase === 'settle' || phase === 'record' || phase === 'retry') && (
          <>
            <ProgressSegments count={STEPS.length} index={stepIndex} />
            <Text style={styles.kicker}>
              {step.round === 1 ? 'Round 1' : 'Round 2 · re-grip'}
            </Text>
            <Text style={styles.title}>{step.title}</Text>
            <Text style={styles.body}>{step.body}</Text>
            <Text style={[styles.status, phase === 'retry' && styles.statusBad]}>
              {phase === 'settle'
                ? 'Get ready…'
                : phase === 'record'
                  ? '● Hold still'
                  : 'Need both hands 🙌'}
            </Text>
            {phase === 'retry' && (
              <PrimaryButton label="Try this one again" onPress={() => setPhase('settle')} style={styles.cta} />
            )}
          </>
        )}

        {phase === 'result' && result && (
          <>
            <Text style={styles.title}>
              {graded}/{FINGERS.length} fingers ✅
            </Text>
            <View style={styles.table}>
              {FINGERS.map((f) => {
                const m = result.fingers[f];
                return (
                  <View key={f} style={styles.row}>
                    <Text style={styles.rowName}>{FINGER_LABEL[f]}</Text>
                    <Text style={styles.rowVal}>
                      {m.heldOutAccuracy === null ? '—' : `${Math.round(m.heldOutAccuracy * 100)}%`}
                    </Text>
                    <Text style={styles.rowVal}>{m.separation.toFixed(1)}</Text>
                    <Text style={[styles.rowFlag, m.reliable ? styles.ok : styles.bad]}>
                      {m.reliable ? 'Graded' : 'Skipped'}
                    </Text>
                  </View>
                );
              })}
              <Text style={styles.legend}>accuracy · separation · graded</Text>
            </View>
            {graded < FINGERS.length - 2 && (
              <Text style={styles.note}>Turn the phone more to the side ↗️ and redo</Text>
            )}
            <View style={styles.actions}>
              <PrimaryButton label="Redo" variant="ghost" onPress={start} style={styles.half} />
              <PrimaryButton label="Save & test" onPress={save} style={styles.half} />
            </View>
          </>
        )}

        {phase === 'test' && saved && (
          <>
            <Text style={styles.title}>Try it 👆</Text>
            <Text style={styles.body}>🟢 right · 🔴 fix</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {FINGERINGS_IN_TEACHING_ORDER.map((f) => (
                <Pressable
                  key={f.note}
                  onPress={() => setTestNote(f.note)}
                  style={[styles.chip, testNote === f.note && styles.chipOn]}
                >
                  <Text style={[styles.chipText, testNote === f.note && styles.chipTextOn]}>{f.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.testRow}>
              <FingeringChart activeKeys={testKeys} />
              <View style={styles.testInfo}>
                <Text style={[styles.verdict, reading?.overall === 'match' ? styles.ok : styles.bad]}>
                  {!reading
                    ? '🙌'
                    : reading.overall === 'match'
                      ? 'Correct!'
                      : reading.overall === 'noHands'
                        ? '🙌?'
                        : 'Not quite'}
                </Text>
                <Text style={styles.body}>{reading ? describeWrong(reading, testKeys) ?? 'Nice — hold it there!' : ''}</Text>
              </View>
            </View>
            <PrimaryButton label="Recalibrate" variant="ghost" onPress={start} style={styles.cta} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.warmBg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(4),
    paddingBottom: space(2),
  },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backIcon: { color: colors.textHi, fontSize: 30, fontWeight: '600', marginTop: -4 },
  headerTitle: { ...type.section, fontSize: 17 },
  counter: { ...type.micro, width: 40, textAlign: 'right' },

  camWrap: { flex: 1, marginHorizontal: space(4), borderRadius: radius.lg, overflow: 'hidden' },
  cam: { flex: 1 },
  handBadge: {
    position: 'absolute',
    top: space(2),
    left: space(2),
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
    borderRadius: radius.pill,
    backgroundColor: colors.scrim,
  },
  handBadgeText: { ...type.micro, color: colors.paperDim },
  handBadgeOk: { color: colors.mint },
  recDot: {
    position: 'absolute',
    top: space(3),
    right: space(3),
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.accent,
  },

  panel: { flexGrow: 0, maxHeight: '52%' },
  panelInner: { paddingHorizontal: space(5), paddingTop: space(4), gap: space(3) },
  kicker: { ...type.micro, color: colors.brass, letterSpacing: 0.6 },
  title: { ...type.section, fontSize: 20 },
  body: { ...type.body, fontSize: 14 },
  note: { ...type.body, fontSize: 12, color: colors.textLow },
  steps: { gap: space(2), padding: space(4), borderRadius: radius.lg, backgroundColor: colors.card },
  stepLine: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.textHi },
  status: { ...type.label, color: colors.paper },
  statusBad: { color: colors.danger },
  cta: { marginTop: space(2) },

  table: { gap: space(1.5) },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowName: { ...type.label, flex: 1 },
  rowVal: { ...type.label, width: 56, textAlign: 'right', color: colors.textMid },
  rowFlag: { ...type.label, width: 48, textAlign: 'right' },
  legend: { ...type.micro, textAlign: 'right', marginTop: space(1) },
  ok: { color: colors.mint },
  bad: { color: colors.danger },
  actions: { flexDirection: 'row', gap: space(3) },
  half: { flex: 1 },

  chips: { gap: space(2) },
  chip: {
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { ...type.label, color: colors.textMid },
  chipTextOn: { color: colors.accent },
  testRow: { flexDirection: 'row', gap: space(4), alignItems: 'center' },
  testInfo: { flex: 1, gap: space(2) },
  verdict: { ...type.section, fontSize: 22 },
});
