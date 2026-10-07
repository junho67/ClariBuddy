import React, { useCallback, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SettingsPanel } from '../components/SettingsPanel';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useLocalState } from '../storage/useLocalState';
import { currentStreak } from '../storage/localStore';
import { Mascot, MascotSays, MASCOT_NAME } from '../components/Mascot';
import { hazelSvg } from '../components/hazel/hazelSvg';
import { OUTFIT_STEPS, unitsCompleted } from '../components/hazel/outfit';
import { DOMAINS, UNITS, CHECKPOINTS } from '../data/curriculum';
import { DRILLS, DRILL_BY_ID } from '../data/drills';
import { ALL_LESSONS, findLesson } from '../data/courses';
import { skillStats, overall, pct } from '../data/analytics';
import { DOMAIN_COLOR, DOMAIN_ICON } from '../data/domainStyle';
import { masteryOf, MASTERY_COLOR, MASTERY_LABEL, MASTERY_ORDER, type Mastery } from '../data/mastery';
import { Icon, type IconName } from '../components/ui/Icon';
import { ChunkyCard, IconBubble, MasteryBadge } from '../components/ui/game';
import { colors, radius, space, type, DISPLAY } from '../theme/theme';
import { SvgXml } from 'react-native-svg';

type Nav = NativeStackNavigationProp<RootStackParamList>;

function titleOfKey(key: string): string {
  return findLesson(key)?.title ?? DRILL_BY_ID[key]?.title ?? CHECKPOINTS.find((c) => c.id === key)?.title ?? key;
}

function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/**
 * Your profile: how far you've come, at a glance.
 *
 * Big tiles for the numbers people care about, Hazel's closet for the things
 * you've earned, one mastery bar for the whole course, and every skill with
 * its mastery badge.
 */
