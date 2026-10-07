import React, { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Text, TextInput } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { SONGS, ALL_TAGS, notesUsed, type Song } from '../data/library';
import { learnedNotes } from '../data/unlocks';
import { FINGERING_BY_NOTE } from '../data/fingerings';
import { useLocalState } from '../storage/useLocalState';
import type { LocalState, SongProgress } from '../storage/localStore';
import { Bookshelf3D, type ShelfBook } from '../components/Bookshelf3D';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Icon } from '../components/ui/Icon';
import { SongCover } from '../components/ui/SongCover';
import { ChunkyCard } from '../components/ui/game';
import { MascotSays } from '../components/Mascot';
import { PIECES, STAGES, stepKey, medalFor, MEDAL_EMOJI } from '../data/repertoire';
import { colors, radius, space, type, DISPLAY } from '../theme/theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;


/** Stars for a song, game-level style: fewer mistakes, more stars. */
export function starsFor(p: SongProgress | undefined): number {
  if (!p) return 0;
  if (p.bestMistakeCount === 0) return 3;
  if (p.bestMistakeCount <= 2) return 2;
  return 1;
}

export function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3].map((i) => (
        <Text key={i} style={{ fontSize: size, opacity: i <= n ? 1 : 0.22 }}>
          ⭐
        </Text>
      ))}
    </View>
  );
}

/**
 * Songs, the reward for learning notes.
 *
 * Songs you can already play sit on a shelf at the top. Every song can be
 * replayed for up to three stars, and the ones still locked show how close you
 * are: which notes you already know, and which you still need.
 */
