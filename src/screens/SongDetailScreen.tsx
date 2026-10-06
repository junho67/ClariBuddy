import React, { useCallback, useMemo } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useFrameSize } from '../hooks/useFrameSize';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { SONG_BY_ID, notesUsed, estimatedSeconds } from '../data/library';
import { learnedNotes } from '../data/unlocks';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { useLocalState } from '../storage/useLocalState';
import { toggleFavorite } from '../storage/localStore';
import { StaffNotation } from '../components/StaffNotation';
import { SongCover } from '../components/ui/SongCover';
import { Icon } from '../components/ui/Icon';
import { MascotSays } from '../components/Mascot';
import { Stars, starsFor } from './LibraryScreen';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'SongDetail'>;

const DIFF_LABEL = ['', 'Easy', 'Medium', 'Hard'];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** One song: what it needs, how you did, and a big button to play it. */
export function SongDetailScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useFrameSize();
  const { state, reload } = useLocalState();
  const song = SONG_BY_ID[route.params.songId];

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  const learned = useMemo(() => learnedNotes(state.attempts), [state.attempts]);
  const used = useMemo(() => notesUsed(song), [song]);
  const missing = used.filter((n) => !learned.has(n));
  const starred = state.favorites.includes(song.id);
  const stars = starsFor(state.progress[song.id]);

  const hazel =
    missing.length > 0
      ? `New: ${missing.map((n) => FINGERING_BY_NOTE[n]?.label ?? n).join(', ')} 👀`
      : stars === 3
        ? 'Nailed it! ⭐⭐⭐'
        : 'No mistakes = ⭐⭐⭐';

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: space(8) }} showsVerticalScrollIndicator={false}>
        <View style={[styles.topRow, { paddingTop: insets.top + space(2) }]}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={14} style={styles.iconBtn}>
            <Text style={styles.back}>‹</Text>
          </Pressable>
          <Pressable onPress={() => void toggleFavorite(song.id).then(() => reload())} hitSlop={14} style={styles.iconBtn}>
            <Text style={{ fontSize: 18, opacity: starred ? 1 : 0.4 }}>{starred ? '❤️' : '🤍'}</Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <SongCover seed={song.id} size={176} radius={radius.xl} />
          <Text style={styles.title}>{song.title}</Text>
          <Text style={styles.origin}>{song.origin}</Text>
          <Stars n={stars} size={22} />
          <View style={styles.chips}>
            <Chip text={DIFF_LABEL[song.difficulty]} />
            <Chip text={mmss(estimatedSeconds(song))} />
            <Chip text={`${song.notes.length} notes`} />
          </View>
        </View>

        <View style={styles.body}>
          <MascotSays size={74} mood={missing.length ? 'think' : stars === 3 ? 'cheer' : 'play'} message={hazel} />

          <Text style={styles.section}>Notes</Text>
          <View style={styles.notes}>
            {used.map((n) => {
              const known = learned.has(n);
              return (
                <View key={n} style={[styles.note, known ? styles.noteKnown : styles.noteNew]}>
                  {known && <Icon name="check" size={12} color={colors.onAccent} weight={3} />}
                  <Text style={[styles.noteText, known && { color: colors.onAccent }]}>
                    {FINGERING_BY_NOTE[n]?.label ?? n}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={styles.staff}>
            <StaffNotation
              notes={song.notes.slice(0, 10)}
              currentIndex={0}
              width={Math.min(width - space(8), 420)}
              playhead={false}
            />
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <Pressable onPress={() => navigation.navigate('Practice', { songId: song.id })}>
          {({ pressed }) => (
            <View style={[styles.cta, pressed && styles.ctaPressed]}>
              <Text style={styles.ctaText}>{stars === 3 ? 'PLAY AGAIN' : 'PLAY'}</Text>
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
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.cardHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  back: { fontSize: 28, lineHeight: 30, color: colors.textHi, fontWeight: '600', marginTop: -3 },

  hero: { alignItems: 'center', gap: space(2), paddingHorizontal: space(5), marginTop: space(2) },
  title: { fontFamily: DISPLAY, fontSize: 28, lineHeight: 33, fontWeight: '800', color: colors.textHi, textAlign: 'center', marginTop: space(3) },
  origin: { fontSize: 14, fontWeight: '600', color: colors.textLow },
  chips: { flexDirection: 'row', gap: space(2), marginTop: space(1) },
  chip: { paddingHorizontal: space(3), height: 28, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.cardHi },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.textMid },

  body: { paddingHorizontal: space(4), gap: space(4), marginTop: space(6) },
  section: { fontFamily: DISPLAY, fontSize: 19, fontWeight: '800', color: colors.textHi, marginTop: space(2) },
  notes: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    paddingHorizontal: space(3),
    height: 34,
    borderRadius: radius.pill,
  },
  noteKnown: { backgroundColor: colors.success },
  noteNew: { borderWidth: 2, borderColor: colors.cardTop },
  noteText: { fontSize: 14, fontWeight: '800', color: colors.textMid },
  staff: { borderRadius: radius.xl, borderWidth: 2, borderColor: colors.cardHi, paddingVertical: space(2), overflow: 'hidden' },

  footer: {
    paddingHorizontal: space(4),
    paddingTop: space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineHi,
  },
  cta: {
    height: 56,
    borderRadius: radius.xl,
    backgroundColor: colors.accent,
    borderBottomWidth: 5,
    borderBottomColor: colors.accentEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaPressed: { borderBottomWidth: 0, marginTop: 5 },
  ctaText: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', letterSpacing: 1, color: colors.onAccent },
});
