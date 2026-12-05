import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFrameSize } from '../hooks/useFrameSize';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useLocalState } from '../storage/useLocalState';
import { recordAttempt } from '../storage/localStore';
import {
  PIECE_BY_ID,
  STAGES,
  eventsOf,
  piecePitches,
  stepsOf,
  stepKey,
  medalFor,
  MEDAL_EMOJI,
  type PieceStep,
} from '../data/repertoire';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { StaffNotation } from '../components/StaffNotation';
import { FingeringChart } from '../components/FingeringChart';
import { MelodyPlayer, type MelodyPlayerHandle } from '../components/MelodyPlayer';
import { SongCover } from '../components/ui/SongCover';
import { Icon, type IconName } from '../components/ui/Icon';
import { PathNode, type NodeState } from '../components/ui/game';
import { Mascot } from '../components/Mascot';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { colors, radius, concentric, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Piece'>;

const STEP_ICON: Record<PieceStep['kind'], IconName> = {
  listen: 'note',
  section: 'clef',
  connect: 'target',
  perform: 'trophy',
};

const WIND = [0, 50, 0, -50];

/**
 * One concert piece and its own little path:
 * listen → learn it four bars at a time → put it together → perform it.
 */
export function PieceScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useFrameSize();
  const { state, reload } = useLocalState();
  const piece = PIECE_BY_ID[route.params.pieceId];
  const stage = STAGES.find((s) => s.id === piece.stage)!;
  const events = useMemo(() => eventsOf(piece), [piece]);
  const steps = useMemo(() => stepsOf(piece), [piece]);
  const pitches = useMemo(() => piecePitches(piece), [piece]);

  const player = useRef<MelodyPlayerHandle>(null);
  const [playingAt, setPlayingAt] = useState(-1);
  const [chartNote, setChartNote] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void reload();
      return () => player.current?.stop();
    }, [reload])
  );

  const done = (s: PieceStep) => (state.attempts[stepKey(piece.id, s.id)]?.tries ?? 0) > 0;
  const current = steps.find((s) => !done(s));
  const perform = state.attempts[stepKey(piece.id, 'perform')];
  const medal = medalFor(perform?.bestMistakes);

  const listen = () => {
    if (playingAt >= 0) {
      player.current?.stop();
      setPlayingAt(-1);
      return;
    }
    setPlayingAt(0);
    player.current?.play(events, piece.tempo);
  };

  const onNote = (i: number) => {
    setPlayingAt(i);
    if (i === -1 && !done(steps[0])) {
      void recordAttempt(stepKey(piece.id, 'listen'), { mistakes: 0 }).then(reload);
    }
  };

  const open = (s: PieceStep) => {
    if (s.kind === 'listen') return listen();
    player.current?.stop();
    navigation.navigate('Practice', { pieceId: piece.id, stepId: s.id });
  };

  const stateOf = (s: PieceStep): NodeState => (done(s) ? 'done' : s === current ? 'current' : 'upcoming');

  return (
    <View style={styles.screen}>
      <MelodyPlayer ref={player} onNote={onNote} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: space(12) }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title={`${stage.emoji} ${stage.title}`}
          onBack={() => navigation.goBack()}
          right={medal ? <Text style={styles.medalSmall}>{MEDAL_EMOJI[medal]}</Text> : undefined}
        />

        {/* Poster. */}
        <View style={styles.poster}>
          <View style={[styles.coverRing, { borderColor: stage.color }]}>
            <SongCover seed={piece.id} title={piece.title} by={piece.composer} size={150} radius={radius.xl} />
          </View>
          <Text style={styles.title}>{piece.title}</Text>
          <Text style={styles.composer}>
            {piece.composer} · {piece.year}
          </Text>
          <View style={styles.chips}>
            <Chip text={'★'.repeat(piece.level) + '☆'.repeat(5 - piece.level)} tint={stage.color} />
            <Chip text={`♩ ${piece.tempo}`} />
            <Chip text={piece.timeSig} />
            <Chip text={`${pitches[0]}–${pitches[pitches.length - 1]}`} />
          </View>
          <View style={[styles.skill, { backgroundColor: `${stage.color}22` }]}>
            <Text style={[styles.skillText, { color: stage.color }]}>🎯 {piece.skill}</Text>
          </View>
        </View>

        {/* Hear it first: Hazel plays it, the staff follows. */}
        <View style={styles.listenCard}>
          <View style={styles.listenRow}>
            <Mascot size={64} mood={playingAt >= 0 ? 'play' : 'point'} />
            <Pressable onPress={listen} style={{ flex: 1 }}>
              {({ pressed }) => (
                <View style={[styles.listenBtn, pressed && styles.listenPressed]}>
                  <Icon name={playingAt >= 0 ? 'target' : 'play'} size={18} color={colors.onAccent} fill={playingAt >= 0 ? undefined : colors.onAccent} weight={2} />
                  <Text style={styles.listenText}>{playingAt >= 0 ? 'STOP' : 'LISTEN'}</Text>
                </View>
              )}
            </Pressable>
          </View>
          <StaffNotation
            notes={events.map((e) => e.pitch)}
            beats={events.map((e) => e.beats)}
            currentIndex={Math.max(0, playingAt)}
            width={width - space(8) - 4}
            height={150}
            playhead={playingAt >= 0}
          />
        </View>

        {/* Notes in the piece: tap for the fingering. */}
        <View>
          <Text style={styles.section}>Notes</Text>
          <View style={styles.notes}>
            {pitches.map((n) => {
              const on = chartNote === n;
              return (
                <Pressable key={n} onPress={() => setChartNote(on ? null : n)} style={[styles.note, on && styles.noteOn]}>
                  <Text style={[styles.noteText, on && { color: colors.onAccent }]}>{FINGERING_BY_NOTE[n]?.label ?? n}</Text>
                </Pressable>
              );
            })}
          </View>
          {chartNote && (
            <View style={styles.chart}>
              <FingeringChart activeKeys={FINGERING_BY_NOTE[chartNote].keys} />
              <Text style={styles.chartCaption}>{FINGERING_BY_NOTE[chartNote].notation}</Text>
            </View>
          )}
        </View>

        {/* The piece's path. */}
        <View>
          <Text style={styles.section}>Your path</Text>
          <View style={styles.path}>
            {steps.map((s, i) => {
              const st = stateOf(s);
              return (
                <View key={s.id} style={[styles.stepSlot, { transform: [{ translateX: WIND[i % WIND.length] }] }]}>
                  <PathNode
                    icon={STEP_ICON[s.kind]}
                    state={st}
                    size={s.kind === 'perform' ? 84 : 66}
                    label={st === 'current' ? (s.kind === 'perform' ? 'GO!' : 'START') : undefined}
                    onPress={() => open(s)}
                  />
                  <Text style={[styles.stepLabel, st === 'upcoming' && { color: colors.textLow }]}>
                    {s.kind === 'perform' && medal ? `${MEDAL_EMOJI[medal]} ${s.title}` : s.title}
                  </Text>
                  {s.tempoScale < 1 && <Text style={styles.stepTempo}>♩ {Math.round(piece.tempo * s.tempoScale)}</Text>}
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Chip({ text, tint }: { text: string; tint?: string }) {
  return (
    <View style={styles.chip}>
      <Text style={[styles.chipText, tint ? { color: tint } : null]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(6) },

  medalSmall: { fontSize: 26 },

  poster: { alignItems: 'center', gap: space(2) },
  coverRing: { padding: 5, borderRadius: radius.xl + 6, borderWidth: 3 },
  title: { fontFamily: DISPLAY, fontSize: 26, lineHeight: 31, fontWeight: '800', color: colors.textHi, textAlign: 'center', marginTop: space(2) },
  composer: { fontSize: 14, fontWeight: '600', color: colors.textLow },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space(2), marginTop: space(1) },
  chip: { paddingHorizontal: space(3), height: 28, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.cardHi },
  chipText: { fontSize: 12, fontWeight: '800', color: colors.textMid },
  skill: { paddingHorizontal: space(4), paddingVertical: space(2), borderRadius: radius.pill, marginTop: space(1) },
  skillText: { fontSize: 14, fontWeight: '800' },

  listenCard: { borderRadius: radius.xl, borderWidth: 2, borderColor: colors.cardHi, padding: space(3), gap: space(2) },
  listenRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  listenBtn: {
    height: 52,
    borderRadius: concentric(radius.xl, 2 + space(3)),
    backgroundColor: colors.accent,
    borderBottomWidth: 5,
    borderBottomColor: colors.accentEdge,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
  },
  listenPressed: { borderBottomWidth: 0, marginTop: 5 },
  listenText: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', letterSpacing: 1, color: colors.onAccent },

  section: { fontFamily: DISPLAY, fontSize: 21, fontWeight: '800', color: colors.textHi, marginBottom: space(3) },
  notes: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  note: { paddingHorizontal: space(3), height: 34, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 2, borderColor: colors.cardTop },
  noteOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  noteText: { fontSize: 13, fontWeight: '800', color: colors.textHi },
  chart: { alignItems: 'center', marginTop: space(4), gap: space(2) },
  chartCaption: { fontSize: 13, fontWeight: '800', color: colors.accent, letterSpacing: 1 },

  path: { alignItems: 'center', gap: space(4) },
  stepSlot: { alignItems: 'center', gap: space(1.5) },
  stepLabel: { fontSize: 13, fontWeight: '800', color: colors.textHi },
  stepTempo: { fontSize: 11, fontWeight: '700', color: colors.textLow, marginTop: -space(1) },
});