export function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { state, reload } = useLocalState();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  const learned = useMemo(() => learnedNotes(state.attempts), [state.attempts]);
  const missingFor = useCallback((song: Song) => notesUsed(song).filter((n) => !learned.has(n)), [learned]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SONGS.filter((s) => {
      if (tag && !s.tags.includes(tag)) return false;
      if (!q) return true;
      return `${s.title} ${s.origin} ${s.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [query, tag]);

  const ready = useMemo(() => filtered.filter((s) => missingFor(s).length === 0), [filtered, missingFor]);
  // Closest-to-unlocked first, so the next reward is always at the top.
  const locked = useMemo(
    () => filtered.filter((s) => missingFor(s).length > 0).sort((a, b) => missingFor(a).length - missingFor(b).length),
    [filtered, missingFor]
  );
  const finishedCount =
    SONGS.filter((s) => state.progress[s.id]).length +
    state.scores.filter((s) => state.progress[s.id]).length +
    PIECES.filter((p) => (state.attempts[stepKey(p.id, 'perform')]?.tries ?? 0) > 0).length;
  const totalStars = SONGS.reduce((n, s) => n + starsFor(state.progress[s.id]), 0);

  const open = (song: Song) => navigation.navigate('SongDetail', { songId: song.id });

  const hazel = ready.length === 0 ? 'Learn 3 notes → 🎵' : 'Go for ⭐⭐⭐!';

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(3), paddingBottom: space(10) }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headRow}>
          <Text style={styles.title}>Songs</Text>
          <View style={styles.headRight}>
            <View style={styles.starPill}>
              <Text style={styles.starPillIcon}>⭐</Text>
              <Text style={styles.starPillText}>
                {totalStars}/{SONGS.length * 3}
              </Text>
            </View>
            <Pressable onPress={() => setSearching((v) => !v)} hitSlop={8} style={styles.searchBtn}>
              <Icon name="search" size={18} color={colors.textHi} weight={2} />
            </Pressable>
          </View>
        </View>

        {searching && (
          <View style={styles.search}>
            <Icon name="search" size={16} color={colors.textLow} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder="Search songs"
              placeholderTextColor={colors.textLow}
              style={styles.searchInput}
            />
          </View>
        )}

        <MascotSays size={78} mood={ready.length ? 'play' : 'point'} message={hazel} />

        {/* What you've finished, as a surfable 3D collection. */}
        {!query && (
          <Pressable onPress={() => navigation.navigate('Collection')} accessibilityLabel="My collection">
            {({ pressed }) => (
              <View style={[styles.collection, pressed && { opacity: 0.85 }]}>
                <View style={styles.collectionStack}>
                  {[2, 1, 0].map((i) => (
                    <View key={i} style={[styles.collectionCard, { left: i * 12, top: -i * 6, opacity: 1 - i * 0.25, transform: [{ rotate: `${-8 + i * 4}deg` }] }]}>
                      <SongCover seed={`stack-${i}`} size={44} radius={4} />
                    </View>
                  ))}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.collectionTitle}>My collection</Text>
                  <Text style={styles.collectionMeta}>
                    {finishedCount ? `${finishedCount} finished · swipe through them` : 'Finish a song to start it'}
                  </Text>
                </View>
                <Icon name="chevron" size={18} color={colors.textMid} weight={2} />
              </View>
            )}
          </Pressable>
        )}

        {/* Every score in the app on one bookshelf: browse, pull one out, open it. */}
        {!query && <LibraryShelf state={state} learned={learned} navigation={navigation} />}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tags} style={styles.bleed}>
          {[null, ...ALL_TAGS].map((t) => {
            const on = tag === t;
            return (
              <Pressable key={t ?? 'all'} onPress={() => setTag(t)} style={[styles.tagPill, on && styles.tagPillOn]}>
                <Text style={[styles.tagText, on && styles.tagTextOn]}>{t ?? 'All'}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {ready.length > 0 && (
          <View>
            <Text style={styles.section}>Ready to play</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf} style={styles.bleed}>
              {ready.map((song) => (
                <Pressable key={song.id} onPress={() => open(song)}>
                  {({ pressed }) => (
                    <View style={[styles.shelfCard, pressed && styles.shelfPressed]}>
                      <SongCover seed={song.id} size={128} radius={radius.lg} />
                      <Text style={styles.shelfTitle} numberOfLines={1}>
                        {song.title}
                      </Text>
                      <Stars n={starsFor(state.progress[song.id])} />
                    </View>
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* The learner's own music, imported from MusicXML or MIDI. */}
        {!query && !tag && (
          <View>
            <Text style={styles.section}>🎼 My scores</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf} style={styles.bleed}>
              <Pressable onPress={() => navigation.navigate('ImportScore')} accessibilityLabel="Add a score">
                {({ pressed }) => (
                  <View style={[styles.shelfCard, styles.addCard, pressed && styles.shelfPressed]}>
                    <View style={styles.addPlus}>
                      <Text style={styles.addPlusText}>+</Text>
                    </View>
                    <Text style={styles.shelfTitle}>Add a score</Text>
                    <Text style={styles.addMeta}>MusicXML · MIDI</Text>
                  </View>
                )}
              </Pressable>
              {state.scores.map((s) => (
                <Pressable key={s.id} onPress={() => navigation.navigate('MyScore', { scoreId: s.id })}>
                  {({ pressed }) => (
                    <View style={[styles.shelfCard, pressed && styles.shelfPressed]}>
                      <SongCover seed={s.id} size={128} radius={radius.lg} />
                      <Text style={styles.shelfTitle} numberOfLines={1}>
                        {s.title}
                      </Text>
                      <Stars n={starsFor(state.progress[s.id])} />
                    </View>
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Harder, real repertoire: each opens its own learning path. */}
        {!query && !tag && (
          <View>
            <Text style={styles.section}>🎭 Concert pieces</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf} style={styles.bleed}>
              {PIECES.map((p) => {
                const medal = medalFor(state.attempts[stepKey(p.id, 'perform')]?.bestMistakes);
                const stage = STAGES.find((st) => st.id === p.stage)!;
                return (
                  <Pressable key={p.id} onPress={() => navigation.navigate('Piece', { pieceId: p.id })}>
                    {({ pressed }) => (
                      <View style={[styles.shelfCard, { borderColor: stage.color }, pressed && styles.shelfPressed]}>
                        <SongCover seed={p.id} size={128} radius={radius.lg} />
                        <Text style={styles.shelfTitle} numberOfLines={1}>
                          {p.title}
                        </Text>
                        <Text style={[styles.pieceLevel, { color: stage.color }]}>
                          {medal ? MEDAL_EMOJI[medal] + ' ' : ''}
                          {'★'.repeat(p.level)}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {locked.length > 0 && (
          <View style={{ gap: space(3) }}>
            <Text style={styles.section}>Coming up</Text>
            {locked.map((song) => {
              const used = notesUsed(song);
              const missing = missingFor(song);
              return (
                <ChunkyCard key={song.id} onPress={() => open(song)} style={styles.row}>
                  <View>
                    <SongCover seed={song.id} size={60} radius={radius.md} style={styles.lockedCover} />
                    <View style={styles.lockBadge}>
                      <Icon name="lock" size={12} color={colors.textHi} weight={2.2} />
                    </View>
                  </View>
                  <View style={{ flex: 1, gap: space(1.5) }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {song.title}
                    </Text>
                    <View style={styles.noteBar}>
                      {used.map((n) => (
                        <View key={n} style={[styles.noteSeg, !missing.includes(n) && styles.noteSegOn]} />
                      ))}
                    </View>
                    <Text style={styles.rowMeta} numberOfLines={1}>
                      Learn {missing.map((n) => FINGERING_BY_NOTE[n]?.label ?? n).join(', ')}
                    </Text>
                  </View>
                </ChunkyCard>
              );
            })}
          </View>
        )}

        {ready.length > 0 && (
          <View style={{ gap: space(3) }}>
            <Text style={styles.section}>All songs</Text>
            {ready.map((song) => (
              <ChunkyCard key={song.id} onPress={() => open(song)} style={styles.row}>
                <SongCover seed={song.id} size={60} radius={radius.md} />
                <View style={{ flex: 1, gap: space(1) }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {song.title}
                  </Text>
                  <Stars n={starsFor(state.progress[song.id])} size={12} />
                </View>
                <View style={styles.playBtn}>
                  <Icon name="play" size={16} color={colors.onAccent} fill={colors.onAccent} weight={1.5} />
                </View>
              </ChunkyCard>
            ))}
          </View>
        )}

        {filtered.length === 0 && (
          <MascotSays size={78} mood="wow" message="No match 🤔" />
        )}
      </ScrollView>
    </View>
  );
}

type ShelfFilter = 'all' | 'songs' | 'concert' | 'mine';
const DIFFICULTY = ['', 'Easy', 'Medium', 'Hard'];

/**
 * The library: songs, concert pieces and the learner's own scores as books on
 * a 3D shelf. Swipe along it, tap a book to take it out and see its cover and
 * details below, then open it (or tap the book again).
 */
function LibraryShelf({ state, learned, navigation }: { state: LocalState; learned: Set<string>; navigation: Nav }) {
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [picked, setPicked] = useState<string | null>(null);

  const books = useMemo<ShelfBook[]>(() => {
    const out: ShelfBook[] = [];
    if (filter === 'all' || filter === 'songs') {
      SONGS.forEach((s) => out.push({ id: `song:${s.id}`, title: s.title, subtitle: s.origin, badge: DIFFICULTY[s.difficulty] }));
    }
    if (filter === 'all' || filter === 'concert') {
      PIECES.forEach((p) => out.push({ id: `piece:${p.id}`, title: p.title, subtitle: p.composer, badge: `Concert · level ${p.level}` }));
    }
    if (filter === 'all' || filter === 'mine') {
      state.scores.forEach((sc) => out.push({ id: `score:${sc.id}`, title: sc.title, subtitle: sc.composer ?? 'My score', badge: 'My score' }));
    }
    return out;
  }, [filter, state.scores]);

  const open = (bookId: string) => {
    const [kind, id] = [bookId.slice(0, bookId.indexOf(':')), bookId.slice(bookId.indexOf(':') + 1)];
    if (kind === 'song') navigation.navigate('SongDetail', { songId: id });
    else if (kind === 'piece') navigation.navigate('Piece', { pieceId: id });
    else navigation.navigate('MyScore', { scoreId: id });
  };

  const chooseFilter = (f: ShelfFilter) => {
    setFilter(f);
    setPicked(null);
  };

  const filters: [ShelfFilter, string][] = [
    ['all', 'All'],
    ['songs', 'Songs'],
    ['concert', 'Concert'],
    ...(state.scores.length ? ([['mine', 'Mine']] as [ShelfFilter, string][]) : []),
  ];

  return (
    <View style={{ gap: space(3) }}>
      <View style={styles.libHead}>
        <Text style={styles.section}>📚 Library</Text>
        <Text style={styles.libCount}>{books.length} scores</Text>
      </View>
      <View style={styles.libFilters}>
        {filters.map(([f, label]) => (
          <Pressable key={f} onPress={() => chooseFilter(f)} style={[styles.tagPill, filter === f && styles.tagPillOn]}>
            <Text style={[styles.tagText, filter === f && styles.tagTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.libShelf}>
        <Bookshelf3D books={books} onSelect={setPicked} onOpen={open} style={StyleSheet.absoluteFill} />
      </View>
      {picked ? (
        <BookDetail bookId={picked} state={state} learned={learned} onOpen={() => open(picked)} />
      ) : (
        <Text style={styles.libHint}>Tap a book to take it off the shelf · tap again to open</Text>
      )}
    </View>
  );
}

/** What the book that's out is, and whether it can be played yet. */
function BookDetail({
  bookId,
  state,
  learned,
  onOpen,
}: {
  bookId: string;
  state: LocalState;
  learned: Set<string>;
  onOpen: () => void;
}) {
  const kind = bookId.slice(0, bookId.indexOf(':'));
  const id = bookId.slice(bookId.indexOf(':') + 1);
  let title = '';
  let sub = '';
  let meta: React.ReactNode = null;

  if (kind === 'song') {
    const song = SONGS.find((s) => s.id === id);
    if (!song) return null;
    const missing = notesUsed(song).filter((n) => !learned.has(n));
    title = song.title;
    sub = `${song.origin} · ${DIFFICULTY[song.difficulty]}`;
    meta = (
      <View style={styles.libMetaRow}>
        <Stars n={starsFor(state.progress[song.id])} size={13} />
        <Text style={[styles.libMeta, !missing.length && { color: colors.success }]}>
          {missing.length ? `Learn ${missing.map((n) => FINGERING_BY_NOTE[n]?.label ?? n).join(', ')} first` : 'Ready to play'}
        </Text>
      </View>
    );
  } else if (kind === 'piece') {
    const piece = PIECES.find((p) => p.id === id);
    if (!piece) return null;
    const stage = STAGES.find((st) => st.id === piece.stage)!;
    const medal = medalFor(state.attempts[stepKey(piece.id, 'perform')]?.bestMistakes);
    title = piece.title;
    sub = `${piece.composer} · ${piece.year}`;
    meta = (
      <Text style={[styles.libMeta, { color: stage.color }]}>
        {stage.emoji} {stage.title} · {'★'.repeat(piece.level)} · {piece.timeSig}
        {medal ? `  ${MEDAL_EMOJI[medal]}` : ''}
      </Text>
    );
  } else {
    const score = state.scores.find((s) => s.id === id);
    if (!score) return null;
    title = score.title;
    sub = score.composer ?? 'My score';
    meta = (
      <View style={styles.libMetaRow}>
        <Stars n={starsFor(state.progress[score.id])} size={13} />
        <Text style={styles.libMeta}>{score.events.filter((e) => e.pitch).length} notes · imported</Text>
      </View>
    );
  }

  return (
    <View style={styles.libCard}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.libTitle} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.libSub} numberOfLines={1}>
          {sub}
        </Text>
        {meta}
      </View>
      <PrimaryButton label="Open" onPress={onOpen} style={styles.libOpen} />
    </View>
  );
}

const styles = StyleSheet.create({
  collection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(4),
    paddingVertical: space(4),
    paddingLeft: space(4),
    paddingRight: space(4),
    borderRadius: radius.xl,
    backgroundColor: '#050505',
    borderWidth: 1,
    borderColor: colors.lineHi,
  },
  collectionStack: { width: 74, height: 50 },
  collectionCard: { position: 'absolute', top: 0, borderRadius: 4, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(0,0,0,0.6)' },
  collectionTitle: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.textHi, letterSpacing: -0.3 },
  collectionMeta: { fontSize: 12, fontWeight: '600', color: colors.textLow },
  libHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  libCount: { fontSize: 13, fontWeight: '700', color: colors.textLow },
  libFilters: { flexDirection: 'row', gap: space(2) },
  libShelf: {
    height: 330,
    marginHorizontal: -space(4),
    // A dim bookcase back wall behind the transparent 3D view.
    backgroundColor: '#0c0907',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  libHint: { fontSize: 13, fontWeight: '600', color: colors.textLow, textAlign: 'center' },
  libCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.lineHi,
  },
  libTitle: { fontFamily: DISPLAY, fontSize: 20, fontWeight: '800', color: colors.textHi },
  libSub: { fontSize: 13, fontWeight: '600', color: colors.textMid },
  libMetaRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), marginTop: 2 },
  libMeta: { fontSize: 12, fontWeight: '700', color: colors.textLow, marginTop: 2 },
  libOpen: { height: 46, paddingHorizontal: space(5) },

  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(5) },
  bleed: { marginHorizontal: -space(4) },

  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...type.title },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  starPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    paddingHorizontal: space(3),
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.cardHi,
  },
  starPillIcon: { fontSize: 13 },
  starPillText: { fontSize: 13, fontWeight: '800', color: colors.textHi },
  searchBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.cardHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    height: 44,
    paddingHorizontal: space(3),
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.cardHi,
  },
  searchInput: { flex: 1, color: colors.textHi, fontSize: 15, padding: 0 },

  tags: { gap: space(2), paddingHorizontal: space(4) },
  tagPill: { paddingHorizontal: space(3.5), height: 32, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.card },
  tagPillOn: { backgroundColor: colors.textHi },
  tagText: { fontSize: 13, fontWeight: '700', color: colors.textMid },
  tagTextOn: { color: colors.onAccent },

  section: { fontFamily: DISPLAY, fontSize: 21, fontWeight: '800', color: colors.textHi, marginBottom: space(1) },

  shelf: { gap: space(3), paddingHorizontal: space(4), paddingTop: space(2) },
  shelfCard: {
    width: 152,
    padding: space(3),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.cardHi,
    gap: space(2),
  },
  shelfPressed: { borderBottomWidth: 2, marginTop: 3 },
  shelfTitle: { fontSize: 14, fontWeight: '800', color: colors.textHi },
  pieceLevel: { fontSize: 12, fontWeight: '800' },
  addCard: { borderStyle: 'dashed', justifyContent: 'center' },
  addPlus: {
    width: 128,
    height: 128,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlusText: { fontSize: 48, fontWeight: '600', color: colors.accent, marginTop: -4 },
  addMeta: { fontSize: 12, fontWeight: '700', color: colors.textLow },

  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  lockedCover: { opacity: 0.45 },
  lockBadge: {
    position: 'absolute',
    top: 18,
    left: 18,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 16, fontWeight: '800', color: colors.textHi },
  rowMeta: { fontSize: 12, fontWeight: '600', color: colors.textLow },
  noteBar: { flexDirection: 'row', gap: 3 },
  noteSeg: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.cardTop },
  noteSegOn: { backgroundColor: colors.success },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    borderBottomWidth: 3,
    borderBottomColor: colors.accentEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
