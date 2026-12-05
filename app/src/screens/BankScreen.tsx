import React, { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/ui/Text';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { openItem } from '../navigation/openItem';
import { useLocalState } from '../storage/useLocalState';
import { loadWarmUpDay, warmedUpToday } from '../storage/warmup';
import { DRILLS, type Drill } from '../data/drills';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { learnedNotes } from '../data/unlocks';
import { masteryOf, MASTERY_ORDER, type Mastery } from '../data/mastery';
import { Icon, type IconName } from '../components/ui/Icon';
import { GoalRing } from '../components/ui/game';
import { Mascot } from '../components/Mascot';
import { useFrameSize } from '../hooks/useFrameSize';
import { useT } from '../i18n';
import { TabBack } from '../navigation/TabBack';
import { colors, radius, concentric, space, type, DISPLAY } from '../theme/theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;

// ---------------------------------------------------------------------------
// How the drills are laid out
// ---------------------------------------------------------------------------

interface DrillSet {
  id: string;
  title: string;
  icon: IconName;
  skills: string[];
}

interface Section {
  title: string;
  color: string;
  edge: string;
  sets: DrillSet[];
}

/** Three shelves, each a grid of skill tiles. Every drill lands in exactly one tile. */
const SECTIONS: Section[] = [
  {
    title: 'Notes and keys',
    color: '#C9A7FF',
    edge: '#8E68CC',
    sets: [
      { id: 'left3', title: 'Left-hand three', icon: 'hand', skills: ['f-left3'] },
      { id: 'five', title: 'Five notes', icon: 'hand', skills: ['f-five'] },
      { id: 'side', title: 'Side keys', icon: 'clarinet', skills: ['f-side'] },
      { id: 'pinky', title: 'Pinky keys', icon: 'clarinet', skills: ['f-pinky'] },
      { id: 'low', title: 'Low register', icon: 'clarinet', skills: ['f-low'] },
      { id: 'sharps', title: 'Sharps & flats', icon: 'note', skills: ['f-accidentals'] },
    ],
  },
  {
    title: 'Reading and rhythm',
    color: '#7CC4FF',
    edge: '#3F86C4',
    sets: [
      { id: 'leaps', title: 'Leaps', icon: 'note', skills: ['r-leap'] },
      { id: 'reading', title: 'Sight reading', icon: 'sheet', skills: ['r-staff', 'r-ledger'] },
      { id: 'beat', title: 'Rhythm', icon: 'clef', skills: ['y-quarter', 'y-long'] },
    ],
  },
  {
    title: 'Sound',
    color: '#6EE7B7',
    edge: '#2FA57A',
    sets: [
      { id: 'tones', title: 'Long tones', icon: 'breath', skills: ['t-air', 't-embouchure'] },
      { id: 'tongue', title: 'Tonguing', icon: 'mic', skills: ['t-attack'] },
    ],
  },
  {
    title: 'Expression',
    color: '#FF9EC4',
    edge: '#C9608A',
    sets: [
      { id: 'articulation', title: 'Articulation', icon: 'bolt', skills: ['e-articulation'] },
      { id: 'slurs', title: 'Slurs', icon: 'swap', skills: ['e-slur'] },
      { id: 'dynamics', title: 'Dynamics', icon: 'spark', skills: ['e-dynamics'] },
    ],
  },
];

/** The shape of a drill, read from its id, which is what its picture shows. */
type Shape = 'hold' | 'switch' | 'run' | 'leap' | 'shuffle' | 'beat' | 'tongue' | 'read' | 'articulate' | 'slur' | 'dynamics';

function shapeOf(d: Drill): Shape {
  const id = d.id;
  if (d.skillId === 'e-articulation') return 'articulate';
  if (d.skillId === 'e-slur') return 'slur';
  if (d.skillId === 'e-dynamics') return 'dynamics';
  if (id.startsWith('d-hold') || id.startsWith('d-embouchure')) return 'hold';
  if (id.startsWith('d-alt')) return 'switch';
  if (id.startsWith('d-run')) return 'run';
  if (id.startsWith('d-leap')) return 'leap';
  if (id.startsWith('d-recall')) return 'shuffle';
  if (id.startsWith('d-quarter') || id.startsWith('d-long')) return 'beat';
  if (id.startsWith('d-attack')) return 'tongue';
  return 'read';
}

const SHAPE_LABEL: Record<Shape, string> = {
  hold: 'Hold it',
  switch: 'Switch',
  run: 'Up and down',
  leap: 'Leap',
  shuffle: 'Shuffled',
  beat: 'Keep the beat',
  tongue: 'Tonguing',
  read: 'Sight reading',
  articulate: 'Articulation',
  slur: 'Slurs',
  dynamics: 'Dynamics',
};

/** Printed-music marks, as text, for the drill pictures. */
const ART_GLYPH = { staccato: '•', accent: '>', tenuto: '—' } as const;
const DYN_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' });

/** A drill card, set in its tray (radius.xl, 2pt border, 16pt inset). */
const CARD_RADIUS = concentric(radius.xl, 2 + space(4));

/** The tuner tile's darker underside. */
const SKY_EDGE = '#2F74C6';

const distinct = (notes: string[]) => [...new Set(notes)];
const short = (n: string) => FINGERING_BY_NOTE[n]?.label ?? n;
/** 0 to 4 steps up the mastery ladder. */
const rung = (m: Mastery) => MASTERY_ORDER.indexOf(m);

/**
 * Drills, as a practice hub.
 *
 * Two tiles open a session: the tuner, and the first play of the day (tune,
 * a few short drills, then ready). Under them, one card says what to practice next and why: a drill that went
 * wrong last time, else something new, else one clean run from mastered.
 * Under it, every skill is a tile with a ring that fills as its drills are
 * mastered; tap a tile to open its drills as a row of cards, each drawn as
 * what you will play. Drills with notes you haven't learned yet are locked.
 */
export function BankScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const t = useT();
  const { width } = useFrameSize();
  const { state, reload } = useLocalState();
  const [open, setOpen] = useState<string | null>(null);
  const [warmDay, setWarmDay] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void reload();
      void loadWarmUpDay().then(setWarmDay);
    }, [reload])
  );
  const ready = warmedUpToday(warmDay);

  const learned = useMemo(() => learnedNotes(state.attempts, state.level), [state.attempts, state.level]);
  const mastery = useCallback((d: Drill): Mastery => masteryOf(state.attempts[d.id]), [state.attempts]);
  const missingOf = useCallback((d: Drill) => distinct(d.notes).filter((n) => !learned.has(n)), [learned]);
  const isOpen = useCallback((d: Drill) => missingOf(d).length === 0, [missingOf]);

  const drillsOf = useCallback((set: DrillSet) => DRILLS.filter((d) => set.skills.includes(d.skillId)), []);

  const mastered = DRILLS.filter((d) => mastery(d) === 'mastered').length;

  /** What to practice now, and the reason to give. */
  const pick = useMemo(() => {
    const unlocked = DRILLS.filter(isOpen);
    const by = (ms: Mastery[]) => unlocked.filter((d) => ms.includes(mastery(d)));
    const oldest = (a: Drill, b: Drill) => (state.attempts[a.id]?.lastAt ?? '').localeCompare(state.attempts[b.id]?.lastAt ?? '');
    const shaky = by(['attempted', 'familiar']).sort(oldest);
    if (shaky.length) return { drill: shaky[0], why: t('Fix a weak spot'), mood: 'think' as const };
    const fresh = by(['new']).sort((a, b) => a.difficulty - b.difficulty);
    if (fresh.length) return { drill: fresh[0], why: t('Try something new'), mood: 'point' as const };
    const near = by(['proficient']).sort(oldest);
    if (near.length) return { drill: near[0], why: t('One clean run to master it'), mood: 'play' as const };
    return null;
  }, [isOpen, mastery, state.attempts, t]);

  const start = (d: Drill) => openItem(nav, { kind: 'drill', refId: d.id });
  const tileW = (Math.min(width, 560) - space(4) * 2 - space(3)) / 2;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space(3), paddingBottom: space(10) }]}
      showsVerticalScrollIndicator={false}
    >
      <TabBack />
      <View style={styles.headRow}>
        <Text style={styles.h1}>{t('Drills')}</Text>
        <View style={styles.crownPill} accessibilityLabel={t('{n} of {total} mastered', { n: mastered, total: DRILLS.length })}>
          <Icon name="crown" size={16} color={colors.accent} weight={2.2} />
          <Text style={styles.crownText}>
            {mastered}/{DRILLS.length}
          </Text>
        </View>
      </View>

      {/* Start of a session: the tuner, or the whole first-play warm-up. */}
      <View style={styles.row}>
        <Pressable onPress={() => nav.navigate('Tuner')} accessibilityRole="button" accessibilityLabel={t('Tuning')}>
          {({ pressed }) => (
            <View style={[styles.startTile, { width: tileW, backgroundColor: colors.sky, borderBottomColor: SKY_EDGE }, pressed && styles.tilePressed]}>
              <View style={styles.startIcon}>
                <Icon name="mic" size={22} color={colors.onAccent} weight={2.2} />
              </View>
              <View>
                <Text style={styles.tileTitle}>Tuning</Text>
                <Text style={styles.startSub}>Check your pitch</Text>
              </View>
            </View>
          )}
        </Pressable>
        <Pressable
          onPress={() => nav.navigate('WarmUp', { drillId: pick?.drill.id })}
          accessibilityRole="button"
          accessibilityLabel={t('First play today')}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.startTile,
                { width: tileW },
                ready ? { backgroundColor: colors.success, borderBottomColor: colors.successEdge } : { backgroundColor: colors.accent, borderBottomColor: colors.accentEdge },
                pressed && styles.tilePressed,
              ]}
            >
              <View style={styles.startIcon}>
                <Icon name={ready ? 'check' : 'breath'} size={22} color={colors.onAccent} weight={2.4} />
              </View>
              <View>
                <Text style={styles.tileTitle}>First play today</Text>
                <Text style={styles.startSub}>{ready ? 'Ready for today' : 'Tune · Drills · Ready'}</Text>
              </View>
            </View>
          )}
        </Pressable>
      </View>

      {/* What to do next. */}
      {pick ? (
        <Pressable onPress={() => start(pick.drill)} accessibilityRole="button">
          {({ pressed }) => (
            <View style={[styles.hero, pressed && styles.heroPressed]}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1, gap: space(1) }}>
                  <Text style={styles.heroWhy}>{pick.why}</Text>
                  <Text style={styles.heroTitle} numberOfLines={2}>
                    {pick.drill.title}
                  </Text>
                </View>
                <Mascot size={78} mood={pick.mood} />
              </View>
              <View style={styles.heroArt}>
                <DrillArt drill={pick.drill} color={colors.onAccent} ink={colors.accent} big />
              </View>
              <View style={styles.heroBtn}>
                <Text style={styles.heroBtnText}>{t('START')}</Text>
              </View>
            </View>
          )}
        </Pressable>
      ) : (
        <Pressable onPress={() => nav.navigate('Home', { level: state.level ?? 'beginner' })} accessibilityRole="button">
          {({ pressed }) => (
            <View style={[styles.heroLocked, pressed && { opacity: 0.85 }]}>
              <Mascot size={78} mood="wave" />
              <View style={{ flex: 1, gap: space(2) }}>
                <Text style={styles.heroLockedTitle}>{t('Finish your first lesson to open drills')}</Text>
                <View style={styles.heroLockedBtn}>
                  <Text style={styles.heroLockedBtnText}>{t('Go to the path')}</Text>
                  <Icon name="chevron" size={14} color={colors.onAccent} weight={2.6} />
                </View>
              </View>
            </View>
          )}
        </Pressable>
      )}

      {SECTIONS.map((section) => {
        const rows: DrillSet[][] = [];
        for (let i = 0; i < section.sets.length; i += 2) rows.push(section.sets.slice(i, i + 2));
        return (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{t(section.title)}</Text>
            {rows.map((row) => {
              const openSet = row.find((s) => s.id === open);
              return (
                <View key={row[0].id} style={{ gap: space(3) }}>
                  <View style={styles.row}>
                    {row.map((set) => (
                      <SkillTile
                        key={set.id}
                        set={set}
                        section={section}
                        width={tileW}
                        drills={drillsOf(set)}
                        mastery={mastery}
                        missingOf={missingOf}
                        selected={open === set.id}
                        onPress={() => setOpen((k) => (k === set.id ? null : set.id))}
                      />
                    ))}
                  </View>
                  {openSet && (
                    <Tray
                      set={openSet}
                      section={section}
                      drills={drillsOf(openSet)}
                      mastery={mastery}
                      missingOf={missingOf}
                      onStart={start}
                      onClose={() => setOpen(null)}
                    />
                  )}
                </View>
              );
            })}
          </View>
        );
      })}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// A skill tile
