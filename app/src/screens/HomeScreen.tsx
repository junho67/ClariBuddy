import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Dimensions, Image, ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ExperienceLevel, RootStackParamList } from '../navigation/types';
import { openItem } from '../navigation/openItem';
import { useLocalState } from '../storage/useLocalState';
import { refreshReminders } from '../notifications/reminders';
import {
  claimQuest,
  currentStreak,
  markSeen,
  setHomeMode,
  practicedToday,
  questsToday,
  streakDays,
  todayKey,
  xpEarnedToday,
  XP_CLEAN_BONUS,
  XP_PER_RUN,
} from '../storage/localStore';
import {
  CHECKPOINT_BY_ID,
  LEVEL_LABEL,
  nextLevel,
  nextOnPath,
  skillOfLesson,
  unitItemIds,
  unitsOfLevel,
} from '../data/curriculum';
import { findLesson } from '../data/courses';
import { GUIDES } from '../data/courseContent';
import { SONG_BY_ID } from '../data/library';
import { questsFor } from '../data/quests';
import { Icon, type IconName } from '../components/ui/Icon';
import { DOMAIN_ICON, UNIT_COLORS } from '../data/domainStyle';
import { PathNode, StreakFlame, UnitBanner, XpBadge, type NodeState } from '../components/ui/game';
import { Meter } from '../components/ui/study';
import { Mascot } from '../components/Mascot';
import { TourAnchor } from '../components/tour/TourAnchor';
import { dropTour, measureAnchor, startTour } from '../components/tour/tourStore';
import { HOME_TOUR_KEY, homeTour, wantsTour } from '../components/tour/tours';
import { ConcertPath } from '../components/ConcertPath';
import { usePresence } from '../online/presence';
import { hazelSvg } from '../components/hazel/hazelSvg';
import { SvgXml } from 'react-native-svg';
import { hasPlus, PLUS_FOR_SALE, PLUS_FREE, useBilling } from '../billing/billing';
import { useT, weekdayLetters } from '../i18n';
import { TabBack } from '../navigation/TabBack';
import { colors, radius, concentric, space, DISPLAY } from '../theme/theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/** Sideways offsets that make the path wind like a trail. */
const WIND = [0, 46, 70, 46, 0, -46, -70, -46];


const TOOLS: { label: string; icon: IconName; go: (nav: Nav) => void }[] = [
  { label: 'Fingers', icon: 'hand', go: (n) => n.navigate('InstrumentCourse') },
  { label: 'Tempo', icon: 'clef', go: (n) => n.navigate('Metronome') },
  { label: 'Long tone', icon: 'breath', go: (n) => n.navigate('LongTone') },
  { label: 'Build', icon: 'clarinet', go: (n) => n.navigate('Assembly') },
  { label: 'Coach', icon: 'spark', go: (n) => n.navigate('Coach') },
];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const GUIDE_ICON: Record<string, IconName> = {
  embouchure: 'breath',
  assembly: 'clarinet',
  holding: 'hand',
  'practice-method': 'calendar',
  accidentals: 'note',
};
const GUIDE_COLORS = ['#FFB86B', '#7CC4FF', '#C9A7FF', '#6EE7B7', '#FF8FA3'];

/** Darker rim for a unit colour, so its buttons look raised like the yellow ones. */
const UNIT_EDGES = ['#C79A12', '#3F86C4', '#8E68CC', '#2FA57A'];

interface Node {
  key: string;
  kind: 'lesson' | 'checkpoint';
  icon: IconName;
  title: string;
}

/**
 * Home: the path.
 *
 * One level's course, drawn as a winding trail of round buttons. The lesson
 * you are on glows and Hazel stands next to it; everything after it is locked
 * until you get there. Tapping a button opens a small card with its name and
 * a start button, so the trail itself stays wordless.
 */
