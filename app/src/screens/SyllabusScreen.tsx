import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ExperienceLevel, RootStackParamList } from '../navigation/types';
import { openItem } from '../navigation/openItem';
import { useLocalState } from '../storage/useLocalState';
import {
  CHECKPOINT_BY_ID,
  LEVELS,
  LEVEL_LABEL,
  nextOnPath,
  skillOfLesson,
  unitItemIds,
  unitsOfLevel,
  type Unit,
} from '../data/curriculum';
import { findLesson } from '../data/courses';
import { SONG_BY_ID } from '../data/library';
import { DOMAIN_ICON, UNIT_COLORS } from '../data/domainStyle';
import { Icon, type IconName } from '../components/ui/Icon';
import { GoalRing } from '../components/ui/game';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Mascot, type MascotMood } from '../components/Mascot';
import { useFrameSize } from '../hooks/useFrameSize';
import { useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Syllabus'>;

const LEVEL_COLOR: Record<ExperienceLevel, string> = { beginner: '#6EE7B7', intermediate: '#7CC4FF', pro: '#C9A7FF' };
const LEVEL_MOOD: Record<ExperienceLevel, MascotMood> = { beginner: 'wave', intermediate: 'play', pro: 'cheer' };

/**
 * The course map: three levels, each a shelf of unit tiles.
 *
 * A tile shows one unit: its colour, how full it is, and a dot per lesson.
 * Tapping a tile turns it over into its lessons as round buttons, the same
 * buttons as on the Home path, so anything already open can be started from
 * here. Levels above the learner's own are shown, locked.
 */
export function SyllabusScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const { width } = useFrameSize();
  const { state, reload } = useLocalState();
  const level: ExperienceLevel = state.level ?? 'beginner';
  const attempts = state.attempts;
  const isDone = useCallback((key: string) => (attempts[key]?.tries ?? 0) > 0, [attempts]);
  const nextKey = useMemo(() => nextOnPath(level, attempts), [level, attempts]);
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  const tileW = (Math.min(width, 520) - space(4) * 2 - space(3)) / 2;
  const mine = LEVELS.indexOf(level);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(10) }]}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title={t('Course map')} onBack={() => navigation.goBack()} />

      {LEVELS.map((lv, li) => {
        const units = unitsOfLevel(lv);
        const ids = units.flatMap(unitItemIds);
        const done = ids.filter(isDone).length;
        const locked = li > mine;
        const passed = li < mine;
        const tint = LEVEL_COLOR[lv];
        return (
          <View key={lv} style={styles.level}>
            <View style={[styles.banner, { backgroundColor: locked ? colors.card : tint }]}>
              <View style={{ flex: 1, gap: space(1) }}>
                <Text style={[styles.bannerName, locked && { color: colors.textHi }]}>{t(LEVEL_LABEL[lv])}</Text>
                <Text style={[styles.bannerMeta, locked && { color: colors.textMid }]}>
                  {locked
                    ? t('Opens when you finish {level}', { level: t(LEVEL_LABEL[LEVELS[li - 1]]) })
                    : passed
                      ? t('You started above this level')
                      : t('{done} of {total} lessons', { done, total: ids.length })}
                </Text>
              </View>
              {locked ? (
                <View style={styles.bannerLock}>
                  <Icon name="lock" size={22} color={colors.textMid} weight={2.2} />
                </View>
              ) : (
                <Mascot size={74} mood={LEVEL_MOOD[lv]} />
              )}
            </View>

            <View style={styles.grid}>
              {units.map((unit, ui) => (
                <UnitTile
                  key={unit.id}
                  unit={unit}
                  index={ui}
                  width={tileW}
                  locked={locked}
                  isDone={isDone}
                  nextKey={lv === level ? nextKey : null}
                  open={open === unit.id}
                  onToggle={() => setOpen((k) => (k === unit.id ? null : unit.id))}
                  onStart={(kind, refId) => openItem(navigation, { kind, refId })}
                  freePlay={passed}
                />
              ))}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

function UnitTile({
  unit,
  index,
  width,
  locked,
  isDone,
  nextKey,
  open,
  onToggle,
  onStart,
  freePlay,
}: {
  unit: Unit;
  index: number;
  width: number;
  locked: boolean;
  isDone: (key: string) => boolean;
  /** The one lesson that is next on this level's path, if this is the learner's level. */
  nextKey: string | null;
  open: boolean;
  onToggle: () => void;
  onStart: (kind: 'lesson' | 'checkpoint', refId: string) => void;
  /** A level below the learner's own: everything in it can be played. */
  freePlay: boolean;
}) {
  const t = useT();
  const color = UNIT_COLORS[index % UNIT_COLORS.length];
  const ids = unitItemIds(unit);
  const done = ids.filter(isDone).length;
  const wobble = useRef(new Animated.Value(0)).current;

  const press = () => {
    if (!locked) return onToggle();
    wobble.setValue(0);
    Animated.sequence(
      [1, -1, 0.5, 0].map((v) => Animated.timing(wobble, { toValue: v, duration: 60, easing: Easing.out(Easing.quad), useNativeDriver: true }))
    ).start();
  };

  if (open && !locked) {
    return (
      <View style={[styles.tray, { borderColor: color }]}>
        <Pressable onPress={onToggle} style={styles.trayHead} accessibilityRole="button">
          <Text style={styles.trayTitle} numberOfLines={1}>
            {unit.title}
          </Text>
          <Icon name="close" size={18} color={colors.textMid} weight={2.2} />
        </Pressable>
        <View style={styles.trayNodes}>
          {ids.map((id) => {
            const cp = CHECKPOINT_BY_ID[id];
            const lesson = cp ? undefined : findLesson(id);
            const finished = isDone(id);
            const playable = freePlay || finished || id === nextKey;
            const icon: IconName = finished
              ? 'check'
              : !playable
                ? 'lock'
                : cp
                  ? 'trophy'
                  : SONG_BY_ID[id]
                    ? 'play'
                    : DOMAIN_ICON[skillOfLesson(id)?.domain ?? 'fingering'];
            return (
              <Pressable
                key={id}
                disabled={!playable}
                onPress={() => onStart(cp ? 'checkpoint' : 'lesson', id)}
                style={styles.trayNode}
                accessibilityRole="button"
                accessibilityLabel={cp?.title ?? lesson?.title}
              >
                {({ pressed }) => (
                  <>
                    <View
                      style={[
                        styles.disc,
                        playable ? { backgroundColor: color, borderBottomColor: 'rgba(0,0,0,0.28)' } : styles.discLocked,
                        pressed && styles.discPressed,
                      ]}
                    >
                      <Icon name={icon} size={22} color={playable ? colors.onAccent : colors.textLow} weight={finished ? 3 : 2.1} />
                    </View>
                    <Text style={[styles.nodeLabel, !playable && { color: colors.textLow }]} numberOfLines={2}>
                      {cp ? t('Check-in') : lesson?.title}
                    </Text>
                  </>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <Animated.View style={{ width, transform: [{ translateX: wobble.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) }] }}>
      <Pressable onPress={press} accessibilityRole="button" accessibilityState={{ disabled: locked }}>
        {({ pressed }) => (
          <View style={[styles.tile, locked ? styles.tileLocked : { backgroundColor: color, borderBottomColor: 'rgba(0,0,0,0.25)' }, pressed && styles.tilePressed]}>
            <View style={styles.tileTop}>
              <Text style={[styles.tileNo, locked && { color: colors.textLow }]}>{index + 1}</Text>
              {locked ? (
                <Icon name="lock" size={20} color={colors.textLow} weight={2.2} />
              ) : (
                <GoalRing value={done / ids.length} size={40} stroke={5} color={colors.onAccent}>
                  {done === ids.length && <Icon name="check" size={16} color={colors.onAccent} weight={3} />}
                </GoalRing>
              )}
            </View>
            <Text style={[styles.tileTitle, locked && { color: colors.textMid }]} numberOfLines={2}>
              {unit.title}
            </Text>
            <View style={styles.dots}>
              {ids.map((id) => (
                <View
                  key={id}
                  style={[styles.dot, locked ? styles.dotLocked : isDone(id) ? styles.dotDone : id === nextKey ? styles.dotNext : null]}
                />
              ))}
            </View>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(6) },

  level: { gap: space(3) },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 92,
    paddingLeft: space(5),
    paddingRight: space(3),
    paddingVertical: space(2),
    borderRadius: radius.xl,
  },
  bannerName: { fontFamily: DISPLAY, fontSize: 26, fontWeight: '800', letterSpacing: -0.4, color: colors.onAccent },
  bannerMeta: { fontSize: 14, fontWeight: '700', color: 'rgba(17,17,17,0.72)' },
  bannerLock: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center', marginRight: space(2) },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3) },
  tile: {
    height: 150,
    padding: space(4),
    borderRadius: radius.xl,
    borderBottomWidth: 6,
    justifyContent: 'space-between',
  },
  tileLocked: { backgroundColor: colors.card, borderBottomColor: colors.lockedEdge },
  tilePressed: { borderBottomWidth: 2, marginTop: 4 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 40 },
  tileNo: { fontFamily: DISPLAY, fontSize: 30, fontWeight: '800', color: 'rgba(17,17,17,0.55)' },
  tileTitle: { fontFamily: DISPLAY, fontSize: 17, lineHeight: 21, fontWeight: '800', color: colors.onAccent },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { flex: 1, maxWidth: 18, height: 6, borderRadius: 3, backgroundColor: 'rgba(17,17,17,0.2)' },
  dotDone: { backgroundColor: colors.onAccent },
  dotNext: { backgroundColor: '#FFFFFF' },
  dotLocked: { backgroundColor: colors.cardTop },

  tray: { width: '100%', padding: space(4), borderRadius: radius.xl, borderWidth: 2, backgroundColor: colors.card, gap: space(4) },
  trayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(3), minHeight: 28 },
  trayTitle: { flex: 1, fontFamily: DISPLAY, fontSize: 19, fontWeight: '800', color: colors.textHi },
  trayNodes: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space(4) },
  trayNode: { width: '25%', alignItems: 'center', gap: space(2), paddingHorizontal: 2 },
  disc: { width: 56, height: 56, borderRadius: 28, borderBottomWidth: 5, alignItems: 'center', justifyContent: 'center' },
  discLocked: { backgroundColor: colors.lockedFace, borderBottomColor: colors.lockedEdge },
  discPressed: { borderBottomWidth: 1, marginTop: 4 },
  nodeLabel: { fontSize: 12, lineHeight: 15, fontWeight: '700', color: colors.textHi, textAlign: 'center' },
});
