import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { findLesson } from '../data/courses';
import { CHECKPOINT_BY_ID, LEVEL_LABEL, nextOnPath } from '../data/curriculum';
import { FREE_PER_TIER } from '../data/catalog';
import { openItem } from '../navigation/openItem';
import { PIECE_BY_ID, stepsOf, medalFor, MEDAL_EMOJI } from '../data/repertoire';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { SONG_BY_ID } from '../data/library';
import { noteLabel } from '../data/unlocks';
import { sectionsOf, practiceParams } from '../scores/sections';
import { useLocalState } from '../storage/useLocalState';
import { currentStreak, xpEarnedToday, XP_CLEAN_BONUS, XP_PER_RUN } from '../storage/localStore';
import { FingeringChart } from '../components/FingeringChart';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { SongCover } from '../components/ui/SongCover';
import { Icon, type IconName } from '../components/ui/Icon';
import { Mascot, MASCOT_NAME } from '../components/Mascot';
import { OUTFIT_STEPS } from '../components/hazel/outfit';
import { DEFAULT_REMINDER, enableReminders, remindersSupported } from '../notifications/reminders';
import { markReminderAsked } from '../storage/localStore';
import { colors, radius, concentric, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Result'>;

function formatElapsed(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * The finish line.
 *
 * A celebration, not a report: a big badge, three numbers in coloured tiles,
 * the streak, and whatever this run unlocked. The one sentence on screen is
 * the headline.
 */
export function ResultScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { state, loaded, reload } = useLocalState();
  /** Offered once, after the first finished run: the moment it's most welcome. */
  const offerReminder = loaded && remindersSupported() && !state.reminderAsked;
  const [reminderNote, setReminderNote] = React.useState<string | null>(null);
  const {
    lessonId,
    totalCount,
    mistakeCount,
    elapsedMs,
    newNotes = [],
    newSongs = [],
    newOutfit,
    newLevel,
    pieceId,
    stepId,
    scoreId,
    scoreSection,
  } = route.params;
  const gift = newOutfit !== undefined ? OUTFIT_STEPS[newOutfit] : undefined;
  // After a course lesson or check-in, Continue goes to the next step on the
  // path, which is the only one that is open. (Songs and drills go home.)
  const onPath = !pieceId && !scoreId && (!!findLesson(lessonId) || !!CHECKPOINT_BY_ID[lessonId]);
  const nextId = onPath && loaded && !newLevel ? nextOnPath(state.level ?? 'beginner', state.attempts) : null;

  // Concert pieces: go on to the piece's next step, and a performance earns a medal.
  const piece = pieceId ? PIECE_BY_ID[pieceId] : undefined;
  const steps = piece ? stepsOf(piece) : [];
  const stepAt = steps.findIndex((s) => s.id === stepId);
  const nextStep = stepAt >= 0 ? steps[stepAt + 1] : undefined;
  const medal = piece && stepId === 'perform' ? medalFor(mistakeCount) : null;

  // Imported scores: play the same part again, or go on to the next one.
  const score = scoreId ? state.scores.find((s) => s.id === scoreId) : undefined;
  const scoreSections = score ? sectionsOf(score) : [];
  const partAt = scoreSections.findIndex((s) => s.index === scoreSection);
  const thisPart = partAt >= 0 ? scoreSections[partAt] : undefined;
  const nextPart = partAt >= 0 ? scoreSections[partAt + 1] : undefined;

  const accuracy = Math.max(0, Math.round((1 - mistakeCount / (totalCount + mistakeCount)) * 100));
  const xp = XP_PER_RUN + (mistakeCount === 0 ? XP_CLEAN_BONUS : 0);
  const songs = newSongs.map((id) => SONG_BY_ID[id]).filter(Boolean);
  const streak = currentStreak(state);
  const goalMet = xpEarnedToday(state) >= state.dailyGoal;

 const headline = newLevel
    ? `You reached ${LEVEL_LABEL[newLevel]}!`
    : medal
    ? `${MEDAL_EMOJI[medal]} ${medal[0].toUpperCase()}${medal.slice(1)}!`
    : thisPart
      ? nextPart
        ? `Part ${partAt + 1} done!`
        : 'Last part done!'
      : piece
        ? stepAt === steps.length - 2
          ? 'Ready to perform!'
          : 'Section done!'
        : newNotes.length > 0
          ? `You learned ${newNotes.map(noteLabel).join(' & ')}!`
          : mistakeCount === 0
            ? 'Perfect run!'
            : scoreId
              ? 'Nice playing!'
              : 'Lesson complete!';

  // The badge pops in.
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 70, useNativeDriver: true }).start();
  }, [pop]);
  const wiggle = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(wiggle, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(wiggle, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [wiggle]);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(10) }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[styles.stage, { transform: [{ scale: pop }] }]}>
          <View style={styles.spot} />
          <Animated.View
            style={[
              styles.sparkle,
              { transform: [{ rotate: wiggle.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '12deg'] }) }] },
            ]}
          >
            <Icon name={mistakeCount === 0 ? 'trophy' : 'spark'} size={30} color={colors.accent} weight={2.2} />
          </Animated.View>
          <Mascot size={190} mood={mistakeCount === 0 || gift ? 'cheer' : 'wave'} />
        </Animated.View>

        <Text style={styles.headline}>{headline}</Text>

        {newLevel && (
          <View style={[styles.gift, styles.levelUp]}>
            <Icon name="crown" size={26} color={colors.onAccent} weight={2.2} />
            <Text style={[styles.giftText, { color: colors.onAccent }]}>
              {FREE_PER_TIER} {LEVEL_LABEL[newLevel]} songs just opened
            </Text>
          </View>
        )}

        {gift && (
          <View style={styles.gift}>
            <Text style={styles.giftEmoji}>🎁</Text>
            <Text style={styles.giftText}>New outfit for {MASCOT_NAME}!</Text>
          </View>
        )}

        <View style={styles.tiles}>
          <Tile label="XP" value={`+${xp}`} icon="bolt" color={colors.accent} />
          <Tile label="Hits" value={`${accuracy}%`} icon="target" color={colors.success} />
          <Tile label="Time" value={formatElapsed(elapsedMs)} icon="clef" color="#7CC4FF" />
        </View>

        {streak > 0 && (
          <View style={styles.streak}>
            <Icon name="flame" size={30} color={colors.streak} fill={colors.streak} weight={2} />
            <Text style={styles.streakText}>
              {streak}
              {goalMet ? '  ✅' : ''}
            </Text>
          </View>
        )}

        {newNotes.length > 0 && (
          <View style={styles.charts}>
            {newNotes.slice(0, 3).map((n) => {
              const f = FINGERING_BY_NOTE[n];
              if (!f) return null;
              return (
                <View key={n} style={styles.chartCell}>
                  <Text style={styles.chartNote}>{f.label}</Text>
                  <FingeringChart activeKeys={f.keys} />
                </View>
              );
            })}
          </View>
        )}

        {(offerReminder || reminderNote) && (
          <View style={styles.remind}>
            <Text style={styles.remindTitle}>🔔 Want Hazel to remind you?</Text>
            {reminderNote ? (
              <Text style={styles.remindBody}>{reminderNote}</Text>
            ) : (
              <>
                <Text style={styles.remindBody}>One nudge a day at 7 PM, skipped on days you've already played.</Text>
                <View style={styles.remindRow}>
                  <Pressable
                    style={[styles.remindBtn, styles.remindYes]}
                    onPress={() =>
                      void enableReminders(DEFAULT_REMINDER.hour, DEFAULT_REMINDER.minute).then((ok) => {
                        setReminderNote(ok ? 'Done! Change the time any time in Stats → Settings.' : 'No problem. You can turn it on later in Settings.');
                        void reload();
                      })
                    }
                  >
                    <Text style={styles.remindYesText}>Remind me</Text>
                  </Pressable>
                  <Pressable style={styles.remindBtn} onPress={() => void markReminderAsked().then(reload)}>
                    <Text style={styles.remindNoText}>Not now</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        )}

        {songs.length > 0 && (
          <View style={styles.unlocked}>
            <Text style={styles.unlockedTitle}>New songs 🎵</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.songRow}>
              {songs.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => navigation.replace('SongDetail', { songId: s.id })}
                  style={styles.song}
                >
                  <SongCover seed={s.id} title={s.title} by={s.origin} size={104} radius={radius.lg} />
                  <Text style={styles.songTitle} numberOfLines={1}>
                    {s.title}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}
      </ScrollView>

      {scoreId ? (
        <View style={[styles.footer, styles.footerRow, { paddingBottom: insets.bottom + space(4) }]}>
          <PrimaryButton
            label="Restart"
            variant="ghost"
            style={{ flex: 1 }}
            disabled={!score}
            onPress={() => score && navigation.replace('Practice', practiceParams(score, thisPart))}
          />
          <PrimaryButton
            label="Continue"
            style={{ flex: 1 }}
            onPress={() => {
              // The next part, or back to the score once there isn't one.
              if (score && nextPart) navigation.replace('Practice', practiceParams(score, nextPart));
              else navigation.goBack();
            }}
          />
        </View>
      ) : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
          <PrimaryButton
            label={piece && nextStep ? `Next: ${nextStep.title}` : 'Continue'}
            onPress={() => {
              if (piece) {
                if (nextStep) navigation.replace('Practice', { pieceId: piece.id, stepId: nextStep.id });
                else navigation.replace('Piece', { pieceId: piece.id });
              } else if (nextId) openItem(navigation, { kind: CHECKPOINT_BY_ID[nextId] ? 'checkpoint' : 'lesson', refId: nextId }, 'replace');
              else navigation.popToTop();
            }}
          />
          <Pressable onPress={() => navigation.popToTop()} style={styles.ghost} hitSlop={6}>
            <Text style={styles.ghostText}>Home</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Tile({ label, value, icon, color }: { label: string; value: string; icon: IconName; color: string }) {
  return (
    <View style={[styles.tile, { borderColor: color, backgroundColor: color }]}>
      <Text style={styles.tileLabel}>{label.toUpperCase()}</Text>
      <View style={styles.tileBody}>
        <Icon name={icon} size={18} color={color} fill={icon === 'bolt' ? color : undefined} weight={2.2} />
        <Text style={[styles.tileValue, { color }]}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  levelUp: { backgroundColor: colors.accent, borderColor: colors.accentEdge },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(5), paddingBottom: space(8), alignItems: 'center', gap: space(6) },

  stage: { alignItems: 'center', justifyContent: 'center', width: 230, height: 220 },
  spot: { position: 'absolute', width: 210, height: 210, borderRadius: 105, backgroundColor: colors.accentSoft },
  sparkle: { position: 'absolute', top: 6, right: 6 },
  headline: {
    fontFamily: DISPLAY,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    color: colors.accent,
    textAlign: 'center',
  },

  tiles: { flexDirection: 'row', gap: space(3), alignSelf: 'stretch' },
  tile: { flex: 1, borderWidth: 2, borderRadius: radius.lg, overflow: 'hidden' },
  tileLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.onAccent,
    textAlign: 'center',
    paddingVertical: space(1),
  },
  tileBody: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(1.5),
    paddingVertical: space(3),
    backgroundColor: colors.bg,
    borderBottomLeftRadius: radius.lg - 2,
    borderBottomRightRadius: radius.lg - 2,
  },
  tileValue: { fontFamily: DISPLAY, fontSize: 20, fontWeight: '800' },

  streak: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  gift: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    alignSelf: 'stretch',
    padding: space(4),
    borderRadius: radius.xl,
    backgroundColor: colors.accentSoft,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  giftEmoji: { fontSize: 28 },
  giftText: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '800', color: colors.accent },
  streakText: { fontFamily: DISPLAY, fontSize: 20, fontWeight: '800', color: colors.streak },

  charts: { flexDirection: 'row', gap: space(5) },
  chartCell: { alignItems: 'center', gap: space(2) },
  chartNote: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.accent },

  unlocked: { alignSelf: 'stretch', gap: space(3) },
  unlockedTitle: { fontFamily: DISPLAY, fontSize: 19, fontWeight: '800', color: colors.textHi, textAlign: 'center' },
  songRow: { gap: space(3), paddingHorizontal: space(1) },
  song: { width: 104, gap: space(2) },
  songTitle: { fontSize: 13, fontWeight: '600', color: colors.textHi },

  footer: {
    paddingHorizontal: space(5),
    paddingTop: space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineHi,
    gap: space(1),
  },
  footerRow: { flexDirection: 'row', gap: space(3) },
  remind: { alignSelf: 'stretch', gap: space(2), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.lineHi },
  remindTitle: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', color: colors.textHi },
  remindBody: { fontSize: 14, lineHeight: 20, color: colors.textMid },
  remindRow: { flexDirection: 'row', gap: space(2), marginTop: space(1) },
  remindBtn: { flex: 1, height: 42, borderRadius: concentric(radius.xl, 1 + space(4)), alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cardHi },
  remindYes: { backgroundColor: colors.accent },
  remindYesText: { fontSize: 15, fontWeight: '800', color: colors.onAccent },
  remindNoText: { fontSize: 15, fontWeight: '700', color: colors.textMid },
  ghost: { height: 44, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 15, fontWeight: '700', color: colors.textMid },
});