export function AnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const { state, reload } = useLocalState();
  const scroller = useRef<ScrollView>(null);
  const settingsY = useRef(0);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const stats = useMemo(() => overall(state.attempts), [state.attempts]);
  const bySkill = useMemo(() => skillStats(state.attempts), [state.attempts]);
  const units = unitsCompleted(state);

  // Every lesson and drill, by mastery level, for the course bar.
  const levels = useMemo(() => {
    const keys = [...ALL_LESSONS.map((l) => l.id), ...DRILLS.map((d) => d.id)];
    const count: Record<Mastery, number> = { new: 0, attempted: 0, familiar: 0, proficient: 0, mastered: 0 };
    for (const k of keys) count[masteryOf(state.attempts[k])]++;
    return { count, total: keys.length };
  }, [state.attempts]);

  const recent = useMemo(
    () =>
      Object.entries(state.attempts)
        .sort((a, b) => (a[1].lastAt < b[1].lastAt ? 1 : -1))
        .slice(0, 6),
    [state.attempts],
  );

  const tiles: { icon: IconName; color: string; value: string; label: string; fill?: boolean }[] = [
    { icon: 'flame', color: colors.streak, value: `${currentStreak(state)}`, label: 'Streak', fill: true },
    { icon: 'bolt', color: colors.accent, value: `${state.xp}`, label: 'XP', fill: true },
    { icon: 'target', color: colors.success, value: pct(stats.accuracy), label: 'Hits' },
    { icon: 'trophy', color: '#C9A7FF', value: `${units}/${UNITS.length}`, label: 'Units' },
  ];

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scroller}
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(3), paddingBottom: space(10) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hazel, dressed in whatever you've earned. */}
        <View style={styles.hero}>
          <View style={styles.heroSpot} />
          <Mascot size={150} mood={stats.tries === 0 ? 'think' : 'cheer'} />
        </View>
        <Text style={styles.h1}>Your progress</Text>

        {stats.tries === 0 && <MascotSays size={70} mood="point" message="Play to fill this up!" />}

        <View style={styles.tiles}>
          {tiles.map((t) => (
            <View key={t.label} style={styles.tile}>
              <Icon name={t.icon} size={24} color={t.color} fill={t.fill ? t.color : undefined} weight={2} />
              <View>
                <Text style={styles.tileValue}>{t.value}</Text>
                <Text style={styles.tileLabel}>{t.label}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Hazel's closet: one item per finished unit. */}
        <View>
          <Text style={styles.section}>{MASCOT_NAME}'s closet</Text>
          <View style={styles.closet}>
            {OUTFIT_STEPS.map((s, i) => {
              const got = i < units;
              return (
                <View key={s.item} style={[styles.closetItem, got && styles.closetItemOn]}>
                  <View style={{ opacity: got ? 1 : 0.25 }}>
                    <SvgXml xml={hazelSvg({ face: got ? 'grin' : 'happy', items: [s.item] })} width={56} height={62} />
                  </View>
                  {!got && (
                    <View style={styles.lock}>
                      <Icon name="lock" size={14} color={colors.textHi} weight={2} />
                    </View>
                  )}
                  <Text style={[styles.closetLabel, got && { color: colors.accent }]}>Unit {i + 1}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Khan-style course mastery. */}
        <View>
          <Text style={styles.section}>Mastery</Text>
          <View style={styles.masteryBar}>
            {[...MASTERY_ORDER]
              .reverse()
              .filter((m) => m !== 'new')
              .map((m) =>
                levels.count[m] > 0 ? (
                  <View key={m} style={{ flex: levels.count[m], backgroundColor: MASTERY_COLOR[m] }} />
                ) : null,
              )}
            {levels.count.new > 0 && <View style={{ flex: levels.count.new, backgroundColor: colors.cardHi }} />}
          </View>
          <View style={styles.masteryLegend}>
            {(['mastered', 'proficient', 'familiar', 'attempted'] as Mastery[]).map((m) => (
              <View key={m} style={styles.legendItem}>
                <MasteryBadge level={m} size={14} />
                <Text style={styles.legendText}>
                  {levels.count[m]} {MASTERY_LABEL[m]}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Skills, area by area. */}
        <View style={{ gap: space(3) }}>
          <Text style={styles.section}>Skills</Text>
          {DOMAINS.map((dom) => (
            <ChunkyCard key={dom.id} onPress={() => nav.navigate('Bank')} style={styles.domainCard}>
              <View style={styles.domainHead}>
                <IconBubble icon={DOMAIN_ICON[dom.id]} color={DOMAIN_COLOR[dom.id]} size={36} />
                <Text style={styles.domainName}>{dom.label}</Text>
              </View>
              {bySkill
                .filter((s) => s.skill.domain === dom.id)
                .map((s) => {
                  const m = masteryOf({ tries: s.tries, clean: s.clean, bestMistakes: 0, lastAt: '' });
                  return (
                    <View key={s.skill.id} style={styles.skillRow}>
                      <MasteryBadge level={m} size={20} />
                      <Text style={styles.skillName} numberOfLines={1}>
                        {s.skill.label}
                      </Text>
                      {m !== 'new' && (
                        <Text style={[styles.skillLevel, { color: MASTERY_COLOR[m] }]}>{MASTERY_LABEL[m]}</Text>
                      )}
                    </View>
                  );
                })}
            </ChunkyCard>
          ))}
        </View>

        {recent.length > 0 && (
          <View style={{ gap: space(2) }}>
            <Text style={styles.section}>Recent</Text>
            {recent.map(([key, rec]) => {
              const m = masteryOf(rec);
              return (
                <View key={key} style={styles.recentRow}>
                  <MasteryBadge level={m} size={20} />
                  <Text style={styles.recentTitle} numberOfLines={1}>
                    {titleOfKey(key)}
                  </Text>
                  <Text style={styles.recentTime}>{timeAgo(rec.lastAt)}</Text>
                </View>
              );
            })}
          </View>
        )}

        <View onLayout={(e) => (settingsY.current = e.nativeEvent.layout.y)}>
          <SettingsPanel state={state} onChanged={reload} />
        </View>
      </ScrollView>
      {/* Settings live at the foot of Stats; the gear jumps there. */}
      <Pressable
        onPress={() => scroller.current?.scrollTo({ y: settingsY.current - space(4), animated: true })}
        hitSlop={10}
        style={[styles.gear, { top: insets.top + space(3) }]}
        accessibilityLabel="Settings"
      >
        <Icon name="gear" size={20} color={colors.textHi} weight={1.8} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  gear: {
    position: 'absolute',
    right: space(4),
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.cardHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(6) },

  hero: { alignItems: 'center', justifyContent: 'center', height: 170, marginBottom: -space(4) },
  heroSpot: { position: 'absolute', width: 160, height: 160, borderRadius: 80, backgroundColor: colors.accentSoft },
  h1: { ...type.title, textAlign: 'center' },

  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3) },
  tile: {
    width: '47.5%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.cardHi,
  },
  tileValue: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.textHi },
  tileLabel: { fontSize: 12, fontWeight: '700', color: colors.textLow },

  section: { fontFamily: DISPLAY, fontSize: 21, fontWeight: '800', color: colors.textHi },
  sectionSub: { fontSize: 13, color: colors.textLow, marginTop: 2 },

  closet: { flexDirection: 'row', gap: space(2), marginTop: space(3) },
  closetItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: space(3),
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.cardHi,
    gap: space(1),
  },
  closetItemOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  lock: {
    position: 'absolute',
    top: 28,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.cardTop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closetLabel: { fontSize: 11, fontWeight: '800', color: colors.textLow },

  masteryBar: { flexDirection: 'row', height: 16, borderRadius: 8, overflow: 'hidden', marginTop: space(3), gap: 2 },
  masteryLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: space(4), marginTop: space(3) },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  legendText: { fontSize: 12, fontWeight: '600', color: colors.textMid },

  domainCard: { gap: space(3) },
  domainHead: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  domainName: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.textHi },
  skillRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  skillName: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.textHi },
  skillLevel: { fontSize: 12, fontWeight: '700', color: colors.textLow },

  recentRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(1.5) },
  recentTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.textHi },
  recentTime: { fontSize: 12, color: colors.textLow },
});