// ---------------------------------------------------------------------------

function SkillTile({
  set,
  section,
  width,
  drills,
  mastery,
  missingOf,
  selected,
  onPress,
}: {
  set: DrillSet;
  section: Section;
  width: number;
  drills: Drill[];
  mastery: (d: Drill) => Mastery;
  missingOf: (d: Drill) => string[];
  selected: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const open = drills.filter((d) => missingOf(d).length === 0);
  const locked = open.length === 0;
  const points = drills.reduce((s, d) => s + rung(mastery(d)), 0);
  const max = drills.length * (MASTERY_ORDER.length - 1);
  const done = drills.filter((d) => mastery(d) === 'mastered').length;
  // What to learn before this tile opens: the notes its easiest drill still needs.
  const need = locked ? [...drills].sort((a, b) => missingOf(a).length - missingOf(b).length)[0] : null;
  const needNotes = need ? missingOf(need).slice(0, 3).map((n) => t(short(n))).join(', ') : '';
  const label = t(set.title);

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ expanded: selected }} accessibilityLabel={label}>
      {({ pressed }) => (
        <View
          style={[
            styles.tile,
            { width },
            locked ? styles.tileLocked : { backgroundColor: section.color, borderBottomColor: section.edge },
            selected && !locked && styles.tileSelected,
            pressed && styles.tilePressed,
          ]}
        >
          <View style={styles.tileTop}>
            <GoalRing value={max ? points / max : 0} size={52} stroke={5} color={locked ? colors.cardTop : colors.onAccent}>
              <Icon name={locked ? 'lock' : set.icon} size={22} color={locked ? colors.textLow : colors.onAccent} weight={2.1} />
            </GoalRing>
            {!locked && (
              <View style={styles.tileCrowns}>
                <Icon name="crown" size={13} color={colors.onAccent} weight={2.3} />
                <Text style={styles.tileCrownText}>
                  {done}/{drills.length}
                </Text>
              </View>
            )}
          </View>
          <Text style={[styles.tileTitle, locked && { color: colors.textMid }]} numberOfLines={2}>
            {label}
          </Text>
          {locked && (
            <Text style={styles.tileNeed} numberOfLines={1}>
              {t('Learn {notes} first', { notes: needNotes })}
            </Text>
          )}
        </View>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// A skill's drills, as a row of cards
// ---------------------------------------------------------------------------

function Tray({
  set,
  section,
  drills,
  mastery,
  missingOf,
  onStart,
  onClose,
}: {
  set: DrillSet;
  section: Section;
  drills: Drill[];
  mastery: (d: Drill) => Mastery;
  missingOf: (d: Drill) => string[];
  onStart: (d: Drill) => void;
  onClose: () => void;
}) {
  const t = useT();
  // Open ones first, easiest first.
  const ordered = [...drills].sort((a, b) => Number(missingOf(a).length > 0) - Number(missingOf(b).length > 0) || a.difficulty - b.difficulty);
  return (
    <View style={[styles.tray, { borderColor: section.color }]}>
      <Pressable onPress={onClose} style={styles.trayHead} accessibilityRole="button" accessibilityLabel={t('Close')}>
        <Text style={styles.trayTitle}>{t(set.title)}</Text>
        <Icon name="close" size={18} color={colors.textMid} weight={2.2} />
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards} style={styles.trayBleed}>
        {ordered.map((d) => {
          const missing = missingOf(d);
          const locked = missing.length > 0;
          const m = mastery(d);
          return (
            <Pressable key={d.id} disabled={locked} onPress={() => onStart(d)} accessibilityRole="button" accessibilityLabel={d.title} accessibilityState={{ disabled: locked }}>
              {({ pressed }) => (
                <View style={[styles.card, locked && styles.cardLocked, pressed && styles.cardPressed]}>
                  <View style={[styles.art, { backgroundColor: locked ? colors.cardHi : `${section.color}26` }]}>
                    <DrillArt drill={d} color={locked ? colors.cardTop : section.color} ink={locked ? colors.textLow : colors.onAccent} />
                  </View>
                  <Text style={[styles.cardShape, { color: locked ? colors.textLow : section.color }]}>{t(SHAPE_LABEL[shapeOf(d)])}</Text>
                  <Text style={[styles.cardTitle, locked && { color: colors.textMid }]} numberOfLines={2}>
                    {d.title}
                  </Text>
                  <View style={styles.cardFoot}>
                    {locked ? (
                      <>
                        <Icon name="lock" size={13} color={colors.textLow} weight={2.3} />
                        <Text style={styles.cardNeed} numberOfLines={1}>
                          {missing.slice(0, 2).map(short).join(', ')}
                        </Text>
                      </>
                    ) : (
                      <>
                        <View style={styles.ladder} accessibilityLabel={t(m === 'mastered' ? 'Mastered' : 'Not mastered yet')}>
                          {[1, 2, 3, 4].map((i) => (
                            <View key={i} style={[styles.rung, i <= rung(m) && { backgroundColor: m === 'mastered' ? colors.accent : section.color }]} />
                          ))}
                        </View>
                        <View style={[styles.play, { backgroundColor: section.color }]}>
                          <Icon name="play" size={12} color={colors.onAccent} fill={colors.onAccent} weight={1.4} />
                        </View>
                      </>
                    )}
                  </View>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------
// A picture of what a drill asks you to play
// ---------------------------------------------------------------------------

function Pill({ note, color, ink, big, lift = 0, tilt = 0 }: { note: string; color: string; ink: string; big?: boolean; lift?: number; tilt?: number }) {
  return (
    <View
      style={[
        styles.pill,
        big && styles.pillBig,
        { backgroundColor: color, transform: [{ translateY: -lift }, { rotate: `${tilt}deg` }] },
      ]}
    >
      <Text style={[styles.pillText, big && styles.pillTextBig, { color: ink }]} numberOfLines={1}>
        {short(note)}
      </Text>
    </View>
  );
}

function DrillArt({ drill, color, ink, big }: { drill: Drill; color: string; ink: string; big?: boolean }) {
  const shape = shapeOf(drill);
  const notes = distinct(drill.notes);
  const sorted = [...notes].sort((a, b) => (FINGERING_BY_NOTE[a]?.writtenMidi ?? 0) - (FINGERING_BY_NOTE[b]?.writtenMidi ?? 0));
  const glyph = (name: IconName) => <Icon name={name} size={big ? 26 : 20} color={color} weight={2.4} />;
  const p = (note: string, extra?: { lift?: number; tilt?: number }) => <Pill key={`${note}-${extra?.lift ?? 0}-${extra?.tilt ?? 0}`} note={note} color={color} ink={ink} big={big} {...extra} />;
  const step = big ? 8 : 6;

  let body: React.ReactNode;
  if (shape === 'hold') {
    body = (
      <>
        {p(notes[0])}
        <View style={styles.holdLine}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.holdDash, { backgroundColor: color, opacity: 1 - i * 0.28 }]} />
          ))}
        </View>
      </>
    );
  } else if (shape === 'switch') {
    body = (
      <>
        {p(drill.notes[0])}
        {glyph('swap')}
        {p(drill.notes[1])}
      </>
    );
  } else if (shape === 'leap') {
    body = (
      <>
        {p(drill.notes[0])}
        {glyph('chevron')}
        {p(drill.notes[drill.notes.length - 1] === drill.notes[0] ? drill.notes[1] : drill.notes[drill.notes.length - 1], { lift: step })}
      </>
    );
  } else if (shape === 'run') {
    const picks = sorted.length <= 3 ? sorted : [sorted[0], sorted[Math.floor(sorted.length / 2)], sorted[sorted.length - 1]];
    body = picks.map((n, i) => p(n, { lift: i * step }));
  } else if (shape === 'shuffle' || shape === 'read') {
    const picks = notes.slice(0, 3);
    body = picks.map((n, i) => p(n, { tilt: [-10, 6, -4][i], lift: [0, step / 2, 0][i] }));
  } else if (shape === 'articulate') {
    // Four beats, each with the mark it is played with.
    const marks = drill.marks ?? [];
    body = [0, 1, 2, 3].map((i) => {
      const art = marks[i]?.art;
      return (
        <View key={i} style={styles.artCol}>
          <View style={[styles.beat, big && styles.beatBig, { backgroundColor: color, opacity: art ? 1 : 0.55 }]}>
            {i === 0 && <Text style={[styles.beatText, { color: ink }]}>{short(drill.notes[0])}</Text>}
          </View>
          <Text style={[styles.mark, { color }]}>{art ? ART_GLYPH[art] : ' '}</Text>
        </View>
      );
    });
  } else if (shape === 'slur') {
    // Two notes under one arc.
    const pair = distinct(drill.notes).slice(0, 2);
    body = (
      <View style={{ alignItems: 'center' }}>
        <View style={[styles.slurArc, big && styles.slurArcBig, { borderColor: color }]} />
        <View style={styles.artRow}>{pair.map((n) => p(n))}</View>
      </View>
    );
  } else if (shape === 'dynamics') {
    // Soft growing to loud (or the other way round).
    const dyns = (drill.marks ?? []).flatMap((m) => (m?.dyn ? [m.dyn] : []));
    const first = dyns[0] ?? 'p';
    const LOUDNESS = ['pp', 'p', 'mp', 'mf', 'f', 'ff'];
    // A swell ends where it started; show its peak instead.
    const end = dyns[dyns.length - 1] ?? 'f';
    const last = end === first ? [...dyns].sort((a, b) => LOUDNESS.indexOf(b) - LOUDNESS.indexOf(a))[0] ?? 'f' : end;
    const fade = LOUDNESS.indexOf(first) > LOUDNESS.indexOf(last);
    body = (
      <>
        <Text style={[styles.dyn, big && styles.dynBig, { color }]}>{first}</Text>
        <Svg width={big ? 72 : 56} height={22} viewBox="0 0 56 22">
          <Path d={fade ? 'M 4 3 L 52 11 L 4 19' : 'M 52 3 L 4 11 L 52 19'} stroke={color} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
        <Text style={[styles.dyn, big && styles.dynBig, { color }]}>{last}</Text>
      </>
    );
  } else {
    // Beat and tonguing: one note, repeated.
    body = [0, 1, 2, 3].map((i) => (
      <View key={i} style={[styles.beat, big && styles.beatBig, { backgroundColor: color, opacity: shape === 'tongue' && i % 2 ? 0.55 : 1 }]}>
        {i === 0 && <Text style={[styles.beatText, { color: ink }]}>{short(notes[0])}</Text>}
      </View>
    ));
  }
  return <View style={styles.artRow}>{body}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(6) },

  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h1: { ...type.title },
  crownPill: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingHorizontal: space(3), height: 36, borderRadius: radius.pill, backgroundColor: colors.cardHi },
  crownText: { fontSize: 14, fontWeight: '800', color: colors.textHi },

  hero: {
    padding: space(5),
    paddingBottom: space(4),
    borderRadius: radius.xl,
    backgroundColor: colors.accent,
    borderBottomWidth: 6,
    borderBottomColor: colors.accentEdge,
    gap: space(3),
  },
  heroPressed: { borderBottomWidth: 2, marginTop: 4 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  heroWhy: { fontSize: 14, fontWeight: '800', color: 'rgba(17,17,17,0.62)' },
  heroTitle: { fontFamily: DISPLAY, fontSize: 24, lineHeight: 28, fontWeight: '800', letterSpacing: -0.4, color: colors.onAccent },
  heroArt: { height: 64, justifyContent: 'center' },
  heroBtn: { height: 52, borderRadius: concentric(radius.xl, space(5)), backgroundColor: colors.onAccent, alignItems: 'center', justifyContent: 'center' },
  heroBtnText: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', letterSpacing: 0.8, color: colors.accent },
  heroLocked: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card },
  heroLockedTitle: { fontFamily: DISPLAY, fontSize: 19, lineHeight: 23, fontWeight: '800', color: colors.textHi },
  heroLockedBtn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space(1.5), height: 38, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: colors.accent },
  heroLockedBtnText: { fontSize: 14, fontWeight: '800', color: colors.onAccent },

  section: { gap: space(3) },
  sectionTitle: { fontFamily: DISPLAY, fontSize: 21, fontWeight: '800', color: colors.textHi },
  row: { flexDirection: 'row', gap: space(3) },

  startTile: { height: 128, padding: space(4), borderRadius: radius.xl, borderBottomWidth: 6, justifyContent: 'space-between' },
  startIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(17,17,17,0.12)', alignItems: 'center', justifyContent: 'center' },
  startSub: { fontSize: 13, fontWeight: '700', color: 'rgba(17,17,17,0.66)', marginTop: 2 },

  tile: { height: 156, padding: space(4), borderRadius: radius.xl, borderBottomWidth: 6, justifyContent: 'space-between' },
  tileLocked: { backgroundColor: colors.card, borderBottomColor: colors.lockedEdge },
  tileSelected: { borderBottomWidth: 2, marginTop: 4 },
  tilePressed: { borderBottomWidth: 2, marginTop: 4 },
  tileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  tileCrowns: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 24, paddingHorizontal: space(2), borderRadius: radius.pill, backgroundColor: 'rgba(17,17,17,0.12)' },
  tileCrownText: { fontSize: 12, fontWeight: '800', color: colors.onAccent },
  tileTitle: { fontFamily: DISPLAY, fontSize: 17, lineHeight: 21, fontWeight: '800', color: colors.onAccent },
  tileNeed: { fontSize: 12, fontWeight: '700', color: colors.textLow, marginTop: -space(2) },

  tray: { paddingVertical: space(4), borderRadius: radius.xl, borderWidth: 2, backgroundColor: colors.card, gap: space(3) },
  trayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space(4), minHeight: 28 },
  trayTitle: { fontFamily: DISPLAY, fontSize: 19, fontWeight: '800', color: colors.textHi },
  trayBleed: { flexGrow: 0 },
  cards: { gap: space(3), paddingHorizontal: space(4) },
  card: {
    width: 158,
    padding: space(3),
    // Inside the tray: its 2pt border plus the scroller's 16pt inset.
    borderRadius: CARD_RADIUS,
    backgroundColor: colors.bg,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.cardTop,
    gap: space(2),
  },
  cardLocked: { opacity: 0.7 },
  cardPressed: { borderBottomWidth: 2, marginTop: 3 },
  art: { height: 76, borderRadius: concentric(CARD_RADIUS, 2 + space(3)), alignItems: 'center', justifyContent: 'center' },
  cardShape: { fontSize: 12, fontWeight: '800' },
  cardTitle: { fontSize: 14, lineHeight: 18, fontWeight: '800', color: colors.textHi, minHeight: 36 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(2), minHeight: 28 },
  cardNeed: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.textLow },
  ladder: { flexDirection: 'row', gap: 3 },
  rung: { width: 14, height: 6, borderRadius: 3, backgroundColor: colors.cardTop },
  play: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },

  artRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pill: { minWidth: 30, height: 30, paddingHorizontal: 8, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillBig: { minWidth: 40, height: 40, borderRadius: 20, paddingHorizontal: 12 },
  pillText: { fontFamily: DISPLAY, fontSize: 13, fontWeight: '800' },
  pillTextBig: { fontSize: 17 },
  holdLine: { flexDirection: 'row', gap: 4 },
  holdDash: { width: 14, height: 6, borderRadius: 3 },
  beat: { width: 24, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  beatBig: { width: 32, height: 40, borderRadius: 10 },
  beatText: { fontFamily: DISPLAY, fontSize: 11, fontWeight: '800' },
  artCol: { alignItems: 'center', gap: 2 },
  mark: { fontSize: 13, lineHeight: 15, fontWeight: '900' },
  slurArc: { width: 64, height: 16, borderTopWidth: 3, borderLeftWidth: 3, borderRightWidth: 3, borderTopLeftRadius: 32, borderTopRightRadius: 32, borderBottomWidth: 0, marginBottom: 2 },
  slurArcBig: { width: 84, height: 18, borderTopLeftRadius: 42, borderTopRightRadius: 42 },
  dyn: { fontFamily: DYN_FONT, fontStyle: 'italic', fontWeight: '700', fontSize: 26 },
  dynBig: { fontSize: 32 },
});
