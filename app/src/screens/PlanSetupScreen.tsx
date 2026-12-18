import React, { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useLocalState } from '../storage/useLocalState';
import { setPlan } from '../storage/localStore';
import {
  addDaysISO,
  buildPlan,
  defaultPracticeDays,
  practiceDaysOf,
  todayISO,
  type PlanSpec,
} from '../data/plan';
import { Icon } from '../components/ui/Icon';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { MascotSays } from '../components/Mascot';
import { currentLanguage, useT, weekdayLetters } from '../i18n';
import { colors, radius, space, type } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'PlanSetup'>;

const WEEKS = [4, 6, 8, 12] as const;
const MINUTES = [10, 20, 30, 45] as const;
const DAYS = [3, 4, 5, 6, 7] as const;
const MIN_DAYS = DAYS[0];
/** Rows of the preview calendar: the next four weeks. */
const ROWS = 4;

function shortDate(iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  try {
    return new Intl.DateTimeFormat(currentLanguage(), opts).format(new Date(`${iso}T00:00:00`));
  } catch {
    return iso.slice(5);
  }
}

/**
 * Three questions, then a plan.
 *
 * The amounts are segmented controls, after the iOS one. The days are a small
 * calendar of the next four weeks, after the repeat picker in Clock and the
 * sleep schedule in Health: the practice days light up, and tapping a weekday
 * (or any date) switches that day on or off for every week. The session count
 * underneath updates as the choices change, because the honest answer to "is
 * this enough?" is a number, and showing it before saving is cheaper than
 * letting the learner find out in week three.
 */
