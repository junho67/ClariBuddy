import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text, TextInput } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { openItem } from '../navigation/openItem';
import { useLocalState } from '../storage/useLocalState';
import { DOMAINS, SKILLS, SKILL_BY_ID, type DomainId } from '../data/curriculum';
import { DRILLS, type Drill } from '../data/drills';
import { DOMAIN_COLOR, DOMAIN_ICON } from '../data/domainStyle';
import { masteryOf, MASTERY_COLOR, MASTERY_LABEL, type Mastery } from '../data/mastery';
import { Icon } from '../components/ui/Icon';
import { ChunkyCard, IconBubble, MasteryBadge } from '../components/ui/game';
import { MascotSays } from '../components/Mascot';
import { colors, radius, space, type, DISPLAY } from '../theme/theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Filter = 'all' | 'new' | 'practice' | 'mastered';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'practice', label: 'Practice' },
  { id: 'mastered', label: 'Mastered' },
];

/**
 * Drills, skill by skill.
 *
 * Each skill is a card with a row of mastery squares — one per drill — so the
 * whole page reads at a glance: what's untouched, what's shaky, what's done.
 * Every drill climbs the same ladder, from Attempted up to Mastered.
 */
export function BankScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const { state, reload } = useLocalState();

  const [domain, setDomain] = useState<DomainId | 'all'>('all');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  const level = useCallback((d: Drill): Mastery => masteryOf(state.attempts[d.id]), [state.attempts]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DRILLS.filter((d) => {
      if (domain !== 'all' && d.domain !== domain) return false;
      const m = level(d);
      if (filter === 'new' && m !== 'new') return false;
      if (filter === 'mastered' && m !== 'mastered') return false;
      if (filter === 'practice' && (m === 'new' || m === 'mastered')) return false;
      if (q && !`${d.title} ${SKILL_BY_ID[d.skillId]?.label ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [domain, filter, query, level]);

  /** Grouped by skill so the page reads like a syllabus, not a heap. */
  const groups = useMemo(() => {
    const map = new Map<string, Drill[]>();
    for (const d of list) map.set(d.skillId, [...(map.get(d.skillId) ?? []), d]);
    // Fingering first, then reading, rhythm, tone — the order the course teaches them.
    const rank = (id: string) => SKILLS.findIndex((x) => x.id === id);
    return Array.from(map.entries()).sort((x, y) => rank(x[0]) - rank(y[0]));
  }, [list]);

  const mastered = DRILLS.filter((d) => level(d) === 'mastered').length;
  const shaky = DRILLS.filter((d) => level(d) === 'attempted' || level(d) === 'familiar');
  const tried = DRILLS.some((d) => level(d) !== 'new');

  const hazel = !tried ? 'Pick any! 🎯' : shaky.length ? 'Almost there! 💪' : 'Try new ones! 🎉';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space(3), paddingBottom: space(10) }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headRow}>
        <Text style={styles.h1}>Drills</Text>
        <View style={styles.headRight}>
          <View style={styles.masteredPill}>
            <MasteryBadge level="mastered" size={16} />
            <Text style={styles.masteredText}>
              {mastered}/{DRILLS.length}
            </Text>
          </View>
          <Pressable onPress={() => setSearching((v) => !v)} hitSlop={8} style={styles.searchBtn}>
            <Icon name="search" size={18} color={colors.textHi} weight={2} />
          </Pressable>
        </View>
      </View>

      {searching && (
        <View style={styles.searchRow}>
          <Icon name="search" size={16} color={colors.textLow} weight={1.8} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Find a note or skill"
            placeholderTextColor={colors.textLow}
            style={styles.search}
          />
        </View>
      )}

      <MascotSays size={78} mood={!tried ? 'wave' : shaky.length ? 'point' : 'cheer'} message={hazel} />

      {/* Areas, as big friendly tabs. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.areas} style={styles.bleed}>
        <AreaTab label="All" icon="target" color={colors.accent} active={domain === 'all'} onPress={() => setDomain('all')} />
        {DOMAINS.map((d) => (
          <AreaTab
            key={d.id}
            label={d.label}
            icon={DOMAIN_ICON[d.id]}
            color={DOMAIN_COLOR[d.id]}
            active={domain === d.id}
            onPress={() => setDomain(d.id)}
          />
        ))}
      </ScrollView>

      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Pressable key={f.id} onPress={() => setFilter(f.id)} style={[styles.filter, filter === f.id && styles.filterOn]}>
            <Text style={[styles.filterText, filter === f.id && styles.filterTextOn]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>

      {groups.length === 0 && (
        <MascotSays size={70} mood="think" message="Nothing here 🤔" />
      )}

      {groups.map(([skillId, drills]) => {
        const skill = SKILL_BY_ID[skillId];
        const tint = skill ? DOMAIN_COLOR[skill.domain] : colors.accent;
        return (
          <View key={skillId} style={styles.group}>
            <View style={styles.skillHead}>
              <IconBubble icon={skill ? DOMAIN_ICON[skill.domain] : 'note'} color={tint} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.skillName}>{skill?.label ?? skillId}</Text>
                <View style={styles.skillSquares}>
                  {drills.map((d) => (
                    <MasteryBadge key={d.id} level={level(d)} size={14} />
                  ))}
                </View>
              </View>
            </View>

            {drills.map((d) => {
              const m = level(d);
              return (
                <ChunkyCard key={d.id} onPress={() => openItem(nav, { kind: 'drill', refId: d.id })} style={styles.drill}>
                  <MasteryBadge level={m} size={28} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.drillTitle} numberOfLines={1}>
                      {d.title}
                    </Text>
                    <Text style={[styles.drillMeta, m !== 'new' && { color: MASTERY_COLOR[m] }]}>
                      {m === 'new' ? `${'●'.repeat(d.difficulty)}${'○'.repeat(3 - d.difficulty)}  ${d.minutes}′` : MASTERY_LABEL[m]}
                    </Text>
                  </View>
                  <View style={[styles.play, { backgroundColor: tint }]}>
                    <Icon name="play" size={14} color={colors.onAccent} fill={colors.onAccent} weight={1.5} />
                  </View>
                </ChunkyCard>
              );
            })}
          </View>
        );
      })}

      {/* The ladder, explained once, at the bottom. */}
      <View style={styles.legend}>
        {(['attempted', 'familiar', 'proficient', 'mastered'] as Mastery[]).map((m) => (
          <View key={m} style={styles.legendItem}>
            <MasteryBadge level={m} size={14} />
            <Text style={styles.legendText}>{MASTERY_LABEL[m]}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function AreaTab({
  label,
  icon,
  color,
  active,
  onPress,
}: {
  label: string;
  icon: React.ComponentProps<typeof IconBubble>['icon'];
  color: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress}>
      <View style={[styles.area, active && { borderColor: color, backgroundColor: `${color}22` }]}>
        <IconBubble icon={icon} color={color} size={30} />
        <Text style={[styles.areaText, active && { color }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(4) },
  bleed: { marginHorizontal: -space(4) },

  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h1: { ...type.title },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  masteredPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1.5),
    paddingHorizontal: space(3),
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.cardHi,
  },
  masteredText: { fontSize: 13, fontWeight: '800', color: colors.textHi },
  searchBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.cardHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    height: 44,
    paddingHorizontal: space(3),
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.cardHi,
  },
  search: { flex: 1, color: colors.textHi, fontSize: 15, padding: 0 },

  areas: { paddingHorizontal: space(4), gap: space(2) },
  area: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    paddingLeft: space(1.5),
    paddingRight: space(4),
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.cardHi,
  },
  areaText: { fontSize: 14, fontWeight: '800', color: colors.textMid },

  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  filter: { paddingHorizontal: space(3), height: 30, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.card },
  filterOn: { backgroundColor: colors.textHi },
  filterText: { fontSize: 13, fontWeight: '700', color: colors.textMid },
  filterTextOn: { color: colors.onAccent },

  group: { gap: space(2.5), marginTop: space(3) },
  skillHead: { flexDirection: 'row', alignItems: 'center', gap: space(3), marginBottom: space(1) },
  skillName: { fontFamily: DISPLAY, fontSize: 19, fontWeight: '800', color: colors.textHi },
  skillSquares: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: space(1.5) },

  drill: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  drillTitle: { fontSize: 15, fontWeight: '700', color: colors.textHi },
  drillMeta: { fontSize: 12, fontWeight: '700', color: colors.textLow, marginTop: 2 },
  play: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },

  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space(4),
    marginTop: space(4),
    paddingTop: space(4),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineHi,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  legendText: { fontSize: 12, fontWeight: '600', color: colors.textLow },
});
