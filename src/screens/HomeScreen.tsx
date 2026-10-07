import React, { useCallback, useMemo } from 'react';
import { Image, ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { openItem } from '../navigation/openItem';
import { useLocalState } from '../storage/useLocalState';
import { refreshReminders } from '../notifications/reminders';
import {
  currentStreak,
  markSeen,
  setHomeMode,
  practicedToday,
  streakDays,
  todayKey,
  xpEarnedToday,
  XP_CLEAN_BONUS,
  XP_PER_RUN,
} from '../storage/localStore';
import { UNITS, CHECKPOINT_BY_ID, skillOfLesson } from '../data/curriculum';
import { findLesson } from '../data/courses';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { GUIDES } from '../data/courseContent';
import { SONG_BY_ID } from '../data/library';
import { Icon, type IconName } from '../components/ui/Icon';
import { DOMAIN_ICON, UNIT_COLORS } from '../data/domainStyle';
import { PathNode, StreakFlame, UnitBanner, XpBadge, type NodeState } from '../components/ui/game';
import { Meter } from '../components/ui/study';
import { Mascot, MascotSays, MASCOT_NAME, type MascotMood } from '../components/Mascot';
import { Tour, type TourStep } from '../components/Tour';
import { ConcertPath } from '../components/ConcertPath';
import { usePresence } from '../online/presence';
import { hazelSvg } from '../components/hazel/hazelSvg';
import { SvgXml } from 'react-native-svg';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;



/** Sideways offsets that make the path wind like a trail. */
const WIND = [0, 46, 70, 46, 0, -46, -70, -46];

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const TOOLS: { label: string; icon: IconName; go: (nav: Nav) => void }[] = [
  { label: 'Fingers', icon: 'hand', go: (n) => n.navigate('InstrumentCourse') },
  { label: 'Tempo', icon: 'clef', go: (n) => n.navigate('Metronome') },
  { label: 'Long tone', icon: 'breath', go: (n) => n.navigate('LongTone') },
  { label: 'Build', icon: 'clarinet', go: (n) => n.navigate('Assembly') },
  { label: 'Coach', icon: 'spark', go: (n) => n.navigate('Coach') },
];

const TOUR: TourStep[] = [
  {
    title: `Hi, I'm ${MASCOT_NAME}!`,
    body: 'Your clarinet buddy 🐿️',
    mood: 'wave',
  },
  {
    title: 'Tap START',
    body: 'One tiny lesson at a time.',
    mood: 'point',
  },
  {
    title: 'Follow the path',
    body: 'Finish units, I get new outfits 🎀',
    mood: 'think',
  },
  {
    title: 'Keep your streak 🔥',
    body: 'A little every day.',
    mood: 'cheer',
  },
];

const TOUR_KEY = 'tour:home';

const GUIDE_ICON: Record<string, IconName> = {
  embouchure: 'breath',
  assembly: 'clarinet',
  holding: 'hand',
  'practice-method': 'calendar',
  accidentals: 'note',
};
const GUIDE_COLORS = ['#FFB86B', '#7CC4FF', '#C9A7FF', '#6EE7B7', '#FF8FA3'];

interface Node {
  key: string;
  kind: 'lesson' | 'checkpoint';
  icon: IconName;
}


/**
 * Home: where you are, what's next, and the path ahead.
 *
 * Top to bottom it tells a short story — a hello, the one lesson to do now and
 * what it's about, how today and the week are going — and only then the full
 * path. A first visit gets a short walkthrough from Hazel.
 */
export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const { state, loaded, reload } = useLocalState();

  useFocusEffect(
    useCallback(() => {
      void reload();
      // Back from practising: today no longer needs a reminder.
      void refreshReminders();
    }, [reload])
  );

  const doneKeys = useMemo(
    () => new Set(Object.keys(state.attempts).filter((k) => state.attempts[k].tries > 0)),
    [state.attempts]
  );

  const units = useMemo(
    () =>
      UNITS.map((u) => ({
        unit: u,
        nodes: [
          ...u.lessons.map<Node>((l) => ({
            key: l.id,
            kind: 'lesson',
            icon: SONG_BY_ID[l.id] ? 'play' : DOMAIN_ICON[skillOfLesson(l.id)?.domain ?? 'fingering'],
          })),
          ...(u.checkpoint ? [{ key: u.checkpoint.id, kind: 'checkpoint' as const, icon: 'trophy' as IconName }] : []),
        ],
      })),
    []
  );

  // The one thing to do next, and where it sits.
  const next = useMemo(() => {
    for (let ui = 0; ui < units.length; ui++) {
      const { unit, nodes } = units[ui];
      const i = nodes.findIndex((n) => !doneKeys.has(n.key));
      if (i >= 0) return { node: nodes[i], unit, unitIndex: ui, indexInUnit: i, unitSize: nodes.length };
    }
    return null;
  }, [units, doneKeys]);

  const nextInfo = useMemo(() => {
    if (!next) return null;
    const lesson = next.node.kind === 'lesson' ? findLesson(next.node.key) : undefined;
    const cp = next.node.kind === 'checkpoint' ? CHECKPOINT_BY_ID[next.node.key] : undefined;
    const notes = lesson?.notes ?? cp?.notes ?? [];
    const distinct = [...new Set(notes)].map((n) => FINGERING_BY_NOTE[n]?.label ?? n);
    return {
      title: lesson?.title ?? cp?.title ?? '',
      notes: distinct,
      minutes: Math.max(1, Math.round((notes.length * 3) / 60)),
      isCheck: !!cp,
    };
  }, [next]);

  const streak = currentStreak(state);
  const lit = practicedToday(state);
  const xpToday = xpEarnedToday(state);
  const goal = state.dailyGoal;
  const goalMet = xpToday >= goal;
  const firstTime = state.xp === 0 && doneKeys.size === 0;

  const played = useMemo(() => new Set(streakDays(state)), [state]);
  const today = todayKey();
  const week = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    return WEEK.map((label, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { label, key, done: played.has(key), isToday: key === today };
    });
  }, [played, today]);

  // What Hazel says, depending on how the day is going.
  const hazelLine = !next
    ? 'Course done! 🎶'
    : firstTime
      ? 'First note time!'
      : goalMet
        ? 'Goal done! 🎉'
        : !lit && streak > 0
          ? `Save your ${streak}🔥!`
          : nextInfo?.isCheck
            ? 'Check-in time!'
            : "Let's play!";

  const hazelMood: MascotMood = !next || goalMet
    ? 'cheer'
    : firstTime
      ? 'wave'
      : !lit && streak > 0
        ? 'wow'
        : nextInfo?.isCheck
          ? 'think'
          : 'point';

  const nodeState = (key: string): NodeState =>
    doneKeys.has(key) ? 'done' : key === next?.node.key ? 'current' : 'upcoming';

  const room = usePresence();
  const others = room.players.filter((p) => p.id !== room.me?.id);
  const playingNow = room.players.filter((p) => p.state === 'practicing').length;

  const mode = state.homeMode ?? (state.level === 'experienced' ? 'concert' : 'course');
  const switchMode = (m: 'course' | 'concert') => void setHomeMode(m).then(reload);

  const start = () => (next ? openItem(nav, { kind: next.node.kind, refId: next.node.key }) : nav.navigate('Library'));

  return (
    <View style={styles.screen}>
      {/* Always-visible game bar. */}
      <View style={[styles.topBar, { paddingTop: insets.top + space(2) }]}>
        <View style={styles.brand}>
          <View style={styles.brandMark}>
            <Image source={require('../../assets/mascot/squirrel.png')} style={styles.brandImg} resizeMode="contain" />
          </View>
          <Text style={styles.brandText}>ClariBuddy</Text>
        </View>
        <View style={styles.topStats}>
          <StreakFlame count={streak} lit={lit} />
          <Pressable onPress={() => nav.navigate('Shop')} hitSlop={8} accessibilityLabel="Open Hazel's closet">
            <XpBadge xp={state.xp} ready={loaded} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Beginner course or concert repertoire. */}
        <View style={styles.modes}>
          {([
            ['course', '📚 Course'],
            ['concert', '🎭 Concert'],
          ] as const).map(([m, label]) => (
            <Pressable key={m} onPress={() => switchMode(m)} style={[styles.mode, mode === m && styles.modeOn]}>
              <Text style={[styles.modeText, mode === m && styles.modeTextOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {/* The practice room: who else is playing right now. */}
        <Pressable onPress={() => nav.navigate('PracticeRoom')}>
          {({ pressed }) => (
            <View style={[styles.roomCard, pressed && styles.roomPressed]}>
              <View style={styles.roomFaces}>
                {(others.length ? others : []).slice(0, 5).map((p, i) => (
                  <View key={p.id} style={[styles.roomFace, { marginLeft: i ? -14 : 0 }]}>
                    <SvgXml xml={hazelSvg({ fur: p.fur, pose: p.state === 'practicing' ? 'play' : 'stand' })} width={34} height={37} />
                  </View>
                ))}
                {others.length === 0 && <Text style={styles.roomEmoji}>🏫</Text>}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.roomTitle}>Practice Room</Text>
                <Text style={styles.roomMeta}>
                  {!room.connected ? 'Offline' : playingNow ? `🎵 ${playingNow} practicing now` : `${room.players.length} here`}
                </Text>
              </View>
              {room.connected && <View style={styles.liveDot} />}
              <Icon name="chevron" size={18} color={colors.textMid} weight={2} />
            </View>
          )}
        </Pressable>

        {mode === 'course' && (<>
        {/* Up next: the one thing to do now, with Hazel. */}
        <View style={styles.upNext}>
          <MascotSays message={hazelLine} mood={hazelMood} size={96} />

          {next && nextInfo ? (
            <>
              <View style={styles.lessonCard}>
                <View style={styles.lessonTop}>
                  <Text style={styles.lessonKicker}>
                    UNIT {next.unitIndex + 1} · {next.indexInUnit + 1}/{next.unitSize}
                  </Text>
                  <Text style={styles.lessonTitle}>{nextInfo.title}</Text>
                </View>
                <View style={styles.chips}>
                  <Chip icon="clef" text={`${nextInfo.minutes} min`} />
                  <Chip icon="bolt" text={`+${XP_PER_RUN}–${XP_PER_RUN + XP_CLEAN_BONUS} XP`} />
                  {nextInfo.notes.slice(0, 4).map((n) => (
                    <View key={n} style={styles.notePill}>
                      <Text style={styles.notePillText}>{n}</Text>
                    </View>
                  ))}
                </View>
              </View>
              <Pressable onPress={start}>
                {({ pressed }) => (
                  <View style={[styles.startBtn, pressed && styles.startBtnPressed]}>
                    <Text style={styles.startText}>START</Text>
                  </View>
                )}
              </Pressable>
            </>
          ) : (
            <Pressable onPress={start}>
              {({ pressed }) => (
                <View style={[styles.startBtn, pressed && styles.startBtnPressed]}>
                  <Text style={styles.startText}>PLAY SONGS</Text>
                </View>
              )}
            </Pressable>
          )}
        </View>

        </>)}

        {/* Today + this week. */}
        {!firstTime && (
          <View style={styles.statRow}>
            <View style={styles.statCard}>
              <View style={styles.statHead}>
                <Icon name="flame" size={20} color={lit ? colors.streak : colors.textLow} fill={lit ? colors.streak : undefined} weight={2} />
                <Text style={[styles.statBig, { color: lit ? colors.streak : colors.textHi }]}>{streak}</Text>
              </View>
              <View style={styles.weekRow}>
                {week.map((d) => (
                  <View key={d.key} style={styles.weekCell}>
                    <View
                      style={[
                        styles.weekDot,
                        d.done && { backgroundColor: colors.streak },
                        d.isToday && !d.done && styles.weekDotToday,
                      ]}
                    >
                      {d.done && <Icon name="check" size={10} color={colors.onAccent} weight={3} />}
                    </View>
                    <Text style={[styles.weekLabel, d.isToday && { color: colors.textHi }]}>{d.label}</Text>
                  </View>
                ))}
              </View>
            </View>
            <View style={styles.statCard}>
              <View style={styles.statHead}>
                <Icon name="bolt" size={20} color={colors.accent} fill={colors.accent} weight={1.6} />
                <Text style={[styles.statBig, { color: goalMet ? colors.success : colors.textHi }]}>
                  {Math.min(xpToday, goal)}
                </Text>
                <Text style={styles.statSmall}>/ {goal} XP</Text>
              </View>
              <Meter value={xpToday / goal} height={10} tint={goalMet ? colors.success : colors.accent} />
            </View>
          </View>
        )}

        {mode === 'course' && (<>
        {/* The path. */}

        {units.map(({ unit, nodes }, ui) => (
          <View key={unit.id} style={styles.unitBlock}>
            <UnitBanner
              index={ui + 1}
              title={unit.title}
              color={UNIT_COLORS[ui % UNIT_COLORS.length]}
              onPress={() => nav.navigate('Syllabus')}
            />
            <View style={styles.path}>
              {nodes.map((n, i) => {
                const st = nodeState(n.key);
                const offset = WIND[i % WIND.length];
                return (
                  <View key={n.key} style={[styles.nodeSlot, { transform: [{ translateX: offset }] }]}>
                    <PathNode
                      icon={n.icon}
                      state={st}
                      size={n.kind === 'checkpoint' ? 80 : 70}
                      label={st === 'current' ? 'START' : undefined}
                      onPress={() => openItem(nav, { kind: n.kind, refId: n.key })}
                    />
                    {/* Hazel waits beside the lesson you're on, on the roomier side. */}
                    {st === 'current' && (
                      <Mascot
                        size={84}
                        mood="point"
                        flip={offset < 0}
                        style={[styles.pathHazel, offset < 0 ? { left: 92 } : { right: 92 }]}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        </>)}

        {/* Concert mode: the repertoire path, after today's streak and goal. */}
        {mode === 'concert' && <ConcertPath state={state} onOpen={(p) => nav.navigate('Piece', { pieceId: p.id })} />}

        {/* Short guides, as cards. */}
        <View>
          <Text style={styles.sectionTitle}>Guides</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.guides} style={styles.bleed}>
            {GUIDES.map((g, i) => {
              const read = !!state.marks?.[`guide:${g.id}`];
              const tint = GUIDE_COLORS[i % GUIDE_COLORS.length];
              return (
                <Pressable key={g.id} onPress={() => nav.navigate('Guide', { guideId: g.id })}>
                  {({ pressed }) => (
                    <View style={[styles.guide, { borderColor: tint }, pressed && styles.guidePressed]}>
                      <View style={[styles.guideIcon, { backgroundColor: tint }]}>
                        <Icon name={GUIDE_ICON[g.id] ?? 'note'} size={22} color={colors.onAccent} weight={2} />
                      </View>
                      <Text style={styles.guideTitle} numberOfLines={2}>
                        {g.title}
                      </Text>
                      <Text style={[styles.guideMeta, read && { color: colors.success }]}>
                        {read ? '✓' : `${g.minutes}′`}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Practice tools: one word each. */}
        <View style={styles.tools}>
          {TOOLS.map((t) => (
            <Pressable key={t.label} onPress={() => t.go(nav)} style={styles.tool}>
              {({ pressed }) => (
                <>
                  <View style={[styles.toolIcon, pressed && styles.toolIconPressed]}>
                    <Icon name={t.icon} size={22} color={colors.textHi} weight={1.9} />
                  </View>
                  <Text style={styles.toolLabel}>{t.label}</Text>
                </>
              )}
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Tour
        steps={TOUR}
        visible={loaded && !state.seen?.[TOUR_KEY]}
        onDone={() => void markSeen(TOUR_KEY).then(reload)}
      />
    </View>
  );
}

function Chip({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.chip}>
      <Icon name={icon} size={13} color={colors.textMid} fill={icon === 'bolt' ? colors.textMid : undefined} weight={1.8} />
      <Text style={styles.chipText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(4),
    paddingBottom: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.lineHi,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  brandImg: { width: 30, height: 30, marginTop: 4 },
  brandText: { fontFamily: DISPLAY, fontSize: 19, fontWeight: '800', letterSpacing: -0.3, color: colors.textHi },
  topStats: { flexDirection: 'row', alignItems: 'center', gap: space(5) },

  content: { paddingHorizontal: space(4), paddingTop: space(5), paddingBottom: space(10), gap: space(6) },


  upNext: { gap: space(3) },
  lessonCard: {
    padding: space(5),
    borderRadius: radius.xl,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.cardHi,
    gap: space(4),
  },
  lessonTop: { gap: space(1) },
  lessonKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, color: colors.accent },
  lessonTitle: { fontFamily: DISPLAY, fontSize: 24, lineHeight: 29, fontWeight: '800', color: colors.textHi },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    paddingHorizontal: space(2.5),
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.cardHi,
  },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.textMid },
  notePill: {
    minWidth: 28,
    paddingHorizontal: space(2),
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notePillText: { fontSize: 12, fontWeight: '800', color: colors.accent },

  startBtn: {
    height: 56,
    borderRadius: radius.xl,
    backgroundColor: colors.accent,
    borderBottomWidth: 5,
    borderBottomColor: colors.accentEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startBtnPressed: { borderBottomWidth: 0, marginTop: 5 },
  startText: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', letterSpacing: 0.8, color: colors.onAccent },

  statRow: { flexDirection: 'row', gap: space(3) },
  statCard: {
    flex: 1,
    padding: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.cardHi,
    gap: space(3),
  },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  statBig: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800' },
  statSmall: { fontSize: 12, fontWeight: '700', color: colors.textLow },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  weekCell: { alignItems: 'center', gap: 3 },
  weekDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.cardTop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDotToday: { borderWidth: 2, borderColor: colors.streak, backgroundColor: 'transparent' },
  weekLabel: { fontSize: 10, fontWeight: '700', color: colors.textLow },

  sectionTitle: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.textHi },

  pathHazel: { position: 'absolute', bottom: 0 },
  roomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(3),
    paddingRight: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: '#2B3A63',
    backgroundColor: '#18213A',
  },
  roomPressed: { borderBottomWidth: 2, marginTop: 3 },
  roomFaces: { flexDirection: 'row', minWidth: 44, justifyContent: 'center' },
  roomFace: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#22473A', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: '#18213A' },
  roomEmoji: { fontSize: 28 },
  roomTitle: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', color: colors.textHi },
  roomMeta: { fontSize: 13, fontWeight: '700', color: '#FFE58A', marginTop: 1 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.success },
  modes: { flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.card, marginBottom: -space(2) },
  mode: { flex: 1, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  modeOn: { backgroundColor: colors.textHi },
  modeText: { fontSize: 14, fontWeight: '800', color: colors.textMid },
  modeTextOn: { color: colors.onAccent },
  bleed: { marginHorizontal: -space(4) },
  guides: { gap: space(3), paddingHorizontal: space(4), paddingTop: space(3) },
  guide: {
    width: 148,
    height: 156,
    padding: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    justifyContent: 'space-between',
  },
  guidePressed: { borderBottomWidth: 2, marginTop: 3 },
  guideIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  guideTitle: { fontSize: 15, lineHeight: 19, fontWeight: '800', color: colors.textHi },
  guideMeta: { fontSize: 12, fontWeight: '700', color: colors.textLow },
  unitBlock: { gap: space(6) },
  path: { alignItems: 'center', gap: space(5) },
  nodeSlot: { alignItems: 'center' },

  tools: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: space(6),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineHi,
  },
  tool: { alignItems: 'center', gap: space(2), width: 60 },
  toolIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.cardHi,
    borderBottomWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolIconPressed: { borderBottomWidth: 2, marginTop: 2 },
  toolLabel: { fontSize: 12, fontWeight: '700', color: colors.textMid },
});
