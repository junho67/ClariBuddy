import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { openItem } from '../navigation/openItem';
import { useLocalState } from '../storage/useLocalState';
import { SKILL_BY_ID } from '../data/curriculum';
import { buildPlan, todayISO, daysBetween, type PlanDay, type PlanItem } from '../data/plan';
import { accuracyBySkill } from '../data/analytics';
import { Icon, type IconName } from '../components/ui/Icon';
import { DOMAIN_ICON } from '../data/domainStyle';
import { PathNode } from '../components/ui/game';
import { Mascot } from '../components/Mascot';
import { Meter } from '../components/ui/study';
import { TutoringCard } from '../components/TutoringCard';
import { refreshBookings } from '../online/tutoring';
import { currentLanguage, useT, weekdayLetters } from '../i18n';
import { TabBack } from '../navigation/TabBack';
import { colors, radius, space, type, DISPLAY } from '../theme/theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** A date written the way the current language writes it, with English as the fallback. */
function formatDate(d: Date, opts: Intl.DateTimeFormatOptions, fallback: string): string {
  try {
    return new Intl.DateTimeFormat(currentLanguage(), opts).format(d);
  } catch {
    return fallback;
  }
}

/** "December 2026", or "2026년 12월" in Korean. */
function monthTitle(y: number, m: number): string {
  return formatDate(new Date(y, m, 1), { month: 'long', year: 'numeric' }, `${MONTHS[m]} ${y}`);
}


function itemIcon(item: PlanItem): IconName {
  if (item.kind === 'checkpoint') return 'trophy';
  return DOMAIN_ICON[SKILL_BY_ID[item.skillId]?.domain ?? 'fingering'];
}

type DayStatus = 'done' | 'today' | 'planned' | 'behind' | 'rest' | 'none';

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parse = (iso: string) => new Date(`${iso}T00:00:00`);

function longDate(iso: string): string {
  const d = parse(iso);
  return formatDate(
    d,
    { weekday: 'long', month: 'short', day: 'numeric' },
    `${WEEKDAY_LONG[d.getDay()]}, ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`,
  );
}

