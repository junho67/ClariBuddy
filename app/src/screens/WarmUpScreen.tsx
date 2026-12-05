import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from '../components/ui/Text';
import { Icon } from '../components/ui/Icon';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Mascot, MascotSays } from '../components/Mascot';
import { TunerGauge } from '../components/TunerGauge';
import { FingeringChart } from '../components/FingeringChart';
import { TuningPanel, type TuningNote } from '../components/TuningPanel';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { findInstrument } from '../data/instruments';
import { learnedNotes } from '../data/unlocks';
import { warmUpNotes, WARM_UP } from '../data/warmup';
import { IN_TUNE_CENTS, writtenToSoundingHz } from '../audio/tuning';
import { useHeldMs, useTuner } from '../hooks/useTuner';
import { useLocalState } from '../storage/useLocalState';
import { saveWarmUpDay } from '../storage/warmup';
import { openItem } from '../navigation/openItem';
import { useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'WarmUp'>;

type Step = 'tune' | 'tone' | 'notes';
const STEPS: Step[] = ['tune', 'tone', 'notes'];
const STEP_LABEL: Record<Step, string> = { tune: 'Tune', tone: 'Long tone', notes: 'Finger warm-up' };
type Outcome = 'done' | 'skipped';

const label = (note: string) => FINGERING_BY_NOTE[note]?.label ?? note;
const midiOf = (note: string) => FINGERING_BY_NOTE[note]?.writtenMidi ?? 0;

/**
 * The first play of the day: tune, hold a long tone, run a few notes, then
 * Hazel says the clarinet is ready. Each step moves on by itself once it is
 * played, since both hands are on the instrument; any step can be skipped.
 */
export function WarmUpScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const { state } = useLocalState();
  const instrument = findInstrument(state.instrumentId);
  const { reading, micError, stop } = useTuner(instrument.transposition);
  const learned = useMemo(() => learnedNotes(state.attempts, state.level), [state.attempts, state.level]);
  const run = useMemo(() => warmUpNotes(learned), [learned]);
  const toneNote = run[0];

  const [step, setStep] = useState<Step | 'ready'>('tune');
  const [outcome, setOutcome] = useState<Partial<Record<Step, Outcome>>>({});
  const [target, setTarget] = useState<TuningNote>('G4');
  const [noteIndex, setNoteIndex] = useState(0);
  const [cheer, setCheer] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const goal = step === 'tune' ? WARM_UP.tuneMs : step === 'tone' ? WARM_UP.toneMs : WARM_UP.noteMs;
  const targetNote = step === 'tone' ? toneNote : step === 'notes' ? run[noteIndex] : null;
  const ok =
    !!reading && (step === 'tune' ? Math.abs(reading.cents) <= IN_TUNE_CENTS : targetNote !== null && reading.writtenMidi === midiOf(targetNote));
  const live = step !== 'ready' && !cheer;
  const heldMs = useHeldMs(live && !!reading, live && ok, `${step}-${noteIndex}`);

  const finish = useCallback((s: Step, result: Outcome) => {
    setOutcome((o) => ({ ...o, [s]: result }));
    const i = STEPS.indexOf(s) + 1;
    const next: Step | 'ready' = i < STEPS.length ? STEPS[i] : 'ready';
    if (result === 'skipped') {
      setStep(next);
      return;
    }
    setCheer(true);
    timer.current = setTimeout(() => {
      setCheer(false);
      setStep(next);
    }, 900);
  }, []);

  useEffect(() => {
    if (step === 'ready' || cheer || heldMs < goal) return;
    if (step === 'notes' && noteIndex < run.length - 1) setNoteIndex((i) => i + 1);
    else finish(step, 'done');
  }, [heldMs, goal, step, noteIndex, run.length, cheer, finish]);

  // Cents from the note being asked for, so the water shows which way to go.
  const centsToTarget =
    reading && targetNote ? 1200 * Math.log2(reading.frequencyHz / writtenToSoundingHz(midiOf(targetNote), instrument.transposition)) : null;
  const heard = reading ? label(reading.note) : null;

  const played = STEPS.filter((s) => outcome[s] === 'done').length;

  // Done listening: let the microphone go, so the drill opened next can have
  // it, and mark today as warmed up if anything was played.
  const released = useRef<Promise<void> | null>(null);
  useEffect(() => {
    if (step !== 'ready') return;
    released.current = stop().catch(() => {});
    if (played > 0) void saveWarmUpDay();
  }, [step, stop, played]);

  const startPracticing = async () => {
    const drillId = route.params?.drillId;
    if (!drillId) return navigation.goBack();
    await released.current;
    openItem(navigation, { kind: 'drill', refId: drillId }, 'replace');
  };

  if (step === 'ready') {
    return (
      <View style={[styles.screen, styles.ready, { paddingTop: insets.top + space(6), paddingBottom: insets.bottom + space(5) }]}>
        <View style={styles.readyTop}>
          <View style={styles.spot} />
          <Mascot size={170} mood="cheer" />
        </View>
        <Text style={styles.readyTitle}>You're ready to play!</Text>
        <Text style={styles.readySub}>
          {played === STEPS.length
            ? "Tuned and warmed up. Let's make some music."
            : played > 0
              ? 'Warmed up. Try the skipped steps next time.'
              : "No warm-up today? That's fine. Let's play."}
        </Text>
        <View style={styles.summary}>
          {STEPS.map((s) => {
            const done = outcome[s] === 'done';
            return (
              <View key={s} style={styles.summaryRow}>
                <View style={[styles.summaryDot, done && { backgroundColor: colors.success }]}>
                  <Icon name={done ? 'check' : 'chevron'} size={14} color={done ? colors.onAccent : colors.textLow} weight={3} />
                </View>
                <Text style={styles.summaryText}>{STEP_LABEL[s]}</Text>
                <Text style={[styles.summaryState, done && { color: colors.success }]}>{done ? 'Done' : 'Skipped'}</Text>
              </View>
            );
          })}
        </View>
        <View style={{ flex: 1 }} />
        <View style={styles.readyButtons}>
          <PrimaryButton label={t('Start practicing')} onPress={() => void startPracticing()} />
          <PrimaryButton label={t('Done')} variant="ghost" onPress={() => navigation.goBack()} />
        </View>
      </View>
    );
  }

  const stepNo = STEPS.indexOf(step) + 1;
  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: space(6) }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title={t('First play today')} onBack={() => navigation.goBack()} />

        <View style={styles.progress} accessibilityLabel={t('Step {n} of 3', { n: stepNo })}>
          {STEPS.map((s, i) => {
            const state = outcome[s] ?? (s === step ? 'now' : 'later');
            return (
              <View key={s} style={styles.progressCell}>
                <View
                  style={[
                    styles.progressBar,
                    state === 'done' && { backgroundColor: colors.success },
                    state === 'now' && { backgroundColor: colors.accent },
                    state === 'skipped' && { backgroundColor: colors.cardTop },
                  ]}
                />
                <Text style={[styles.progressText, state === 'now' && { color: colors.textHi }]} numberOfLines={1}>
                  {`${i + 1}. ${t(STEP_LABEL[s])}`}
                </Text>
              </View>
            );
          })}
        </View>

        {step === 'tune' && (
          <>
            <MascotSays size={72} mood={cheer ? 'cheer' : 'wave'} message={cheer ? t('Nice!') : t("First, let's tune. Play open G and hold it until the water turns green.")} />
            <TuningPanel reading={reading} target={target} onTarget={setTarget} heldMs={heldMs} goalMs={WARM_UP.tuneMs} />
          </>
        )}

        {step === 'tone' && (
          <>
            <MascotSays
              size={72}
              mood={cheer ? 'cheer' : 'play'}
              message={cheer ? t('Nice!') : t('Now a long tone. Breathe in deep and hold {note} for 5 seconds.', { note: t(label(toneNote)) })}
            />
            <View style={styles.timerRow}>
              <Text raw style={styles.timer}>
                {(Math.min(heldMs, WARM_UP.toneMs) / 1000).toFixed(1)}
              </Text>
              <Text raw style={styles.timerUnit}>
                {`/ ${WARM_UP.toneMs / 1000} s`}
              </Text>
            </View>
            <View style={styles.holdTrack}>
              <View style={[styles.holdFill, { width: `${Math.min(100, (heldMs / WARM_UP.toneMs) * 100)}%` }, cheer && { backgroundColor: colors.success }]} />
            </View>
            <TunerGauge cents={centsToTarget} noteName={heard ?? ''} frequencyHz={reading?.frequencyHz ?? null} compact />
            <NoteCard note={toneNote} />
          </>
        )}

        {step === 'notes' && (
          <>
            <MascotSays size={72} mood={cheer ? 'cheer' : 'point'} message={cheer ? t('Nice!') : t('Warm up your fingers: play these notes one by one.')} />
            <View style={styles.chips}>
              {run.map((n, i) => {
                const done = i < noteIndex || (cheer && i === noteIndex);
                const now = i === noteIndex && !cheer;
                return (
                  <View key={`${n}-${i}`} style={[styles.chip, done && styles.chipDone, now && styles.chipNow]}>
                    <Text style={[styles.chipText, (done || now) && { color: colors.onAccent }]}>{label(n)}</Text>
                  </View>
                );
              })}
            </View>
            <TunerGauge cents={centsToTarget} noteName={heard ?? ''} frequencyHz={reading?.frequencyHz ?? null} compact />
            <NoteCard note={run[noteIndex]} />
          </>
        )}

        {micError && <Text style={styles.warn}>Can't use the microphone. Check the permission.</Text>}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(3) }]}>
        <PrimaryButton label={t('Skip this step')} variant="ghost" disabled={cheer} onPress={() => finish(step, 'skipped')} />
      </View>
    </View>
  );
}