export function PlanSetupScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { state, loaded } = useLocalState();
  const t = useT();

  const [weeks, setWeeks] = useState<number>(state.plan?.weeks ?? 8);
  const [minutesPerDay, setMinutes] = useState<number>(state.plan?.minutesPerDay ?? 20);
  const [days, setDays] = useState<number[]>(() =>
    state.plan ? practiceDaysOf(state.plan) : defaultPracticeDays(5),
  );
  // The saved plan arrives after the first render; fill the form from it once.
  const filled = useRef(false);
  useEffect(() => {
    if (!loaded || filled.current) return;
    filled.current = true;
    if (!state.plan) return;
    setWeeks(state.plan.weeks);
    setMinutes(state.plan.minutesPerDay);
    setDays(practiceDaysOf(state.plan));
  }, [loaded, state.plan]);
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
  }, []);

  // Editing a plan that is still running keeps its start, so the weeks done
  // stay done and the week count stays right. A plan that would already be
  // over, or a new one, starts today.
  const today = todayISO();
  const old = state.plan;
  // Measured with the new length, so shortening a plan past today restarts it.
  const running = !!old && old.startISO <= today && today < addDaysISO(old.startISO, weeks * 7);
  const spec: PlanSpec = {
    startISO: running && old ? old.startISO : today,
    weeks,
    minutesPerDay,
    daysPerWeek: days.length,
    practiceDays: days,
  };
  const preview = buildPlan(spec);
  const sessionDays = preview.filter((d) => d.items.length > 0);
  const sessions = sessionDays.length;
  const items = preview.reduce((n, d) => n + d.items.length, 0);
  const lastISO = sessionDays[sessionDays.length - 1]?.dateISO;

  const toggle = (weekday: number) => {
    if (days.includes(weekday)) {
      if (days.length <= MIN_DAYS) {
        setNote(t('At least {n} days a week.', { n: MIN_DAYS }));
        if (noteTimer.current) clearTimeout(noteTimer.current);
        noteTimer.current = setTimeout(() => setNote(null), 2500);
        return;
      }
      setDays(days.filter((d) => d !== weekday));
    } else {
      setDays([...days, weekday].sort((a, b) => a - b));
    }
    setNote(null);
  };

  const save = async () => {
    await setPlan(spec);
    navigation.goBack();
  };

  // The calendar starts on the Sunday of this week.
  const weekStart = addDaysISO(today, -new Date(`${today}T00:00:00`).getDay());
  const letters = weekdayLetters();
  const planned = new Set(preview.filter((d) => !d.rest).map((d) => d.dateISO));

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(10) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title="Your plan" onBack={() => navigation.goBack()} />

      <MascotSays size={80} mood="think" message="How much time? ⏰" />

      <View style={styles.block}>
        <Text style={styles.label}>Weeks</Text>
        <SegmentedControl options={WEEKS} value={weeks} onChange={setWeeks} accessibilityLabel={t('Weeks')} />
      </View>

      <View style={styles.block}>
        <Text style={styles.label}>Min / day</Text>
        <SegmentedControl
          options={MINUTES}
          value={minutesPerDay}
          onChange={setMinutes}
          label={(m) => `${m}′`}
          accessibilityLabel={t('Min / day')}
        />
      </View>

      <View style={styles.block}>
        <Text style={styles.label}>Days a week</Text>
        <SegmentedControl
          options={DAYS}
          value={days.length}
          onChange={(n) => {
            setDays(defaultPracticeDays(n));
            setNote(null);
          }}
          accessibilityLabel={t('Days a week')}
        />
      </View>

      {/* Which days: the next four weeks, practice days lit. */}
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <View style={styles.cardTitleRow}>
            <Icon name="calendar" size={18} color={colors.accent} weight={2} />
            <Text style={styles.cardTitle}>Practice days</Text>
          </View>
          <Text style={styles.cardRange}>
            {shortDate(weekStart)} – {shortDate(addDaysISO(weekStart, ROWS * 7 - 1))}
          </Text>
        </View>

        <View style={styles.weekRow}>
          {letters.map((letter, w) => (
            <DayToggle key={w} letter={letter} on={days.includes(w)} onPress={() => toggle(w)} />
          ))}
        </View>

        <View style={styles.grid}>
          {Array.from({ length: ROWS }, (_, r) => (
            <View key={r} style={styles.weekRow}>
              {Array.from({ length: 7 }, (_, c) => {
                const iso = addDaysISO(weekStart, r * 7 + c);
                const past = iso < today;
                const on = planned.has(iso);
                const isToday = iso === today;
                const day = Number(iso.slice(8));
                return (
                  <Pressable
                    key={c}
                    style={styles.cell}
                    onPress={() => toggle(c)}
                    disabled={past}
                    accessibilityLabel={shortDate(iso, { weekday: 'long', month: 'long', day: 'numeric' })}
                    accessibilityState={{ selected: on }}
                  >
                    <View style={[styles.date, on && styles.dateOn, isToday && styles.dateToday]}>
                      {day === 1 && <Text style={[styles.month, on && styles.monthOn]}>{shortDate(iso, { month: 'short' })}</Text>}
                      <Text style={[styles.dateText, on && styles.dateTextOn, past && styles.dateTextPast]}>{day}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <Text style={[styles.hint, note && styles.hintWarn]}>
          {note ?? t('Tap a day to switch it on or off. It repeats every week.')}
        </Text>

        <View style={styles.cardFoot}>
          <View>
            <Text style={styles.total}>{t('{n} sessions', { n: sessions })}</Text>
            <Text style={styles.totalMeta}>
              {t('{d} days a week · {m} min a day', { d: days.length, m: minutesPerDay })}
            </Text>
          </View>
          <View style={styles.footRight}>
            {items < 60 ? (
              <Text style={styles.tight}>⚠️ tight</Text>
            ) : (
              lastISO && <Text style={styles.totalMeta}>{t('Last day {date}', { date: shortDate(lastISO) })}</Text>
            )}
          </View>
        </View>
      </View>

      <View style={styles.later}>
        <Icon name="check" size={14} color={colors.success} weight={2.4} />
        <Text style={styles.laterText}>This can be edited later on.</Text>
      </View>

      <Pressable style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]} onPress={save}>
        <Text style={styles.ctaText}>{state.plan ? 'Save' : 'Start'}</Text>
      </Pressable>

      {state.plan && (
        <Pressable
          onPress={async () => {
            await setPlan(null);
            navigation.goBack();
          }}
        >
          <Text style={styles.destroy}>Delete plan</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

/** A weekday switch: a circle that fills and gives a small bounce when turned on. */
function DayToggle({ letter, on, onPress }: { letter: string; on: boolean; onPress: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scale.setValue(0.86);
    Animated.spring(scale, { toValue: 1, useNativeDriver: false, speed: 24, bounciness: 12 }).start();
  }, [on, scale]);
  return (
    <Pressable
      style={styles.cell}
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
    >
      <Animated.View style={[styles.toggle, on && styles.toggleOn, { transform: [{ scale }] }]}>
        <Text raw style={[styles.toggleText, on && styles.toggleTextOn]}>
          {letter}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const CELL = 38;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.warmBg },
  content: { paddingHorizontal: space(5), gap: space(5) },

  block: { gap: space(2.5) },
  label: { ...type.section },

  card: {
    padding: space(4),
    borderRadius: 16,
    backgroundColor: colors.cardHi,
    gap: space(3),
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.textHi },
  cardRange: { fontSize: 13, fontWeight: '600', color: colors.textMid },

  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', height: CELL + 4 },

  toggle: {
    width: CELL,
    height: CELL,
    borderRadius: CELL / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  toggleOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  toggleText: { fontSize: 14, fontWeight: '700', color: colors.textMid },
  toggleTextOn: { color: colors.onAccent },

  grid: {
    paddingTop: space(2),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  date: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateOn: { backgroundColor: colors.accentSoft },
  dateToday: { borderWidth: 1.5, borderColor: colors.textHi },
  dateText: { fontSize: 14, fontWeight: '600', color: colors.textMid },
  dateTextOn: { color: colors.accent, fontWeight: '800' },
  dateTextPast: { color: colors.textLow, opacity: 0.5 },
  month: { position: 'absolute', top: -9, fontSize: 9, fontWeight: '800', color: colors.textLow, letterSpacing: 0.3 },
  monthOn: { color: colors.accent },

  hint: { fontSize: 12.5, lineHeight: 18, color: colors.textMid, textAlign: 'center' },
  hintWarn: { color: colors.danger, fontWeight: '600' },

  cardFoot: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  footRight: { alignItems: 'flex-end' },
  total: { fontSize: 20, fontWeight: '800', color: colors.textHi, letterSpacing: -0.3 },
  totalMeta: { fontSize: 13, fontWeight: '600', color: colors.textMid, marginTop: 2 },
  tight: { fontSize: 13, fontWeight: '700', color: colors.accent },

  later: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(1.5), marginBottom: -space(2) },
  laterText: { fontSize: 13, fontWeight: '600', color: colors.textMid },

  cta: {
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPressed: { backgroundColor: colors.accentDeep },
  ctaText: { fontSize: 16, fontWeight: '700', color: colors.onAccent },
  destroy: { textAlign: 'center', fontSize: 13, color: colors.textLow, fontWeight: '600' },
});
