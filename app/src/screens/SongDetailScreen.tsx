import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useFrameSize } from '../hooks/useFrameSize';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { KIND_LABEL, TIERS, TIER_COLOR, TIER_LABEL, TUNE_BY_ID, tierIndex, tuneEvents, tunePitches, tuneSeconds } from '../data/catalog';
import { learnedNotes } from '../data/unlocks';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { useLocalState } from '../storage/useLocalState';
import { toggleFavorite } from '../storage/localStore';
import { StaffNotation } from '../components/StaffNotation';
import { MelodyPlayer, type MelodyPlayerHandle } from '../components/MelodyPlayer';
import { SongCover } from '../components/ui/SongCover';
import { Icon } from '../components/ui/Icon';
import { Stars, starsFor, tuneLock } from './LibraryScreen';
import { hasPlus, useBilling } from '../billing/billing';
import { useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'SongDetail'>;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** One song: its cover, its notes, a listen button, and a big button to play it. */
export function SongDetailScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const { width } = useFrameSize();
  const { state, reload } = useLocalState();
  const billing = useBilling();
  const tune = TUNE_BY_ID[route.params.songId];
  const player = useRef<MelodyPlayerHandle>(null);
  const [playingAt, setPlayingAt] = useState(-1);

  useFocusEffect(
    useCallback(() => {
      void reload();
      return () => player.current?.stop();
    }, [reload])
  );

  const events = useMemo(() => (tune ? tuneEvents(tune.id) : []), [tune]);
  const used = useMemo(() => (tune ? tunePitches(tune.id) : []), [tune]);
  const learned = useMemo(() => learnedNotes(state.attempts, state.level), [state.attempts, state.level]);

  if (!tune) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + space(4), paddingHorizontal: space(4) }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={14} style={styles.iconBtn} accessibilityRole="button">
          <Icon name="back" size={20} color={colors.textHi} weight={2.4} />
        </Pressable>
      </View>
    );
  }

  const lock = tuneLock(tune, state.level, hasPlus(billing));
  const fresh = used.filter((n) => !learned.has(n));
  const starred = state.favorites.includes(tune.id);
  const stars = starsFor(state.progress[tune.id]);
  const noteCount = events.filter((e) => e.pitch).length;
  const listening = playingAt >= 0;

  const listen = () => {
    if (listening) {
      player.current?.stop();
      setPlayingAt(-1);
      return;
    }
    player.current?.play(events, tune.tempo);
  };

  const cta = () => {
    player.current?.stop();
    if (lock === 'plus') return navigation.navigate('Paywall', { from: 'songs', tuneId: tune.id });
    if (lock === 'level') return navigation.navigate('Syllabus');
    navigation.navigate('Practice', { songId: tune.id });
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: space(8) }} showsVerticalScrollIndicator={false}>
        <View style={[styles.topRow, { paddingTop: insets.top + space(2) }]}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={10} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={t('Back')}>
            <Icon name="back" size={20} color={colors.textHi} weight={2.4} />
          </Pressable>
          <Pressable
            onPress={() => void toggleFavorite(tune.id).then(() => reload())}
            hitSlop={10}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel={t('Favorite')}
            accessibilityState={{ selected: starred }}
          >
            <Icon name="heart" size={20} color={starred ? colors.danger : colors.textMid} fill={starred ? colors.danger : undefined} weight={2} />
          </Pressable>
        </View>

        <View style={styles.hero}>
          <SongCover seed={tune.id} title={tune.title} by={tune.by} size={168} radius={radius.xl} />
          <Text style={styles.title}>{tune.title}</Text>
          <Text style={styles.origin}>{tune.by}</Text>
          {!lock && <Stars n={stars} size={22} />}
          <View style={styles.chips}>
            <View style={[styles.chip, { backgroundColor: TIER_COLOR[tune.tier] }]}>
              <Text style={[styles.chipText, { color: colors.onAccent }]}>{t(TIER_LABEL[tune.tier])}</Text>
            </View>
            <Chip text={t(KIND_LABEL[tune.kind])} />
            <Chip text={mmss(tuneSeconds(tune))} />
            <Chip text={t('{n} notes', { n: noteCount })} />
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.staff}>
            <StaffNotation
              notes={events.map((e) => e.pitch)}
              beats={events.map((e) => e.beats)}
              currentIndex={Math.max(0, playingAt)}
              width={Math.min(width - space(8) - 4, 520)}
              playhead={listening}
              plain={state.plainScore}
            />
            <Pressable onPress={listen} style={styles.listen} accessibilityRole="button">
              <Icon name={listening ? 'close' : 'play'} size={15} color={colors.onAccent} fill={listening ? undefined : colors.onAccent} weight={2.2} />
              <Text style={styles.listenText}>{listening ? t('Stop') : t('Listen')}</Text>
            </Pressable>
          </View>

          <View style={styles.notes}>
            {used.map((n) => {
              const known = learned.has(n);
              return (
                <View key={n} style={[styles.note, known ? styles.noteKnown : styles.noteNew]}>
                  {known && <Icon name="check" size={12} color={colors.onAccent} weight={3} />}
                  <Text style={[styles.noteText, known && { color: colors.onAccent }]}>{FINGERING_BY_NOTE[n]?.label ?? n}</Text>
                </View>
              );
            })}
          </View>
          {fresh.length > 0 && !lock && (
            <Text style={styles.freshNote}>{t('{n} notes here are new to you. The fingering shows as you play.', { n: fresh.length })}</Text>
          )}
        </View>
      </ScrollView>

      <MelodyPlayer ref={player} onNote={setPlayingAt} />

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <Pressable onPress={cta} accessibilityRole="button">
          {({ pressed }) => (
            <View style={[styles.cta, lock === 'level' && styles.ctaLocked, pressed && styles.ctaPressed]}>
              {lock && <Icon name={lock === 'plus' ? 'crown' : 'lock'} size={18} color={lock === 'plus' ? colors.onAccent : colors.textHi} weight={2.3} />}
              <Text style={[styles.ctaText, lock === 'level' && { color: colors.textHi }]}>
                {lock === 'plus'
                  ? t('UNLOCK WITH PLUS')
                  : lock === 'level'
                    ? t('FINISH {level} FIRST', { level: t(TIER_LABEL[TIERS[tierIndex(tune.tier) - 1]]).toUpperCase() })
                    : stars === 3
                      ? t('PLAY AGAIN')
                      : t('PLAY')}
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function Chip({ text }: { text: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space(4) },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },

  hero: { alignItems: 'center', gap: space(2), paddingHorizontal: space(5), marginTop: space(2) },
  title: { fontFamily: DISPLAY, fontSize: 28, lineHeight: 33, fontWeight: '800', color: colors.textHi, textAlign: 'center', marginTop: space(3) },
  origin: { fontSize: 15, fontWeight: '600', color: colors.textMid, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space(2), marginTop: space(1) },
  chip: { paddingHorizontal: space(3), height: 30, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.cardHi },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.textHi },

  body: { paddingHorizontal: space(4), gap: space(4), marginTop: space(6) },
  staff: { borderRadius: radius.xl, borderWidth: 2, borderColor: colors.cardHi, overflow: 'hidden' },
  listen: {
    position: 'absolute',
    left: space(3),
    top: space(3),
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1.5),
    height: 34,
    paddingHorizontal: space(3),
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  listenText: { fontSize: 13, fontWeight: '800', color: colors.onAccent },
  notes: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  note: { flexDirection: 'row', alignItems: 'center', gap: space(1), paddingHorizontal: space(3), height: 34, borderRadius: radius.pill },
  noteKnown: { backgroundColor: colors.success },
  noteNew: { borderWidth: 2, borderColor: colors.cardTop },
  noteText: { fontSize: 14, fontWeight: '800', color: colors.textHi },
  freshNote: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.textMid },

  footer: { paddingHorizontal: space(4), paddingTop: space(3), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineHi },
  cta: {
    height: 56,
    borderRadius: radius.xl,
    backgroundColor: colors.accent,
    borderBottomWidth: 5,
    borderBottomColor: colors.accentEdge,
    flexDirection: 'row',
    gap: space(2),
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaLocked: { backgroundColor: colors.lockedFace, borderBottomColor: colors.lockedEdge },
  ctaPressed: { borderBottomWidth: 0, marginTop: 5 },
  ctaText: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', letterSpacing: 0.8, color: colors.onAccent },
});