/** The note to play, big, with its fingering. */
function NoteCard({ note }: { note: string }) {
  const t = useT();
  const f = FINGERING_BY_NOTE[note];
  return (
    <View style={styles.noteCard}>
      <View style={{ flex: 1, gap: space(1) }}>
        <Text style={styles.noteAsk}>{t('Play {note}', { note: t(label(note)) })}</Text>
        <Text raw style={styles.noteBig}>
          {t(label(note))}
        </Text>
      </View>
      {f && <FingeringChart activeKeys={f.keys} style={styles.noteChart} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(5), gap: space(4) },

  progress: { flexDirection: 'row', gap: space(2) },
  progressCell: { flex: 1, gap: space(1.5) },
  progressBar: { height: 8, borderRadius: 4, backgroundColor: colors.cardHi },
  progressText: { fontSize: 12, fontWeight: '800', color: colors.textLow },

  timerRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: space(2) },
  timer: { fontFamily: DISPLAY, fontSize: 56, lineHeight: 62, fontWeight: '800', color: colors.textHi, fontVariant: ['tabular-nums'] },
  timerUnit: { fontSize: 18, fontWeight: '800', color: colors.textMid },
  holdTrack: { height: 10, borderRadius: 5, backgroundColor: colors.cardHi, overflow: 'hidden' },
  holdFill: { height: 10, borderRadius: 5, backgroundColor: colors.accent },

  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space(2) },
  chip: { minWidth: 44, height: 44, paddingHorizontal: space(3), borderRadius: 22, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  chipDone: { backgroundColor: colors.success },
  chipNow: { backgroundColor: colors.accent, transform: [{ scale: 1.12 }] },
  chipText: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', color: colors.textMid },

  noteCard: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card },
  noteAsk: { fontSize: 14, fontWeight: '800', color: colors.textMid },
  noteBig: { fontFamily: DISPLAY, fontSize: 44, lineHeight: 50, fontWeight: '800', color: colors.accent },
  noteChart: { width: 92 },

  warn: { fontSize: 14, fontWeight: '700', color: colors.danger, textAlign: 'center' },
  footer: { paddingHorizontal: space(5), paddingTop: space(2), backgroundColor: colors.bg },

  ready: { paddingHorizontal: space(6), alignItems: 'stretch' },
  readyTop: { alignItems: 'center', justifyContent: 'center', height: 190 },
  spot: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: colors.accentSoft },
  readyTitle: { fontFamily: DISPLAY, fontSize: 30, lineHeight: 36, fontWeight: '800', color: colors.textHi, textAlign: 'center', marginTop: space(4) },
  readySub: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: colors.textMid, textAlign: 'center', marginTop: space(2) },
  summary: { marginTop: space(6), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card, gap: space(3) },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  summaryDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  summaryText: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.textHi },
  summaryState: { fontSize: 14, fontWeight: '800', color: colors.textLow },
  readyButtons: { gap: space(2) },
});
