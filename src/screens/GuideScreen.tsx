import React, { useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { GUIDE_BY_ID, type View3D } from '../data/courseContent';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Clarinet3D } from '../components/Clarinet3D';
import { markDone, XP_PER_MARK } from '../storage/localStore';
import { Icon } from '../components/ui/Icon';
import { Mascot, MascotSays, type MascotMood } from '../components/Mascot';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Guide'>;

type Page =
  { kind: 'intro' } | { kind: 'step'; index: number } | { kind: 'checks' } | { kind: 'tips' } | { kind: 'faults' };

/** Diameter of the soft light behind the model. */
const GLOW = 440;

const STEP_MOODS: MascotMood[] = ['point', 'think', 'idle', 'wave'];

/**
 * A guide, one card at a time.
 *
 * Instead of a long article, each step gets its own screen, then a quick
 * self-check, tips, and what to do if something goes wrong. Finishing it is
 * worth a little XP.
 *
 * Where a step is about the instrument, the 3D clarinet shows it: pulled
 * apart for assembly, the mouthpiece for mouth shape, hands on the keys for
 * holding and fingerings. One scene stays loaded for the whole guide and only
 * changes pose between pages, since loading it takes a moment.
 */
export function GuideScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const guide = GUIDE_BY_ID[route.params.guideId];
  const pages = useMemo<Page[]>(
    () => [
      { kind: 'intro' },
      ...guide.steps.map((_, index) => ({ kind: 'step' as const, index })),
      { kind: 'checks' },
      { kind: 'tips' },
      ...(guide.faults.length ? [{ kind: 'faults' as const }] : []),
    ],
    [guide],
  );
  const [at, setAt] = useState(0);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [openFault, setOpenFault] = useState<number | null>(null);

  const page = pages[at];
  const last = at === pages.length - 1;

  const view: View3D | undefined =
    page.kind === 'intro' ? guide.view : page.kind === 'step' ? guide.steps[page.index].view : undefined;
  const usesScene = !!guide.view || guide.steps.some((st) => st.view);
  // The last pose stays put while the stage is folded away, so the next page
  // that shows it doesn't start from a jump.
  const lastView = useRef(view);
  if (view) lastView.current = view;
  const shown = lastView.current;
  const stepCount = guide.steps.length;

  const next = () => {
    if (!last) return setAt(at + 1);
    void markDone(`guide:${guide.id}`).then(() => navigation.goBack());
  };

  return (
    <View style={styles.container}>
      <View style={[styles.top, { paddingTop: insets.top + space(2) }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.close}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
        <View style={styles.progress}>
          <View style={[styles.progressFill, { width: `${((at + 1) / pages.length) * 100}%` }]} />
        </View>
      </View>

      {/* The model gets all the room between the top bar and the card, so it
          sits centred and as large as the screen allows. */}
      {usesScene && (
        <View style={view ? styles.stage : styles.stageHidden} pointerEvents={view ? 'auto' : 'none'}>
          <Svg width={GLOW} height={GLOW} style={styles.glow}>
            <Defs>
              <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={colors.accent} stopOpacity={0.16} />
                <Stop offset="0.55" stopColor={colors.accent} stopOpacity={0.05} />
                <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={GLOW / 2} cy={GLOW / 2} r={GLOW / 2} fill="url(#glow)" />
          </Svg>
          <Clarinet3D
            style={StyleSheet.absoluteFill}
            framing={shown?.framing ?? 'full'}
            assemblyStep={shown?.assemblyStep ?? -1}
            activeKeys={shown?.keys ?? []}
            showHands={!!shown?.hands}
            demo={shown?.demo ?? null}
            autoRotate={!!shown?.rotate}
            interactive
          />
        </View>
      )}

      {view ? (
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space(4) }]}>
          {page.kind === 'intro' ? (
            <>
              <Text style={styles.sheetKicker}>
                GUIDE · {guide.minutes} MIN{guide.source ? `  ·  ${guide.source.toUpperCase()}` : ''}
              </Text>
              <Text style={styles.sheetTitle}>{guide.title}</Text>
              <Text style={styles.sheetBody}>{guide.promise}</Text>
            </>
          ) : page.kind === 'step' ? (
            <>
              <View style={styles.sheetHead}>
                <View style={styles.sheetNum}>
                  <Text style={styles.sheetNumText}>{page.index + 1}</Text>
                </View>
                <Text style={styles.sheetKicker}>
                  STEP {page.index + 1} OF {stepCount}
                </Text>
              </View>
              <Text style={styles.sheetTitle}>{guide.steps[page.index].title.replace(/^\d+\.\s*/, '')}</Text>
              <Text style={styles.sheetBody}>{guide.steps[page.index].body}</Text>
            </>
          ) : null}
          <Cta last={last} onPress={next} />
        </View>
      ) : (
        <>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {page.kind === 'intro' && (
              <View style={styles.center}>
                <View style={styles.spot} />
                <Mascot size={170} mood="wave" />
                <Text style={styles.kicker}>GUIDE · {guide.minutes} MIN</Text>
                <Text style={styles.title}>{guide.title}</Text>
                <Text style={styles.lede}>{guide.promise}</Text>
                {guide.source && <Text style={styles.source}>{guide.source}</Text>}
              </View>
            )}

            {page.kind === 'step' && (
              <View style={{ gap: space(5) }}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>{page.index + 1}</Text>
                </View>
                <Text style={styles.title}>{guide.steps[page.index].title.replace(/^\d+\.\s*/, '')}</Text>
                <Text style={styles.stepText}>{guide.steps[page.index].body}</Text>
                <View style={styles.stepHazel}>
                  <Mascot size={110} mood={STEP_MOODS[page.index % STEP_MOODS.length]} flip />
                </View>
              </View>
            )}

            {page.kind === 'checks' && (
              <View style={{ gap: space(4) }}>
                <MascotSays size={84} mood="think" message="Quick check ✅" />
                {guide.checks.map((c, i) => {
                  const on = !!checked[i];
                  return (
                    <Pressable key={c} onPress={() => setChecked((p) => ({ ...p, [i]: !p[i] }))}>
                      <View style={[styles.check, on && styles.checkOn]}>
                        <View style={[styles.box, on && styles.boxOn]}>
                          {on && <Icon name="check" size={14} color={colors.onAccent} weight={3} />}
                        </View>
                        <Text style={[styles.checkText, on && { color: colors.success }]}>{c}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {page.kind === 'tips' && (
              <View style={{ gap: space(4) }}>
                <MascotSays size={84} mood="point" message="Tips 💡" />
                {guide.tips.map((t, i) => (
                  <View key={t} style={styles.tip}>
                    <View style={styles.tipNum}>
                      <Text style={styles.tipNumText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.tipText}>{t}</Text>
                  </View>
                ))}
              </View>
            )}

            {page.kind === 'faults' && (
              <View style={{ gap: space(3) }}>
                <Text style={styles.title}>Uh-oh? 🔧</Text>
                {guide.faults.map((f, i) => {
                  const open = openFault === i;
                  return (
                    <Pressable key={f.symptom} onPress={() => setOpenFault(open ? null : i)}>
                      <View style={[styles.fault, open && styles.faultOpen]}>
                        <View style={styles.faultHead}>
                          <Text style={styles.faultSymptom}>{f.symptom}</Text>
                          <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
                            <Icon name="chevron" size={16} color={colors.textMid} weight={2.2} />
                          </View>
                        </View>
                        {open && (
                          <View style={styles.faultBody}>
                            <Text style={styles.faultLabel}>WHY</Text>
                            {f.causes.map((c) => (
                              <Text key={c} style={styles.faultCause}>
                                • {c}
                              </Text>
                            ))}
                            <Text style={[styles.faultLabel, { color: colors.success, marginTop: space(3) }]}>
                              TRY THIS
                            </Text>
                            <Text style={styles.faultFix}>{f.fix}</Text>
                          </View>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
            <Cta last={last} onPress={next} />
          </View>
        </>
      )}
    </View>
  );
}

function Cta({ last, onPress }: { last: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      {({ pressed }) => (
        <View style={[styles.cta, pressed && styles.ctaPressed]}>
          <Text style={styles.ctaText}>{last ? `FINISH  +${XP_PER_MARK} XP` : 'CONTINUE'}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4) },
  close: { width: 32, alignItems: 'center' },
  closeText: { fontSize: 18, fontWeight: '700', color: colors.textLow },
  progress: { flex: 1, height: 14, borderRadius: 7, backgroundColor: colors.cardHi, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 7, backgroundColor: colors.success },

  body: { padding: space(5), paddingTop: space(8), gap: space(4) },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stageHidden: { height: 0, overflow: 'hidden' },
  /** A soft pool of light the model stands in. */
  glow: { position: 'absolute' },

  sheet: {
    paddingHorizontal: space(5),
    paddingTop: space(5),
    gap: space(2),
    backgroundColor: colors.card,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineHi,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  sheetNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetNumText: { fontFamily: DISPLAY, fontSize: 14, fontWeight: '800', color: colors.onAccent },
  sheetKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1, color: colors.accent },
  sheetTitle: { fontFamily: DISPLAY, fontSize: 26, lineHeight: 32, fontWeight: '800', color: colors.textHi },
  sheetBody: { fontSize: 17, lineHeight: 25, color: colors.textMid, marginBottom: space(3) },
  center: { alignItems: 'center', gap: space(3) },
  spot: { position: 'absolute', top: 0, width: 170, height: 170, borderRadius: 85, backgroundColor: colors.accentSoft },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1, color: colors.accent, marginTop: space(4) },
  title: {
    fontFamily: DISPLAY,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: colors.textHi,
    textAlign: 'left',
  },
  lede: { fontSize: 17, lineHeight: 25, color: colors.textMid, textAlign: 'center' },
  source: { fontSize: 12, fontWeight: '600', color: colors.textLow },

  stepNum: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accent,
    borderBottomWidth: 4,
    borderBottomColor: colors.accentEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.onAccent },
  stepText: { fontSize: 18, lineHeight: 27, color: colors.textHi },
  stepHazel: { alignItems: 'flex-end', marginTop: space(2) },

  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: colors.cardHi,
  },
  checkOn: { borderColor: colors.success, backgroundColor: colors.successSoft },
  box: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.cardTop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.success, borderColor: colors.success },
  checkText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '700', color: colors.textHi },

  tip: {
    flexDirection: 'row',
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    backgroundColor: colors.card,
  },
  tipNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipNumText: { fontSize: 13, fontWeight: '800', color: colors.accent },
  tipText: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '600', color: colors.textHi },

  fault: {
    padding: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: colors.cardHi,
  },
  faultOpen: { borderColor: colors.accent },
  faultHead: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  faultSymptom: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.textHi },
  faultBody: { marginTop: space(3), gap: space(1) },
  faultLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1, color: colors.danger },
  faultCause: { fontSize: 14, lineHeight: 20, color: colors.textMid },
  faultFix: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: colors.textHi },

  footer: {
    paddingHorizontal: space(4),
    paddingTop: space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineHi,
  },
  cta: {
    height: 56,
    borderRadius: radius.xl,
    backgroundColor: colors.success,
    borderBottomWidth: 5,
    borderBottomColor: colors.successEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPressed: { borderBottomWidth: 0, marginTop: 5 },
  ctaText: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', letterSpacing: 1, color: colors.onAccent },
});