export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const t = useT();
  const { state, loaded, reload } = useLocalState();
  const billing = useBilling();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [shake, setShake] = useState<{ key: string; n: number }>({ key: '', n: 0 });
  const scroll = useRef<ScrollView>(null);

  useFocusEffect(
    useCallback(() => {
      void reload();
      // Back from practicing: today no longer needs a reminder.
      void refreshReminders();
      setOpenKey(null);
    }, [reload])
  );

  // Hazel's tour: once for beginners and new learners, or again when asked for in Settings.
  const scrollY = useRef(0);
  const showTour = loaded && wantsTour(state, HOME_TOUR_KEY);
  useFocusEffect(
    useCallback(() => {
      if (!showTour) return;
      const top = async () => {
        scroll.current?.scrollTo({ y: 0, animated: true });
        await wait(300);
      };
      // Bring the lesson button into view if it is under the top bar or the dock.
      const lesson = async () => {
        const box = await measureAnchor('home.lesson');
        const { height } = Dimensions.get('window');
        if (!box || (box.y > 160 && box.y + box.height < height - 240)) return;
        scroll.current?.scrollTo({ y: Math.max(0, scrollY.current + box.y - height * 0.35), animated: true });
        await wait(420);
      };
      startTour('home', homeTour({ top, lesson }), () => void markSeen(HOME_TOUR_KEY).then(reload));
      return () => dropTour('home');
    }, [showTour, reload])
  );

  const level: ExperienceLevel = state.level ?? 'beginner';
  const attempts = state.attempts;
  const done = useCallback((key: string) => (attempts[key]?.tries ?? 0) > 0, [attempts]);

  const units = useMemo(
    () =>
      unitsOfLevel(level).map((u) => ({
        unit: u,
        nodes: unitItemIds(u).map<Node>((id) => {
          const cp = CHECKPOINT_BY_ID[id];
          if (cp) return { key: id, kind: 'checkpoint', icon: 'trophy', title: cp.title };
          return {
            key: id,
            kind: 'lesson',
            icon: SONG_BY_ID[id] ? 'play' : DOMAIN_ICON[skillOfLesson(id)?.domain ?? 'fingering'],
            title: findLesson(id)?.title ?? '',
          };
        }),
      })),
    [level]
  );

  const nextKey = useMemo(() => nextOnPath(level, attempts), [level, attempts]);
  const total = units.reduce((n, u) => n + u.nodes.length, 0);
  const finished = units.reduce((n, u) => n + u.nodes.filter((x) => done(x.key)).length, 0);
  const upLevel = nextLevel(level);

  const streak = currentStreak(state);
  const lit = practicedToday(state);
  const xpToday = xpEarnedToday(state);
  const goal = state.dailyGoal;
  const goalMet = xpToday >= goal;
  const firstTime = state.xp === 0 && finished === 0;

  const played = useMemo(() => new Set(streakDays(state)), [state]);
  const today = todayKey();
  const week = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    return weekdayLetters().map((label, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { label, key, done: played.has(key), isToday: key === today };
    });
  }, [played, today]);

  const nodeState = (key: string): NodeState => (done(key) ? 'done' : key === nextKey ? 'current' : 'upcoming');

  const tapNode = (n: Node) => {
    if (nodeState(n.key) === 'upcoming') {
      // Locked: shake its head and say why, instead of opening.
      setShake((s) => ({ key: n.key, n: s.n + 1 }));
      setOpenKey(n.key);
      return;
    }
    setOpenKey((k) => (k === n.key ? null : n.key));
  };

  const room = usePresence();
  const others = room.players.filter((p) => p.id !== room.me?.id);
  const playingNow = room.players.filter((p) => p.state === 'practicing').length;

  const mode = state.homeMode ?? 'course';
  const switchMode = (m: 'course' | 'concert') => void setHomeMode(m).then(reload);

  const quests = useMemo(() => questsFor(today), [today]);
  const questLog = questsToday(state);
  /** Quests finished but not collected yet: the chest glows until they are. */
  const questsReady = quests.filter((q) => q.count(questLog, xpToday) >= q.target && !questLog.claimed.includes(q.id)).length;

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
        <TourAnchor id="home.stats" style={styles.topStats}>
          {(PLUS_FREE || (PLUS_FOR_SALE && billing.ready && !hasPlus(billing))) && (
            <Pressable
              onPress={() => nav.navigate('Paywall', { from: 'path' })}
              hitSlop={8}
              style={styles.plusChip}
              accessibilityLabel={billing.plusClaimedAt ? t('Plus, claimed') : t('Get Plus')}
            >
              <Icon name="crown" size={15} color={colors.onAccent} weight={2.2} />
              <Text style={styles.plusChipText}>PLUS</Text>
              {!!billing.plusClaimedAt && (
                <View style={styles.plusCheck}>
                  <Icon name="check" size={9} color="#fff" weight={4} />
                </View>
              )}
            </Pressable>
          )}
          <StreakFlame count={streak} lit={lit} />
          <Pressable onPress={() => nav.navigate('Shop')} hitSlop={8} accessibilityLabel="Open Hazel's closet">
            <XpBadge xp={state.xp} ready={loaded} />
          </Pressable>
        </TourAnchor>
      </View>

      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={32}
      >
        <TabBack />
        {/* The course, or the concert repertoire. */}
        <View style={styles.modes}>
          {([
            ['course', 'Course', 'target'],
            ['concert', 'Concert', 'trophy'],
          ] as const).map(([m, label, icon]) => (
            <Pressable key={m} onPress={() => switchMode(m)} style={[styles.mode, mode === m && styles.modeOn]}>
              <Icon name={icon} size={16} color={mode === m ? colors.onAccent : colors.textMid} weight={2.1} />
              <Text style={[styles.modeText, mode === m && styles.modeTextOn]}>{t(label)}</Text>
            </Pressable>
          ))}
        </View>

        {/* Two doors above the path: today's quests, and the practice room. */}
        <TourAnchor id="home.doors" style={styles.doors}>
          <Pressable style={{ flex: 1 }} onPress={() => setQuestsOpen((v) => !v)} accessibilityRole="button">
            {({ pressed }) => (
              <View style={[styles.door, questsReady > 0 && styles.doorReady, pressed && styles.doorPressed]}>
                <Icon name="chest" size={22} color={questsReady > 0 ? colors.onAccent : colors.accent} weight={2} />
                <Text style={[styles.doorTitle, questsReady > 0 && { color: colors.onAccent }]} numberOfLines={1}>
                  {t('Quests')}
                </Text>
                <Text style={[styles.doorCount, questsReady > 0 && { color: colors.onAccent }]}>
                  {questLog.claimed.length}/{quests.length}
                </Text>
              </View>
            )}
          </Pressable>
          <Pressable style={{ flex: 1 }} onPress={() => nav.navigate('PracticeRoom')} accessibilityRole="button">
            {({ pressed }) => (
              <View style={[styles.door, styles.doorRoom, pressed && styles.doorPressed]}>
                {others.length > 0 ? (
                  <View style={styles.roomFaces}>
                    {others.slice(0, 2).map((p, i) => (
                      <View key={p.id} style={[styles.roomFace, { marginLeft: i ? -12 : 0 }]}>
                        <SvgXml xml={hazelSvg({ fur: p.fur, pose: p.state === 'practicing' ? 'play' : 'stand' })} width={24} height={26} />
                      </View>
                    ))}
                  </View>
                ) : (
                  <Icon name="people" size={22} color="#FFE58A" weight={2} />
                )}
                <Text style={styles.doorTitle} numberOfLines={1}>
                  {t('Room')}
                </Text>
                {room.connected ? (
                  <View style={styles.liveRow}>
                    <View style={styles.liveDot} />
                    <Text style={styles.doorCount}>{playingNow}</Text>
                  </View>
                ) : (
                  <Icon name="chevron" size={16} color={colors.textMid} weight={2} />
                )}
              </View>
            )}
          </Pressable>
        </TourAnchor>

        {questsOpen && (
          <View style={styles.quests}>
            {quests.map((q) => {
              const have = Math.min(q.target, q.count(questLog, xpToday));
              const complete = have >= q.target;
              const claimed = questLog.claimed.includes(q.id);
              return (
                <View key={q.id} style={styles.quest}>
                  <View style={[styles.questIcon, complete && { backgroundColor: colors.accent }]}>
                    <Icon name={claimed ? 'check' : q.icon} size={18} color={complete ? colors.onAccent : colors.textMid} weight={2.1} />
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={[styles.questTitle, claimed && { color: colors.textLow }]} numberOfLines={1}>
                      {t(q.titleKey, { n: q.target })}
                    </Text>
                    <Meter value={have / q.target} height={8} tint={complete ? colors.success : colors.accent} />
                  </View>
                  {complete && !claimed ? (
                    <Pressable onPress={() => void claimQuest(q.id, q.xp).then(reload)} style={styles.claim} accessibilityRole="button">
                      <Text style={styles.claimText}>+{q.xp} XP</Text>
                    </Pressable>
                  ) : (
                    <Text style={[styles.questCount, claimed && { color: colors.success }]}>
                      {claimed ? `+${q.xp}` : `${have}/${q.target}`}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {mode === 'course' && (
          <>
            {/* Where you are in the level. Opens the course map. */}
            <Pressable onPress={() => nav.navigate('Syllabus')} accessibilityRole="button">
              {({ pressed }) => (
                <View style={[styles.level, pressed && { opacity: 0.85 }]}>
                  <View style={{ flex: 1, gap: space(2) }}>
                    <Text style={styles.levelName}>{t(LEVEL_LABEL[level])}</Text>
                    <Meter value={total ? finished / total : 0} height={10} tint={colors.accent} />
                  </View>
                  <Text style={styles.levelCount}>
                    {finished}/{total}
                  </Text>
                  <Icon name="chevron" size={18} color={colors.textMid} weight={2} />
                </View>
              )}
            </Pressable>

            {units.map(({ unit, nodes }, ui) => {
              const face = UNIT_COLORS[ui % UNIT_COLORS.length];
              const edge = UNIT_EDGES[ui % UNIT_EDGES.length];
              return (
                <View key={unit.id} style={styles.unitBlock}>
                  <UnitBanner index={ui + 1} title={unit.title} color={face} />
                  <View style={styles.path}>
                    {nodes.map((n, i) => {
                      const st = nodeState(n.key);
                      const offset = WIND[i % WIND.length];
                      const open = openKey === n.key;
                      return (
                        <View key={n.key} style={styles.nodeRow}>
                          <View style={[styles.nodeSlot, { transform: [{ translateX: offset }] }]}>
                            <TourAnchor id={st === 'current' ? 'home.lesson' : `home.node.${n.key}`}>
                              <PathNode
                                icon={n.icon}
                                state={st}
                                size={n.kind === 'checkpoint' ? 80 : 70}
                                label={st === 'current' && !open ? t('START') : undefined}
                                shake={shake.key === n.key ? shake.n : 0}
                                tint={{ face, edge }}
                                onPress={() => tapNode(n)}
                              />
                            </TourAnchor>
                            {/* Hazel waits beside the lesson you're on, on the roomier side. */}
                            {st === 'current' && (
                              <Mascot
                                size={84}
                                mood={firstTime ? 'wave' : 'point'}
                                flip={offset < 0}
                                style={[styles.pathHazel, offset < 0 ? { left: 92 } : { right: 92 }]}
                              />
                            )}
                          </View>
                          {open && (
                            <View style={[styles.pop, st === 'upcoming' ? styles.popLocked : { backgroundColor: face }]}>
                              <Text style={[styles.popTitle, st === 'upcoming' && { color: colors.textHi }]} numberOfLines={2}>
                                {n.title}
                              </Text>
                              {st === 'upcoming' ? (
                                <View style={styles.popLockRow}>
                                  <Icon name="lock" size={15} color={colors.textMid} weight={2.2} />
                                  <Text style={styles.popLockText}>{t('Finish the lessons above to unlock this')}</Text>
                                </View>
                              ) : (
                                <Pressable onPress={() => openItem(nav, { kind: n.kind, refId: n.key })} accessibilityRole="button">
                                  {({ pressed }) => (
                                    <View style={[styles.popBtn, pressed && styles.popBtnPressed]}>
                                      <Text style={styles.popBtnText}>
                                        {st === 'done' ? t('PRACTICE AGAIN') : t('START')}  +{XP_PER_RUN}–{XP_PER_RUN + XP_CLEAN_BONUS} XP
                                      </Text>
                                    </View>
                                  )}
                                </Pressable>
                              )}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })}

            {/* What comes after this level. */}
            {upLevel ? (
              <View style={styles.nextLevel}>
                <View style={styles.nextLevelIcon}>
                  <Icon name={nextKey ? 'lock' : 'trophy'} size={22} color={nextKey ? colors.textMid : colors.onAccent} weight={2.1} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nextLevelName}>{t(LEVEL_LABEL[upLevel])}</Text>
                  <Text style={styles.nextLevelMeta}>
                    {t('Opens when you finish {level}', { level: t(LEVEL_LABEL[level]) })}
                  </Text>
                </View>
              </View>
            ) : (
              !nextKey && (
                <View style={styles.nextLevel}>
                  <View style={[styles.nextLevelIcon, { backgroundColor: colors.accent }]}>
                    <Icon name="crown" size={22} color={colors.onAccent} weight={2.1} />
                  </View>
                  <Text style={[styles.nextLevelName, { flex: 1 }]}>{t('You finished every course')}</Text>
                </View>
              )
            )}
          </>
        )}

        {/* Concert mode: the repertoire path. */}
        {mode === 'concert' && <ConcertPath state={state} onOpen={(p) => nav.navigate('Piece', { pieceId: p.id })} />}

        {/* How the week is going. */}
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
                    <View style={[styles.weekDot, d.done && { backgroundColor: colors.streak }, d.isToday && !d.done && styles.weekDotToday]}>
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
                <Text style={[styles.statBig, { color: goalMet ? colors.success : colors.textHi }]}>{Math.min(xpToday, goal)}</Text>
                <Text style={styles.statSmall}>/ {goal} XP</Text>
              </View>
              <Meter value={xpToday / goal} height={10} tint={goalMet ? colors.success : colors.accent} />
            </View>
          </View>
        )}

        {/* Short guides, as cards. */}
        <View>
          <Text style={styles.sectionTitle}>{t('Guides')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.guides} style={styles.bleed}>
            {GUIDES.map((g, i) => {
              const read = !!state.marks?.[`guide:${g.id}`];
              const tint = GUIDE_COLORS[i % GUIDE_COLORS.length];
              return (
                <Pressable key={g.id} onPress={() => nav.navigate('Guide', { guideId: g.id })}>
                  {({ pressed }) => (
                    <View style={[styles.guide, { borderColor: tint }, pressed && styles.guidePressed]}>
                      <View style={[styles.guideIcon, { backgroundColor: tint }]}>
                        <Icon name={read ? 'check' : GUIDE_ICON[g.id] ?? 'note'} size={22} color={colors.onAccent} weight={read ? 3 : 2} />
                      </View>
                      <Text style={styles.guideTitle} numberOfLines={3}>
                        {g.title}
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
          {TOOLS.map((tool) => (
            <Pressable key={tool.label} onPress={() => tool.go(nav)} style={styles.tool}>
              {({ pressed }) => (
                <>
                  <View style={[styles.toolIcon, pressed && styles.toolIconPressed]}>
                    <Icon name={tool.icon} size={22} color={colors.textHi} weight={1.9} />
                  </View>
                  <Text style={styles.toolLabel} numberOfLines={1}>
                    {t(tool.label)}
                  </Text>
                </>
              )}
            </Pressable>
          ))}
        </View>
      </ScrollView>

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
  brand: { flexDirection: 'row', alignItems: 'center', gap: space(2), flexShrink: 1 },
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
  topStats: { flexDirection: 'row', alignItems: 'center', gap: space(4) },
  plusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: space(2.5),
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  plusChipText: { fontFamily: DISPLAY, fontSize: 12, fontWeight: '800', letterSpacing: 0.6, color: colors.onAccent },
  /** The check a claimed Plus wears on the chip's corner. */
  plusCheck: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  content: { paddingHorizontal: space(4), paddingTop: space(4), paddingBottom: space(10), gap: space(5) },

  modes: { flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.card },
  mode: { flex: 1, height: 40, borderRadius: radius.pill, flexDirection: 'row', gap: space(2), alignItems: 'center', justifyContent: 'center' },
  modeOn: { backgroundColor: colors.textHi },
  modeText: { fontSize: 14, fontWeight: '800', color: colors.textMid },
  modeTextOn: { color: colors.onAccent },

  doors: { flexDirection: 'row', gap: space(3) },
  door: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    height: 54,
    paddingHorizontal: space(3.5),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.cardTop,
    backgroundColor: colors.card,
  },
  doorReady: { backgroundColor: colors.accent, borderColor: colors.accentEdge },
  doorRoom: { borderColor: '#2B3A63', backgroundColor: '#18213A' },
  doorPressed: { borderBottomWidth: 2, marginTop: 3 },
  doorTitle: { flex: 1, fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', color: colors.textHi },
  doorCount: { fontSize: 13, fontWeight: '800', color: colors.textMid },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statRow: { flexDirection: 'row', gap: space(3) },
  statCard: { flex: 1, padding: space(4), borderRadius: radius.xl, borderWidth: 2, borderColor: colors.cardHi, gap: space(3) },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  statBig: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800' },
  statSmall: { fontSize: 12, fontWeight: '700', color: colors.textMid },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  weekCell: { alignItems: 'center', gap: 3 },
  weekDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.cardTop, alignItems: 'center', justifyContent: 'center' },
  weekDotToday: { borderWidth: 2, borderColor: colors.streak, backgroundColor: 'transparent' },
  weekLabel: { fontSize: 11, fontWeight: '700', color: colors.textMid },

  quests: { borderRadius: radius.xl, borderWidth: 2, borderColor: colors.cardHi, paddingHorizontal: space(4) },
  quest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(3),
  },
  questIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  questTitle: { fontSize: 14, fontWeight: '700', color: colors.textHi },
  questCount: { minWidth: 44, textAlign: 'right', fontSize: 13, fontWeight: '800', color: colors.textMid },
  claim: {
    height: 36,
    paddingHorizontal: space(3),
    borderRadius: concentric(radius.xl, 2 + space(4)),
    backgroundColor: colors.accent,
    borderBottomWidth: 3,
    borderBottomColor: colors.accentEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimText: { fontFamily: DISPLAY, fontSize: 13, fontWeight: '800', color: colors.onAccent },

  roomFaces: { flexDirection: 'row', justifyContent: 'center' },
  roomFace: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#22473A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#18213A',
  },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.success },

  level: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(3),
    paddingHorizontal: space(4),
    borderRadius: radius.xl,
    backgroundColor: colors.card,
  },
  levelName: { fontFamily: DISPLAY, fontSize: 20, fontWeight: '800', color: colors.textHi },
  levelCount: { fontSize: 14, fontWeight: '800', color: colors.textMid },

  unitBlock: { gap: space(6) },
  path: { alignItems: 'stretch', gap: space(5) },
  nodeRow: { alignItems: 'center', gap: space(3) },
  nodeSlot: { alignItems: 'center' },
  pathHazel: { position: 'absolute', bottom: 0 },

  pop: { alignSelf: 'stretch', padding: space(4), borderRadius: radius.xl, gap: space(3) },
  popLocked: { backgroundColor: colors.card, borderWidth: 2, borderColor: colors.cardTop },
  popTitle: { fontFamily: DISPLAY, fontSize: 19, lineHeight: 24, fontWeight: '800', color: colors.onAccent },
  popLockRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  popLockText: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: '600', color: colors.textMid },
  popBtn: {
    height: 50,
    borderRadius: concentric(radius.xl, space(4)),
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 4,
    borderBottomColor: 'rgba(0,0,0,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  popBtnPressed: { borderBottomWidth: 0, marginTop: 4 },
  popBtnText: { fontFamily: DISPLAY, fontSize: 15, fontWeight: '800', letterSpacing: 0.4, color: colors.onAccent },

  nextLevel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.cardHi,
    borderStyle: 'dashed',
  },
  nextLevelIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  nextLevelName: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.textHi },
  nextLevelMeta: { fontSize: 13, fontWeight: '600', color: colors.textMid, marginTop: 2 },

  sectionTitle: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.textHi },
  bleed: { marginHorizontal: -space(4) },
  guides: { gap: space(3), paddingHorizontal: space(4), paddingTop: space(3) },
  guide: {
    width: 148,
    height: 148,
    padding: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    justifyContent: 'space-between',
  },
  guidePressed: { borderBottomWidth: 2, marginTop: 3 },
  guideIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  guideTitle: { fontSize: 15, lineHeight: 19, fontWeight: '800', color: colors.textHi },

  tools: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: space(6),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineHi,
  },
  tool: { alignItems: 'center', gap: space(2), width: 64 },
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
