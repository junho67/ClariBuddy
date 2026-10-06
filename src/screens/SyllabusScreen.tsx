import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useLocalState } from '../storage/useLocalState';
import { UNITS } from '../data/curriculum';
import { UNIT_COLORS } from '../data/domainStyle';
import { masteryOf, MASTERY_COLOR, MASTERY_LABEL } from '../data/mastery';
import { OUTFIT_STEPS } from '../components/hazel/outfit';
import { Icon } from '../components/ui/Icon';
import { ChunkyCard, MasteryBadge } from '../components/ui/game';
import { Meter } from '../components/ui/study';
import { MascotSays } from '../components/Mascot';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Syllabus'>;

/**
 * The whole course on one page.
 *
 * One coloured card per unit — the same colours as the path — with how far
 * along it is and what finishing it earns Hazel. Tap a unit to see its
 * lessons; the check-in at the end opens once most of the unit is done.
 */
export function SyllabusScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { state, reload } = useLocalState();
  const isDone = useCallback((key: string) => (state.attempts[key]?.tries ?? 0) > 0, [state.attempts]);

  // Open the unit you're working on.
  const current = UNITS.find((u) => !u.lessons.every((l) => isDone(l.id)) || (u.checkpoint && !isDone(u.checkpoint.id)));
  const [open, setOpen] = useState<string | null>(current?.id ?? UNITS[0]?.id ?? null);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  const totals = useMemo(() => {
    const items = UNITS.flatMap((u) => [...u.lessons.map((l) => l.id), ...(u.checkpoint ? [u.checkpoint.id] : [])]);
    return { total: items.length, done: items.filter(isDone).length };
  }, [isDone]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(10) }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topRow}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10} style={styles.iconBtn}>
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <Text style={styles.h1}>Course</Text>
        <View style={{ width: 40 }} />
      </View>

      <MascotSays
        size={80}
        mood={totals.done === totals.total ? 'cheer' : 'point'}
        message={
          totals.done === totals.total
            ? 'All done! 👑'
            : `${totals.done}/${totals.total} done`
        }
      >
        <Meter value={totals.total ? totals.done / totals.total : 0} height={10} />
      </MascotSays>

      {UNITS.map((unit, ui) => {
        const expanded = open === unit.id;
        const color = UNIT_COLORS[ui % UNIT_COLORS.length];
        const lessonsDone = unit.lessons.filter((l) => isDone(l.id)).length;
        const gateOpen = lessonsDone >= Math.ceil(unit.lessons.length * 0.6);
        const items = unit.lessons.length + (unit.checkpoint ? 1 : 0);
        const done = lessonsDone + (unit.checkpoint && isDone(unit.checkpoint.id) ? 1 : 0);
        const reward = OUTFIT_STEPS[ui];
        return (
          <View key={unit.id} style={styles.unit}>
            <Pressable onPress={() => setOpen(expanded ? null : unit.id)}>
              {({ pressed }) => (
                <View style={[styles.unitCard, { backgroundColor: color }, pressed && styles.unitPressed]}>
                  <View style={{ flex: 1, gap: space(1) }}>
                    <Text style={styles.unitKicker}>UNIT {ui + 1}</Text>
                    <Text style={styles.unitTitle}>{unit.title}</Text>
                    <View style={styles.unitBar}>
                      <View style={[styles.unitBarFill, { width: `${(done / items) * 100}%` }]} />
                    </View>
                    <Text style={styles.unitMeta}>
                      {done}/{items}{reward ? '  🎁' : ''}
                    </Text>
                  </View>
                  <View style={{ transform: [{ rotate: expanded ? '90deg' : '0deg' }] }}>
                    <Icon name="chevron" size={20} color={colors.onAccent} weight={2.4} />
                  </View>
                </View>
              )}
            </Pressable>

            {expanded && (
              <View style={styles.unitBody}>
                {unit.lessons.map((lesson, li) => {
                  const m = masteryOf(state.attempts[lesson.id]);
                  return (
                    <ChunkyCard
                      key={lesson.id}
                      onPress={() => navigation.navigate('Practice', { lessonId: lesson.id })}
                      style={styles.lesson}
                    >
                      <MasteryBadge level={m} size={26} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lessonTitle} numberOfLines={1}>
                          {li + 1}. {lesson.title}
                        </Text>
                        {m !== 'new' && (
                          <Text style={[styles.lessonMeta, { color: MASTERY_COLOR[m] }]} numberOfLines={1}>
                            {MASTERY_LABEL[m]}
                          </Text>
                        )}
                      </View>
                    </ChunkyCard>
                  );
                })}

                {unit.checkpoint && (
                  <ChunkyCard
                    onPress={gateOpen ? () => navigation.navigate('Practice', { checkpointId: unit.checkpoint!.id }) : undefined}
                    color={gateOpen ? color : colors.cardHi}
                    style={styles.lesson}
                  >
                    <View style={[styles.trophy, { backgroundColor: gateOpen ? color : colors.cardHi }]}>
                      <Icon name={gateOpen ? 'trophy' : 'lock'} size={16} color={gateOpen ? colors.onAccent : colors.textLow} weight={2.2} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lessonTitle} numberOfLines={1}>
                        {unit.checkpoint.title}
                      </Text>
                      <Text style={styles.lessonMeta} numberOfLines={2}>
                        {isDone(unit.checkpoint.id) ? '✅' : gateOpen ? '🏆' : `🔒 ${lessonsDone}/${Math.ceil(unit.lessons.length * 0.6)}`}
                      </Text>
                    </View>
                  </ChunkyCard>
                )}
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(5) },

  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  back: { fontSize: 28, lineHeight: 30, color: colors.textHi, fontWeight: '600', marginTop: -3 },
  h1: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.textHi },

  unit: { gap: space(3) },
  unitCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(5),
    borderRadius: radius.xl,
    borderBottomWidth: 5,
    borderBottomColor: 'rgba(0,0,0,0.25)',
  },
  unitPressed: { borderBottomWidth: 2, marginTop: 3 },
  unitKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: 'rgba(17,17,17,0.6)' },
  unitTitle: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.onAccent },
  unitBar: { height: 10, borderRadius: 5, backgroundColor: 'rgba(17,17,17,0.18)', overflow: 'hidden', marginTop: space(2) },
  unitBarFill: { height: '100%', borderRadius: 5, backgroundColor: colors.onAccent },
  unitMeta: { fontSize: 12, fontWeight: '700', color: 'rgba(17,17,17,0.7)', marginTop: space(1) },

  unitBody: { gap: space(2.5) },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  lessonTitle: { fontSize: 15, fontWeight: '800', color: colors.textHi },
  lessonMeta: { fontSize: 12, fontWeight: '600', color: colors.textLow, marginTop: 2 },
  trophy: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
