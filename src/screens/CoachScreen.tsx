import React, { useCallback, useMemo } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { openItem } from '../navigation/openItem';
import { ALL_LESSONS } from '../data/courses';
import { learnedNotes } from '../data/unlocks';
import { SONGS, notesUsed } from '../data/library';
import { UNITS } from '../data/curriculum';
import { drillsOfSkill } from '../data/drills';
import { buildPlan, currentDay } from '../data/plan';
import { accuracyBySkill, weakestSkills } from '../data/analytics';
import { useLocalState } from '../storage/useLocalState';
import { Icon } from '../components/ui/Icon';
import { Mascot } from '../components/Mascot';
import { colors, radius, space, type, SERIF } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Coach'>;

interface Suggestion {
  label: string;
  go: () => void;
}

/**
 * "What should I practise?" — suggestions built from the learner's own progress
 * rather than a chat model, so every row goes somewhere real in the app.
 */
export function CoachScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { state, reload } = useLocalState();

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  const suggestions = useMemo<Suggestion[]>(() => {
    const out: Suggestion[] = [];
    const learned = learnedNotes(state.attempts);
    const done = new Set(
      Object.keys(state.attempts).filter((k) => state.attempts[k].tries > 0)
    );

    // Today's plan first — if there is a plan, its answer beats every heuristic
    // below it, because the learner already told us how they want to spend the
    // twenty minutes.
    if (state.plan) {
      const day = currentDay(buildPlan(state.plan, accuracyBySkill(state.attempts)), done);
      const item = day?.items.find((it) => !done.has(it.refId));
      if (item) {
        out.push({
          label: `📅 ${item.title}`,
          go: () => openItem(navigation, item, 'replace'),
        });
      }
    }

    const nextLessonItem = ALL_LESSONS.find((l) => !done.has(l.id));
    if (nextLessonItem) {
      out.push({
        label: `▶️ ${nextLessonItem.title}`,
        go: () => navigation.replace('Practice', { lessonId: nextLessonItem.id }),
      });
    }

    // The checkpoint of whichever unit is furthest along but unclosed.
    const openUnit = UNITS.find(
      (u) =>
        u.checkpoint &&
        !done.has(u.checkpoint.id) &&
        u.lessons.filter((l) => done.has(l.id)).length >= Math.ceil(u.lessons.length * 0.6)
    );
    if (openUnit?.checkpoint) {
      out.push({
        label: `🏆 ${openUnit.checkpoint.title}`,
        go: () => navigation.replace('Practice', { checkpointId: openUnit.checkpoint!.id }),
      });
    }

    // Whichever skill is scoring lowest, and a drill that trains it.
    const weak = weakestSkills(state.attempts, 1)[0];
    if (weak) {
      const drill = drillsOfSkill(weak.skill.id).find((d) => !done.has(d.id))
        ?? drillsOfSkill(weak.skill.id)[0];
      if (drill) {
        out.push({
          label: `💪 ${weak.skill.label}`,
          go: () => openItem(navigation, { kind: 'drill', refId: drill.id }, 'replace'),
        });
      }
    }

    const playable = SONGS.filter((s) => notesUsed(s).every((n) => learned.has(n)));
    if (playable.length > 0) {
      const pick = playable[Math.floor(Math.random() * playable.length)];
      out.push({
        label: `🎵 ${pick.title}`,
        go: () => navigation.replace('SongDetail', { songId: pick.id }),
      });
    }

    out.push({
      label: '👆 3D fingerings',
      go: () => navigation.replace('InstrumentCourse'),
    });
    out.push({
      label: '🔧 Assembly',
      go: () => navigation.replace('Assembly'),
    });

    return out;
  }, [state, navigation]);

  return (
    <View style={styles.container}>
      <View style={[styles.top, { paddingTop: insets.top + space(2) }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={14} style={styles.close}>
          <Text style={styles.closeIcon}>✕</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space(8) }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.halo}>
          <View style={styles.spot} />
          <Mascot size={170} mood="think" />
        </View>

        <Text style={styles.question}>Practice what?</Text>

        {suggestions.map((s) => (
          <Pressable
            key={s.label}
            onPress={s.go}
            style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
          >
            <Text style={styles.chipText}>{s.label}</Text>
            <Icon name="chevron" size={16} color={colors.textLow} weight={2} />
          </Pressable>
        ))}

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.ink },
  top: { paddingHorizontal: space(5) },
  close: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: { color: colors.paper, fontSize: 15, fontWeight: '700' },

  body: { paddingHorizontal: space(6), alignItems: 'stretch' },
  halo: { alignSelf: 'center', marginTop: space(4), width: 200, height: 190, alignItems: 'center', justifyContent: 'center' },
  spot: { position: 'absolute', width: 170, height: 170, borderRadius: 85, backgroundColor: colors.accentSoft },

  question: {
    fontFamily: SERIF,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    color: colors.paper,
    textAlign: 'center',
    marginTop: space(4),
    marginBottom: space(7),
  },

  chip: {
    minHeight: 56,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.cardHi,
    borderBottomWidth: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space(2),
    paddingHorizontal: space(5),
    paddingVertical: space(3),
    marginBottom: space(3),
  },
  chipPressed: { borderBottomWidth: 2, marginTop: 2, backgroundColor: colors.card },
  chipText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.textHi },

  note: { ...type.micro, color: 'rgba(255,255,255,0.4)', textAlign: 'center', marginTop: space(5), letterSpacing: 0 },
});