/** The weeks of one month as rows of seven, with blanks before the 1st and after the last. */
function monthGrid(year: number, month: number): (number | null)[][] {
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/**
 * The plan as a calendar.
 *
 * One month on screen, every practice day marked with how it went, and the
 * tapped day's session underneath. Missed days stay marked red rather than
 * quietly disappearing — a plan that hides what slipped stops being true.
 */
export function PlanScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const t = useT();
  const { state, reload } = useLocalState();

  useFocusEffect(
    useCallback(() => {
      void reload();
      // The teacher may have confirmed or cancelled a lesson since.
      void refreshBookings();
    }, [reload])
  );

  const doneKeys = useMemo(
    () => new Set(Object.keys(state.attempts).filter((k) => state.attempts[k].tries > 0)),
    [state.attempts]
  );
  const plan = useMemo(
    () => (state.plan ? buildPlan(state.plan, accuracyBySkill(state.attempts)) : []),
    [state.plan, state.attempts]
  );
  const byDate = useMemo(() => new Map(plan.map((d) => [d.dateISO, d])), [plan]);

  const today = todayISO();
  const first = plan[0]?.dateISO;
  const last = plan[plan.length - 1]?.dateISO;
  const initial = first && last ? (today < first ? first : today > last ? last : today) : today;

  const [selected, setSelected] = useState(initial);
  const [view, setView] = useState(() => {
    const d = parse(initial);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  const statusOf = (day: PlanDay | undefined): DayStatus => {
    if (!day) return 'none';
    if (day.rest || day.items.length === 0) return 'rest';
    const allDone = day.items.every((i) => doneKeys.has(i.refId));
    if (allDone) return 'done';
    if (day.dateISO === today) return 'today';
    if (day.dateISO < today) return 'behind';
    return 'planned';
  };

  const open = (item: PlanItem) => openItem(nav, item);

  if (!state.plan) {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: space(10) }]}
      >
        <TabBack />
        <Text style={styles.h1}>{t('Plan')}</Text>
        <TutoringCard onPress={() => nav.navigate('Tutoring')} />
        <Pressable
          onPress={() => nav.navigate('PlanSetup')}
          style={({ pressed }) => [styles.banner, pressed && styles.pressed]}
        >
          <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>{t('Build a practice plan')}</Text>
            <View style={styles.bannerBtn}>
              <Text style={styles.bannerBtnText}>{t('Start')}</Text>
              <Icon name="chevron" size={12} color={colors.textHi} weight={2.2} />
            </View>
          </View>
          <Mascot size={120} mood="cheer" />
        </Pressable>
      </ScrollView>
    );
  }

  const allItems = plan.flatMap((d) => d.items);
  const doneCount = allItems.filter((i) => doneKeys.has(i.refId)).length;
  const elapsed = daysBetween(state.plan.startISO, today);
  const week = Math.min(state.plan.weeks, Math.max(1, Math.floor(elapsed / 7) + 1));
  const behind = plan.filter((d) => statusOf(d) === 'behind').length;

  // Month arrows only go as far as the plan does.
  const firstD = parse(first!);
  const lastD = parse(last!);
  const canPrev = view.y > firstD.getFullYear() || (view.y === firstD.getFullYear() && view.m > firstD.getMonth());
  const canNext = view.y < lastD.getFullYear() || (view.y === lastD.getFullYear() && view.m < lastD.getMonth());
  const shift = (by: number) =>
    setView(({ y, m }) => {
      const d = new Date(y, m + by, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  const day = byDate.get(selected);
  const dayStatus = statusOf(day);
  const nextUndone = day?.items.find((i) => !doneKeys.has(i.refId));
  /**
   * On a rest day, practicing anyway takes the next unfinished item of the
   * plan, so the extra session moves the learner ahead instead of being lost.
   */
  const aheadItem = selected === today && dayStatus === 'rest' && day ? allItems.find((i) => !doneKeys.has(i.refId)) : undefined;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: space(10) }]}
      showsVerticalScrollIndicator={false}
    >
      <TabBack />
      <View style={styles.headRow}>
        <Text style={styles.h1}>{t('Plan')}</Text>
        <Pressable onPress={() => nav.navigate('PlanSetup')} hitSlop={8} style={styles.editBtn}>
          <Text style={styles.editText}>{t('Edit plan')}</Text>
        </Pressable>
      </View>

      <TutoringCard onPress={() => nav.navigate('Tutoring')} />

      {/* Where you are, at a glance. */}
      <View style={styles.summary}>
        <View style={styles.summaryRow}>
          <View>
            <Text style={styles.summaryBig}>
              {t('Week {n}', { n: week })} <Text style={styles.summaryOf}>{t('of {n}', { n: state.plan.weeks })}</Text>
            </Text>
            <Text style={styles.summaryMeta}>
              {t('{d} days a week · {m} min a day', { d: state.plan.daysPerWeek, m: state.plan.minutesPerDay })}
            </Text>
          </View>
          <View style={styles.summaryRight}>
            <Text style={styles.summaryPct}>{allItems.length ? Math.round((doneCount / allItems.length) * 100) : 0}%</Text>
            <Text style={styles.summaryMeta}>done</Text>
          </View>
        </View>
        <Meter value={allItems.length ? doneCount / allItems.length : 0} height={6} />
        {behind > 0 && (
          <Text style={styles.behindNote}>
            {t('{n} to catch up', { n: behind })}
          </Text>
        )}
      </View>

      {/* The calendar. */}
      <View style={styles.calendar}>
        <View style={styles.monthRow}>
          <Pressable onPress={() => canPrev && shift(-1)} hitSlop={10} style={[styles.arrow, !canPrev && styles.arrowOff]}>
            <View style={styles.flip}>
              <Icon name="chevron" size={18} color={colors.textHi} weight={2} />
            </View>
          </Pressable>
          <Text style={styles.month}>
            {monthTitle(view.y, view.m)}
          </Text>
          <Pressable onPress={() => canNext && shift(1)} hitSlop={10} style={[styles.arrow, !canNext && styles.arrowOff]}>
            <Icon name="chevron" size={18} color={colors.textHi} weight={2} />
          </Pressable>
        </View>

        <View style={styles.weekRow}>
          {weekdayLetters().map((w, i) => (
            <Text key={i} style={styles.weekday}>
              {w}
            </Text>
          ))}
        </View>

        {monthGrid(view.y, view.m).map((row, r) => (
          <View key={r} style={styles.weekRow}>
            {row.map((d, c) => {
              if (d === null) return <View key={c} style={styles.cell} />;
              const iso = isoOf(view.y, view.m, d);
              const st = statusOf(byDate.get(iso));
              const isSel = iso === selected;
              const isToday = iso === today;
              return (
                <Pressable key={c} onPress={() => setSelected(iso)} style={styles.cell}>
                  <View
                    style={[
                      styles.dayCircle,
                      st === 'done' && styles.dayDone,
                      isToday && !isSel && styles.dayTodayRing,
                      isSel && styles.daySelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNum,
                        (st === 'none' || st === 'rest') && styles.dayNumDim,
                        st === 'done' && styles.dayNumOnColor,
                        isSel && styles.dayNumOnColor,
                      ]}
                    >
                      {d}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.dot,
                      st === 'planned' && { backgroundColor: colors.accent },
                      st === 'today' && { backgroundColor: colors.accent },
                      st === 'behind' && { backgroundColor: colors.danger },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        ))}

        <View style={styles.legend}>
          <Legend color={colors.success} label="Done" filled />
          <Legend color={colors.accent} label="Planned" />
          <Legend color={colors.danger} label="Missed" />
        </View>
      </View>

      {/* The tapped day. */}
      <View>
        <View style={styles.dayHead}>
          <View>
            <Text style={styles.dayTitle}>{selected === today ? 'Today' : longDate(selected)}</Text>
            <Text style={styles.dayMeta}>
              {!day
                ? '—'
                : dayStatus === 'rest'
                  ? '😴'
                  : `${day.minutes}′ · ${day.items.length} 🎵`}
            </Text>
          </View>
          {dayStatus === 'done' && (
            <View style={styles.pill}>
              <Icon name="check" size={12} color={colors.onAccent} weight={2.4} />
              <Text style={styles.pillText}>All done</Text>
            </View>
          )}
        </View>

        {!day || dayStatus === 'rest' ? (
          <View style={styles.restCard}>
            <Mascot size={64} mood={day ? 'sleepy' : 'think'} />
            <View style={styles.restBody}>
              <Text style={styles.restTitle}>{day ? 'Rest day 😴' : 'Not in plan'}</Text>
              {aheadItem && (
                <Text style={styles.restText}>
                  {t('Feel like playing? Next up: {title}', { title: t(aheadItem.title) })}
                </Text>
              )}
            </View>
          </View>
        ) : (
          <>
            <View style={styles.tiles}>
              {day.items.map((item) => {
                const done = doneKeys.has(item.refId);
                const isNext = item === nextUndone && selected <= today;
                return (
                  <View key={`${day.index}-${item.refId}`} style={styles.tile}>
                    <PathNode
                      icon={itemIcon(item)}
                      state={done ? 'done' : isNext ? 'current' : 'upcoming'}
                      size={58}
                      onPress={() => open(item)}
                    />
                    <Text style={[styles.tileTitle, done && styles.tileTitleDone]} numberOfLines={2}>
                      {item.title}
                    </Text>
                  </View>
                );
              })}
            </View>
            {nextUndone && selected <= today && (
              <Pressable
                onPress={() => open(nextUndone)}
                style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
              >
                <Text style={styles.ctaText}>{dayStatus === 'behind' ? 'Catch up now' : 'Start session'}</Text>
                <Icon name="play" size={12} color={colors.onAccent} weight={2.2} />
              </Pressable>
            )}
          </>
        )}

        {aheadItem && (
          <Pressable
            onPress={() => open(aheadItem)}
            style={({ pressed }) => [styles.anywayBtn, pressed && styles.pressed]}
            accessibilityHint={t('Feel like playing? Next up: {title}', { title: t(aheadItem.title) })}
          >
            <Icon name="play" size={12} color={colors.accent} weight={2.2} />
            <Text style={styles.anywayText}>I’ll practice today</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

function Legend({ color, label, filled }: { color: string; label: string; filled?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[filled ? styles.legendSwatch : styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const CELL = 40;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(5) },
  pressed: { opacity: 0.75 },

  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h1: { ...type.title },
  editBtn: {
    paddingHorizontal: space(3.5),
    height: 32,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.cardHi,
  },
  editText: { fontSize: 13, fontWeight: '600', color: colors.textHi },

  summary: { padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card, gap: space(3) },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  summaryBig: { fontFamily: DISPLAY, fontSize: 24, fontWeight: '800', color: colors.textHi },
  summaryOf: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '600', color: colors.textLow },
  summaryMeta: { fontSize: 12, color: colors.textLow, marginTop: 2 },
  summaryRight: { alignItems: 'flex-end' },
  summaryPct: { fontFamily: DISPLAY, fontSize: 24, fontWeight: '800', color: colors.accent },
  behindNote: { fontSize: 12.5, lineHeight: 18, color: colors.textMid },

  calendar: { padding: space(3), paddingTop: space(4), borderRadius: radius.xl, backgroundColor: colors.card },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(1),
    marginBottom: space(3),
  },
  month: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '700', color: colors.textHi },
  arrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.cardHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowOff: { opacity: 0.3 },
  flip: { transform: [{ scaleX: -1 }] },
  weekRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', color: colors.textLow, marginBottom: space(1) },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 3 },
  dayCircle: { width: CELL - 4, height: CELL - 4, borderRadius: (CELL - 4) / 2, alignItems: 'center', justifyContent: 'center' },
  dayDone: { backgroundColor: colors.success },
  dayTodayRing: { borderWidth: 2, borderColor: colors.accent },
  daySelected: { backgroundColor: colors.textHi },
  dayNum: { fontSize: 14, fontWeight: '600', color: colors.textHi },
  dayNumDim: { color: colors.textLow },
  dayNumOnColor: { color: colors.onAccent, fontWeight: '700' },
  dot: { width: 5, height: 5, borderRadius: 2.5, marginTop: 2, backgroundColor: 'transparent' },

  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space(5),
    marginTop: space(3),
    paddingTop: space(3),
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  legendDot: { width: 7, height: 7, borderRadius: 3.5 },
  legendSwatch: { width: 12, height: 12, borderRadius: 6 },
  legendText: { fontSize: 12, color: colors.textMid },

  dayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space(1) },
  dayTitle: { ...type.section },
  dayMeta: { fontSize: 13, color: colors.textLow, marginTop: 2 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    paddingHorizontal: space(3),
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.success,
  },
  pillText: { fontSize: 12, fontWeight: '700', color: colors.onAccent },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginTop: space(4), rowGap: space(5) },
  tile: { width: '33.33%', alignItems: 'center', gap: space(2), paddingHorizontal: space(1) },
  tileTitle: { fontSize: 13, lineHeight: 17, fontWeight: '700', color: colors.textHi, textAlign: 'center' },
  tileTitleDone: { color: colors.textLow },

  restCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    marginTop: space(2),
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  restEmoji: { fontSize: 26 },
  restBody: { flex: 1, gap: space(1) },
  restTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.textHi },
  restText: { fontSize: 13, lineHeight: 18, color: colors.textMid },
  anywayBtn: {
    marginTop: space(3),
    height: 48,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
  },
  anywayText: { fontSize: 15, fontWeight: '700', color: colors.accent },

  cta: {
    marginTop: space(4),
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(2),
  },
  ctaPressed: { backgroundColor: colors.accentDeep },
  ctaText: { fontSize: 16, fontWeight: '700', color: colors.onAccent },

  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(5),
    borderRadius: radius.xl,
    backgroundColor: colors.accent,
  },
  bannerText: { flex: 1 },
  bannerKicker: { fontSize: 12, fontWeight: '700', color: 'rgba(17,17,17,0.6)' },
  bannerTitle: { fontFamily: DISPLAY, fontSize: 22, lineHeight: 26, fontWeight: '800', color: colors.onAccent, marginTop: space(1) },
  bannerBody: { fontSize: 13, lineHeight: 18, color: 'rgba(17,17,17,0.72)', marginTop: space(1.5) },
  bannerBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1.5),
    marginTop: space(4),
    paddingHorizontal: space(4),
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.onAccent,
  },
  bannerBtnText: { fontSize: 13, fontWeight: '700', color: colors.textHi },
});
