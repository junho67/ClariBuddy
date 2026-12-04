import React, { useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { FINGERINGS_IN_TEACHING_ORDER, type KeyId } from '../data/fingerings';
import { Clarinet3D, type Framing } from '../components/Clarinet3D';
import { colors, radius, space, type } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'InstrumentCourse'>;

const STEPS = [
  {
    title: 'The parts',
    body: 'Mouthpiece · reed · barrel · body · bell',
  },
  {
    title: 'Putting it together',
    body: 'Reed → barrel → upper → lower → bell',
  },
  {
    title: 'Posture and breathing',
    body: 'Sit tall, 30° angle, belly breath.',
  },
  {
    title: 'Mouth shape (embouchure)',
    body: 'Lip over bottom teeth, top teeth on top.',
  },
  {
    title: 'Your first sound',
    body: 'Mouthpiece only, blow "ooo". Squeak = win! 🎉',
  },
];

/** Human-readable name for each highlighted key. */
const KEY_LABEL: Record<KeyId, string> = {
  T: 'Left thumb — back hole',
  L1: 'Left index',
  L2: 'Left middle',
  L3: 'Left ring',
  R1: 'Right index',
  R2: 'Right middle',
  R3: 'Right ring',
  LpE: 'Left pinky — E/B key',
  LpF: 'Left pinky — F/C key',
  LpFs: 'Left pinky — F♯/C♯ key',
  LpGs: 'Left pinky — C♯/G♯ key',
  RpE: 'Right pinky — E/B key',
  RpF: 'Right pinky — F/C key',
  RpFs: 'Right pinky — F♯/C♯ key',
  RpGs: 'Right pinky — G♯/E♭ key',
  ThA: 'Left index — throat A key (side)',
  ThGs: 'Left index — throat G♯ key',
  RS4: 'Right index — side E♭/B♭ key',
  REG: 'Left thumb — register key',
};

export function InstrumentCourseScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'fingering' | 'course'>('fingering');
  const [noteIndex, setNoteIndex] = useState(2); // the book's first note, E
  const [framing, setFraming] = useState<Framing>('full');
  const [showHands, setShowHands] = useState(true);

  const note = FINGERINGS_IN_TEACHING_ORDER[noteIndex];
  const activeKeys = useMemo(() => note.keys, [note]);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + space(2) }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.back}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Learn the clarinet</Text>
        <View style={styles.back} />
      </View>

      <View style={styles.tabs}>
        {(['fingering', 'course'] as const).map((id) => (
          <Pressable
            key={id}
            onPress={() => setTab(id)}
            style={[styles.tab, tab === id && styles.tabOn]}
          >
            <Text style={[styles.tabText, tab === id && styles.tabTextOn]}>
              {id === 'fingering' ? '3D fingerings' : 'Basics'}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'fingering' ? (
        <>
          <View style={styles.stage}>
            <Clarinet3D
              style={styles.gl}
              framing={framing}
              activeKeys={activeKeys}
              autoRotate={false}
              showHands={showHands}
              interactive
            />
            <View style={styles.zoomRow}>
              <Pressable
                onPress={() => setShowHands((v) => !v)}
                style={[styles.zoomChip, showHands && styles.zoomChipOn]}
              >
                <Text style={[styles.zoomText, showHands && styles.zoomTextOn]}>Hands</Text>
              </Pressable>
              {(['upper', 'full'] as const).map((f) => (
                <Pressable
                  key={f}
                  onPress={() => setFraming(f)}
                  style={[styles.zoomChip, framing === f && styles.zoomChipOn]}
                >
                  <Text style={[styles.zoomText, framing === f && styles.zoomTextOn]}>
                    {f === 'upper' ? 'Close' : 'Full'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.dragHint}>Drag to spin it around</Text>
          </View>

          <View style={[styles.panel, { paddingBottom: insets.bottom + space(4) }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.noteRow}
            >
              {FINGERINGS_IN_TEACHING_ORDER.map((f, i) => (
                <Pressable
                  key={f.note}
                  onPress={() => setNoteIndex(i)}
                  style={[styles.noteChip, i === noteIndex && styles.noteChipOn]}
                >
                  <Text style={[styles.noteChipText, i === noteIndex && styles.noteChipTextOn]}>
                    {f.label}
                  </Text>
                  <Text style={[styles.noteChipSub, i === noteIndex && styles.noteChipSubOn]}>
                    {f.note}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.panelHead}>
              <Text style={styles.panelTitle}>{note.label} fingering · {note.note}</Text>
              <Text style={styles.notation}>{note.notation}</Text>
            </View>
            <View style={styles.keyList}>
              {note.keys.map((k) => (
                <View key={k} style={styles.keyRow}>
                  <View style={styles.keyDot} />
                  <Text style={styles.keyText}>{KEY_LABEL[k]}</Text>
                </View>
              ))}
            </View>
          </View>
        </>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.courseList, { paddingBottom: insets.bottom + space(8) }]}
          showsVerticalScrollIndicator={false}
        >
          <Pressable
            onPress={() => navigation.navigate('Assembly')}
            style={({ pressed }) => [styles.assemblyCard, pressed && styles.pressed]}
          >
            <View style={styles.assemblyText}>
              <Text style={styles.assemblyEyebrow}>Step by step, in 3D</Text>
              <Text style={styles.assemblyTitle}>Assembly</Text>
              <Text style={styles.assemblyBody}>
                5 parts, step by step
              </Text>
            </View>
            <Text style={styles.assemblyChevron}>›</Text>
          </Pressable>

          {STEPS.map((step, i) => (
            <View key={step.title} style={styles.stepCard}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{i + 1}</Text>
              </View>
              <View style={styles.stepText}>
                <Text style={styles.stepTitle}>{step.title}</Text>
                <Text style={styles.stepBody}>{step.body}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(4),
    paddingBottom: space(2),
  },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backIcon: { color: colors.textHi, fontSize: 30, fontWeight: '600', marginTop: -4 },
  headerTitle: { ...type.section, fontSize: 17 },

  tabs: {
    flexDirection: 'row',
    marginHorizontal: space(5),
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    padding: 4,
    gap: 4,
  },
  tab: { flex: 1, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.accent },
  tabText: { ...type.label, fontSize: 14 },
  tabTextOn: { color: colors.textHi },

  stage: { flex: 1, marginTop: space(2) },
  gl: { flex: 1 },
  zoomRow: {
    position: 'absolute',
    top: space(2),
    right: space(5),
    gap: space(2),
  },
  zoomChip: {
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.scrim,
  },
  zoomChipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  zoomText: { ...type.micro, letterSpacing: 0.4 },
  zoomTextOn: { color: colors.accent },
  dragHint: {
    ...type.micro,
    textAlign: 'center',
    paddingBottom: space(2),
    letterSpacing: 0.4,
  },

  panel: {
    backgroundColor: colors.bgRaise,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: space(4),
    paddingHorizontal: space(5),
  },
  noteRow: { gap: space(2), paddingRight: space(4) },
  noteChip: {
    minWidth: 54,
    height: 50,
    paddingHorizontal: space(3),
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteChipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  noteChipText: { ...type.label, fontSize: 15, color: colors.textMid },
  noteChipTextOn: { color: colors.accent },
  noteChipSub: { ...type.micro, fontSize: 9, letterSpacing: 0, marginTop: 1 },
  noteChipSubOn: { color: colors.accent },

  panelHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: space(5),
  },
  panelTitle: { ...type.section, fontSize: 18 },
  notation: {
    ...type.label,
    fontSize: 13,
    color: colors.accent,
    letterSpacing: 1,
  },
  keyList: { marginTop: space(3), gap: space(2) },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  keyDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  keyText: { ...type.body, fontSize: 14, color: colors.textMid },

  courseList: { padding: space(5), gap: space(3) },
  assemblyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accentSoft,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.accent,
    padding: space(4),
  },
  pressed: { opacity: 0.86 },
  assemblyText: { flex: 1 },
  assemblyEyebrow: { ...type.micro, color: colors.accent },
  assemblyTitle: { ...type.section, fontSize: 18, marginTop: space(1) },
  assemblyBody: { ...type.label, marginTop: space(2), fontWeight: '500' },
  assemblyChevron: { color: colors.accent, fontSize: 28, fontWeight: '700' },
  stepCard: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space(4),
    gap: space(4),
  },
  stepNum: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { ...type.label, color: colors.accent, fontSize: 15 },
  stepText: { flex: 1 },
  stepTitle: { ...type.section, fontSize: 16 },
  stepBody: { ...type.body, fontSize: 14, marginTop: space(2) },
});
