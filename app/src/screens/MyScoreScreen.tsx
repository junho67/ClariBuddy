import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Text, TextInput } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import type { ScoreEvent } from '../data/repertoire';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { useLocalState } from '../storage/useLocalState';
import { deleteScore, saveScore, type ImportedScore } from '../storage/localStore';
import { sectionsOf, scoreRunKey, sectionLabel, practiceParams, type ScoreSection } from '../scores/sections';
import type { AttemptRecord } from '../storage/localStore';
import { shiftPitch } from '../scores/convert';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { SongCover } from '../components/ui/SongCover';
import { Icon } from '../components/ui/Icon';
import { StaffNotation } from '../components/StaffNotation';
import { MelodyPlayer, type MelodyPlayerHandle } from '../components/MelodyPlayer';
import { Stars, starsFor } from './LibraryScreen';
import { useFrameSize } from '../hooks/useFrameSize';
import { colors, radius, concentric, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'MyScore'>;

const DEFAULT_TEMPO = 90;

/**
 * One imported score: listen to it, practice it a section at a time or
 * straight through, and fix any note the import got wrong.
 */
export function MyScoreScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useFrameSize();
  const { state, loaded, reload } = useLocalState();
  const saved = state.scores.find((s) => s.id === route.params.scoreId);

  /** Unsaved edits; null while the score is as stored. */
  const [draft, setDraft] = useState<ImportedScore | null>(null);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState(0);
  const [playingAt, setPlayingAt] = useState(-1);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const player = useRef<MelodyPlayerHandle>(null);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  useEffect(() => () => player.current?.stop(), []);

  const score = draft ?? saved;
  const sections = useMemo(() => (score ? sectionsOf(score) : []), [score]);

  if (!score) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + space(2), paddingHorizontal: space(4) }]}>
        <ScreenHeader title="" onBack={() => navigation.goBack()} />
        {loaded && <Text style={styles.hint}>This score was removed.</Text>}
      </View>
    );
  }

  const noteCount = score.events.filter((e) => e.pitch).length;
  const stars = starsFor(state.progress[score.id]);

  const practice = (section?: ScoreSection) => {
    player.current?.stop();
    navigation.navigate('Practice', practiceParams(score, section));
  };

  const listen = () => {
    if (playingAt >= 0) {
      player.current?.stop();
      setPlayingAt(-1);
      return;
    }
    player.current?.play(score.events, score.tempo ?? DEFAULT_TEMPO);
  };

  const edit = (change: (e: ScoreEvent) => ScoreEvent) => {
    const events = score.events.map((e, i) => (i === selected ? change(e) : e));
    setDraft({ ...score, events });
  };

  const saveDraft = async () => {
    if (!draft) return;
    await saveScore({ ...draft, title: draft.title.trim() || saved?.title || 'My score' });
    setDraft(null);
    setEditing(false);
    void reload();
  };

  const current = score.events[selected];

  return (
    <View style={styles.container}>
      <MelodyPlayer ref={player} onNote={setPlayingAt} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: space(16) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title=""
          onBack={() => navigation.goBack()}
          right={
            <Pressable onPress={() => setEditing((v) => !v)} hitSlop={10} style={styles.headBtn} accessibilityLabel="Edit notes">
              <Text style={styles.headBtnText}>{editing ? 'Done' : 'Edit'}</Text>
            </Pressable>
          }
        />

        <View style={styles.hero}>
          <SongCover seed={score.id} title={score.title} by={score.composer ?? undefined} size={140} radius={radius.xl} />
          {editing ? (
            <TextInput
              value={score.title}
              onChangeText={(t) => setDraft({ ...score, title: t })}
              style={[styles.title, styles.titleInput]}
            />
          ) : (
            <Text style={styles.title}>{score.title}</Text>
          )}
          <Text style={styles.origin}>
            {score.composer ? `${score.composer} · ` : ''}
            {noteCount} notes
          </Text>
          <Stars n={stars} size={20} />
        </View>

        <View style={styles.staff}>
          <StaffNotation
            notes={score.events.map((e) => e.pitch)}
            beats={score.events.map((e) => e.beats)}
            currentIndex={editing ? selected : Math.max(0, playingAt)}
            width={Math.min(width - space(8), 560)}
            playhead={editing || playingAt >= 0}
          />
        </View>

        {editing ? (
          <View style={{ gap: space(3) }}>
            <View style={styles.stepper}>
              <Pressable onPress={() => setSelected((i) => Math.max(0, i - 1))} style={styles.stepBtn} hitSlop={6}>
                <Text style={styles.stepText}>‹</Text>
              </Pressable>
              <View style={{ alignItems: 'center', flex: 1 }}>
                <Text style={styles.selNote}>
                  {current?.pitch ? FINGERING_BY_NOTE[current.pitch]?.label ?? current.pitch : 'Rest'}
                </Text>
                <Text style={styles.hint}>
                  {selected + 1} / {score.events.length} · bar {(current?.bar ?? 0) + 1}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelected((i) => Math.min(score.events.length - 1, i + 1))}
                style={styles.stepBtn}
                hitSlop={6}
              >
                <Text style={styles.stepText}>›</Text>
              </Pressable>
            </View>
            {current?.pitch ? (
              <View style={styles.tools}>
                <Tool label="−1" onPress={() => edit((e) => ({ ...e, pitch: shiftPitch(e.pitch!, -1) }))} />
                <Tool label="+1" onPress={() => edit((e) => ({ ...e, pitch: shiftPitch(e.pitch!, 1) }))} />
                <Tool label="8va ↓" onPress={() => edit((e) => ({ ...e, pitch: shiftPitch(e.pitch!, -12) }))} />
                <Tool label="8va ↑" onPress={() => edit((e) => ({ ...e, pitch: shiftPitch(e.pitch!, 12) }))} />
                <Tool label="Rest" onPress={() => edit((e) => ({ ...e, pitch: null }))} />
              </View>
            ) : (
              <View style={styles.tools}>
                <Tool label="Make a note" onPress={() => edit((e) => ({ ...e, pitch: lastPitchBefore(score.events, selected) }))} />
              </View>
            )}
            {draft && <PrimaryButton label="Save changes" onPress={() => void saveDraft()} />}
            {draft && <PrimaryButton label="Discard changes" variant="ghost" onPress={() => setDraft(null)} />}
            {!draft && (
              <Pressable onPress={() => (confirmDelete ? void deleteScore(score.id).then(() => navigation.goBack()) : setConfirmDelete(true))}>
                <Text style={styles.delete}>{confirmDelete ? 'Tap again to delete this score' : 'Delete score'}</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <>
            <View style={styles.row2}>
              <PrimaryButton label={playingAt >= 0 ? '■  Stop' : '♪  Listen'} variant="ghost" onPress={listen} style={{ flex: 1 }} />
              <PrimaryButton label="▶  Play it all" onPress={() => practice()} style={{ flex: 1 }} />
            </View>

            {sections.length > 1 && (
              <Parts
                sections={sections}
                records={sections.map((sec) => state.attempts[scoreRunKey(score.id, sec.index)])}
                onOpen={practice}
              />
            )}

            <Text style={styles.source} numberOfLines={1}>
              From {score.sourceFile}
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

/**
 * The score's sections as a compact grid: one tile per part, a progress bar
 * over them, and the next unfinished part pulled out as the obvious next step.
 */
function Parts({
  sections,
  records,
  onOpen,
}: {
  sections: ScoreSection[];
  records: (AttemptRecord | undefined)[];
  onOpen: (s: ScoreSection) => void;
}) {
  const doneCount = records.filter(Boolean).length;
  const nextAt = records.findIndex((r) => !r);
  const next = nextAt >= 0 ? sections[nextAt] : null;

  return (
    <View style={styles.parts}>
      <View style={styles.partsHead}>
        <Text style={styles.section}>Learn it in parts</Text>
        <Text style={styles.partsCount}>
          {doneCount}/{sections.length}
        </Text>
      </View>
      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${(doneCount / sections.length) * 100}%` }]} />
      </View>

      {next ? (
        <Pressable onPress={() => onOpen(next)}>
          {({ pressed }) => (
            <View style={[styles.nextCard, pressed && styles.nextPressed]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.nextEyebrow}>UP NEXT · PART {nextAt + 1}</Text>
                <Text style={styles.nextTitle}>{sectionLabel(next)}</Text>
              </View>
              <View style={styles.nextGo}>
                <Icon name="play" size={18} color={colors.accent} fill={colors.accent} weight={1.5} />
              </View>
            </View>
          )}
        </Pressable>
      ) : (
        <View style={[styles.nextCard, styles.allDone]}>
          <Text style={styles.allDoneText}>Every part done 🎉 Try “Play it all”!</Text>
        </View>
      )}

      <View style={styles.grid}>
        {sections.map((sec, i) => {
          const rec = records[i];
          const isNext = i === nextAt;
          return (
            <Pressable
              key={sec.index}
              onPress={() => onOpen(sec)}
              style={({ pressed }) => [
                styles.tile,
                rec && styles.tileDone,
                isNext && styles.tileNext,
                pressed && { opacity: 0.7 },
              ]}
              accessibilityLabel={`Part ${i + 1}, ${sectionLabel(sec)}${rec ? ', done' : ''}`}
            >
              {rec ? (
                <Icon name="check" size={18} color={colors.onAccent} weight={3} />
              ) : (
                <Text style={[styles.tileNum, isNext && { color: colors.accent }]}>{i + 1}</Text>
              )}
              {rec?.clean ? <Text style={styles.tileStar}>⭐</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A rest turned back into a note starts on the pitch before it. */
function lastPitchBefore(events: ScoreEvent[], i: number): string {
  for (let j = i - 1; j >= 0; j--) if (events[j].pitch) return events[j].pitch!;
  return events.find((e) => e.pitch)?.pitch ?? 'C4';
}

function Tool({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.tool, pressed && { backgroundColor: colors.cardTop }]}>
      <Text style={styles.toolText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(5) },
  headBtn: { height: 36, paddingHorizontal: space(3), borderRadius: 18, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  headBtnText: { fontSize: 14, fontWeight: '800', color: colors.textHi },
  hero: { alignItems: 'center', gap: space(2) },
  title: { fontFamily: DISPLAY, fontSize: 26, fontWeight: '800', color: colors.textHi, textAlign: 'center' },
  titleInput: { alignSelf: 'stretch', borderBottomWidth: 2, borderBottomColor: colors.cardHi, paddingVertical: space(1) },
  origin: { fontSize: 14, fontWeight: '600', color: colors.textMid },
  staff: { alignItems: 'center', borderRadius: radius.xl, backgroundColor: colors.card, paddingVertical: space(2), overflow: 'hidden' },
  row2: { flexDirection: 'row', gap: space(3) },
  section: { fontFamily: DISPLAY, fontSize: 21, fontWeight: '800', color: colors.textHi },
  parts: { gap: space(3), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card },
  partsHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  partsCount: { fontSize: 15, fontWeight: '800', color: colors.textMid },
  bar: { height: 6, borderRadius: radius.pill, backgroundColor: colors.cardTop, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.success },
  nextCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(3),
    borderRadius: concentric(radius.xl, space(4)),
    backgroundColor: colors.accentSoft,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  nextPressed: { opacity: 0.8 },
  nextEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1, color: colors.accent },
  nextTitle: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.textHi },
  nextGo: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  allDone: { backgroundColor: colors.successSoft, borderColor: colors.success, justifyContent: 'center' },
  allDoneText: { fontSize: 14, fontWeight: '800', color: colors.success },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  tile: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.cardHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileDone: { backgroundColor: colors.success },
  tileNext: { backgroundColor: colors.bg, borderWidth: 2, borderColor: colors.accent },
  tileNum: { fontSize: 15, fontWeight: '800', color: colors.textMid },
  tileStar: { position: 'absolute', top: -6, right: -6, fontSize: 12 },
  hint: { fontSize: 13, color: colors.textLow, fontWeight: '600' },
  source: { fontSize: 12, color: colors.textLow, textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  stepBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 28, lineHeight: 30, color: colors.textHi, fontWeight: '600', marginTop: -3 },
  selNote: { fontFamily: DISPLAY, fontSize: 24, fontWeight: '800', color: colors.accent },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2), justifyContent: 'center' },
  tool: { minWidth: 64, height: 44, paddingHorizontal: space(3), borderRadius: radius.lg, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  toolText: { fontSize: 15, fontWeight: '800', color: colors.textHi },
  delete: { fontSize: 14, fontWeight: '700', color: colors.danger, textAlign: 'center', paddingVertical: space(2) },
});
