import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Text, TextInput } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ExperienceLevel, RootStackParamList } from '../navigation/types';
import { KIND_LABEL, TIERS, TIER_COLOR, TIER_LABEL, tierIndex, tunesOfTier, type Tier, type Tune, type TuneKind } from '../data/catalog';
import { useLocalState } from '../storage/useLocalState';
import type { SongProgress } from '../storage/localStore';
import { Icon } from '../components/ui/Icon';
import { SongCover, songCoverIconPath } from '../components/ui/SongCover';
import { Bookshelf3D, type ShelfBook } from '../components/Bookshelf3D';
import { PIECES, STAGES, stepKey, medalFor } from '../data/repertoire';
import { hasPlus, PLUS_FOR_SALE, PLUS_FREE, useBilling } from '../billing/billing';
import { useFrameSize } from '../hooks/useFrameSize';
import { useT } from '../i18n';
import { TabBack } from '../navigation/TabBack';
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
    <View style={{ flexDirection: 'row', gap: 2 }} accessibilityLabel={`${n} of 3 stars`}>
      {[1, 2, 3].map((i) => (
        <Icon key={i} name="star" size={size} color={i <= n ? colors.accent : colors.cardTop} fill={i <= n ? colors.accent : colors.cardTop} weight={1} />
      ))}
    </View>
  );
}

type Filter = 'all' | 'new' | TuneKind;

/** Why a tune can't be played yet, if it can't. */
export function tuneLock(tune: Tune, level: ExperienceLevel | null, plus: boolean): 'plus' | 'level' | null {
  if (tierIndex(tune.tier) > tierIndex(level)) return 'level';
  if (tune.premium && !plus && PLUS_FOR_SALE) return 'plus';
  return null;
}

/**
 * Songs: the catalog, a level at a time.
 *
 * Three level tabs across the top; under them a wall of covers. Free scores
 * come first, then a band that says how many more Plus adds, then those. A
 * cover with a crown opens the Plus page; one from a level you have not
 * reached yet says so. Your own imported scores and the concert pieces sit in
 * two shelves above the wall.
 */
export function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const t = useT();
  const { width } = useFrameSize();
  const { state, reload } = useLocalState();
  const billing = useBilling();
  const plus = hasPlus(billing);
  const level = state.level ?? 'beginner';
  const [tier, setTier] = useState<Tier | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  // Open on the learner's own level until they pick another.
  const shown: Tier = tier ?? level;
  const all = useMemo(() => tunesOfTier(shown), [shown]);
  const tierLocked = tierIndex(shown) > tierIndex(level);

  const kinds = useMemo(() => [...new Set(all.map((x) => x.kind))], [all]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = all.filter((x) => {
      if (filter === 'new' ? !!state.progress[x.id] : filter !== 'all' && x.kind !== filter) return false;
      return !q || `${x.title} ${x.by}`.toLowerCase().includes(q);
    });
    const free = list.filter((x) => !x.premium);
    const paid = list.filter((x) => x.premium);
    type Row = { key: string; kind: 'pair'; items: Tune[] } | { key: string; kind: 'band'; count: number };
    const out: Row[] = [];
    const pairs = (items: Tune[], tag: string) => {
      for (let i = 0; i < items.length; i += 2) out.push({ key: `${tag}${items[i].id}`, kind: 'pair', items: items.slice(i, i + 2) });
    };
    pairs(free, 'f');
    // Plus scores are left out while Plus can be neither bought nor had free.
    if (paid.length && (PLUS_FOR_SALE || PLUS_FREE)) {
      if (!plus) out.push({ key: 'band', kind: 'band', count: paid.length });
      pairs(paid, 'p');
    }
    return out;
  }, [all, filter, query, plus, state.progress]);

  // The shelf: every free song of this level (the chips narrow it too).
  const [picked, setPicked] = useState<string | null>(null);
  const shelfTunes = useMemo(
    () => all.filter((x) => !x.premium && (filter === 'all' || (filter === 'new' ? !state.progress[x.id] : x.kind === filter))),
    [all, filter, state.progress]
  );
  const books = useMemo<ShelfBook[]>(
    () =>
      shelfTunes.map((x) => ({
        id: x.id,
        title: x.title,
        subtitle: x.by,
        badge: t(KIND_LABEL[x.kind]),
        icon: songCoverIconPath(x.id, x.title, x.by),
      })),
    [shelfTunes, t]
  );
  const pickedTune = picked ? shelfTunes.find((x) => x.id === picked) : undefined;
  // A new set of books goes back on the shelf with none taken out.
  useEffect(() => setPicked(null), [books]);

  const played = all.filter((x) => state.progress[x.id]).length;
  const stars = all.reduce((n, x) => n + starsFor(state.progress[x.id]), 0);
  const finishedCount =
    Object.keys(state.progress).length + PIECES.filter((p) => (state.attempts[stepKey(p.id, 'perform')]?.tries ?? 0) > 0).length;

  const cardW = (Math.min(width, 560) - space(4) * 2 - space(3)) / 2;

  const open = (tune: Tune) => {
    const lock = tuneLock(tune, level, plus);
    if (lock === 'plus') return navigation.navigate('Paywall', { from: 'songs', tuneId: tune.id });
    navigation.navigate('SongDetail', { songId: tune.id });
  };

  const header = (
    <View style={styles.head}>
      <TabBack />
      <View style={styles.headRow}>
        <Text style={styles.title}>{t('Songs')}</Text>
        <View style={styles.headRight}>
          <View style={styles.starPill}>
            <Icon name="star" size={14} color={colors.accent} fill={colors.accent} weight={1} />
            <Text style={styles.starPillText}>{stars}</Text>
          </View>
          <Pressable onPress={() => setSearching((v) => !v)} hitSlop={8} style={styles.roundBtn} accessibilityRole="button" accessibilityLabel={t('Search songs')}>
            <Icon name={searching ? 'close' : 'search'} size={18} color={colors.textHi} weight={2} />
          </Pressable>
        </View>
      </View>

      {searching && (
        <View style={styles.search}>
          <Icon name="search" size={16} color={colors.textMid} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder={t('Search songs')}
            placeholderTextColor={colors.textLow}
            style={styles.searchInput}
            returnKeyType="search"
          />
        </View>
      )}

      {!query && (
        <>
          {/* Your own things: the collection, imported scores, concert pieces. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf} style={styles.bleed}>
            <Pressable onPress={() => navigation.navigate('Collection')} accessibilityRole="button">
              {({ pressed }) => (
                <View style={[styles.mine, pressed && styles.minePressed]}>
                  <View style={styles.mineStack}>
                    {[2, 1, 0].map((i) => (
                      <View key={i} style={[styles.mineCard, { left: i * 10, top: 6 - i * 3, transform: [{ rotate: `${-8 + i * 5}deg` }] }]}>
                        <SongCover seed={`stack-${i}`} size={40} radius={4} />
                      </View>
                    ))}
                  </View>
                  <Text style={styles.mineTitle}>{t('Collection')}</Text>
                  <Text style={styles.mineCount}>{finishedCount}</Text>
                </View>
              )}
            </Pressable>
            <Pressable onPress={() => navigation.navigate('ImportScore')} accessibilityRole="button">
              {({ pressed }) => (
                <View style={[styles.mine, styles.mineAdd, pressed && styles.minePressed]}>
                  <View style={styles.minePlus}>
                    <Icon name="plus" size={22} color={colors.accent} weight={2.4} />
                  </View>
                  <Text style={styles.mineTitle}>{t('Add a score')}</Text>
                </View>
              )}
            </Pressable>
            {state.scores.map((s) => (
              <Pressable key={s.id} onPress={() => navigation.navigate('MyScore', { scoreId: s.id })} accessibilityRole="button">
                {({ pressed }) => (
                  <View style={[styles.mine, pressed && styles.minePressed]}>
                    <SongCover seed={s.id} title={s.title} by={s.composer ?? undefined} size={52} radius={radius.md} />
                    <Text style={styles.mineTitle} numberOfLines={1}>
                      {s.title}
                    </Text>
                  </View>
                )}
              </Pressable>
            ))}
            {PIECES.map((p) => {
              const medal = medalFor(state.attempts[stepKey(p.id, 'perform')]?.bestMistakes);
              const stage = STAGES.find((st) => st.id === p.stage)!;
              return (
                <Pressable key={p.id} onPress={() => navigation.navigate('Piece', { pieceId: p.id })} accessibilityRole="button">
                  {({ pressed }) => (
                    <View style={[styles.mine, { borderColor: stage.color }, pressed && styles.minePressed]}>
                      <View>
                        <SongCover seed={p.id} title={p.title} by={p.composer} size={52} radius={radius.md} />
                        {medal && (
                          <View style={styles.medal}>
                            <Icon name="trophy" size={11} color={colors.onAccent} weight={2.4} />
                          </View>
                        )}
                      </View>
                      <Text style={styles.mineTitle} numberOfLines={1}>
                        {p.title}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}

      {/* The three levels. */}
      <View style={styles.tiers}>
        {TIERS.map((id) => {
          const on = id === shown;
          const locked = tierIndex(id) > tierIndex(level);
          return (
            <Pressable key={id} style={{ flex: 1 }} onPress={() => setTier(id)} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <View style={[styles.tier, on && { backgroundColor: TIER_COLOR[id] }]}>
                {locked && <Icon name="lock" size={13} color={on ? colors.onAccent : colors.textMid} weight={2.4} />}
                <Text style={[styles.tierText, on && { color: colors.onAccent }]} numberOfLines={1}>
                  {t(TIER_LABEL[id])}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {tierLocked ? (
        <View style={styles.tierNote}>
          <Icon name="lock" size={16} color={colors.textMid} weight={2.2} />
          <Text style={styles.tierNoteText}>
            {t('Finish the {level} course to play these', { level: t(TIER_LABEL[TIERS[tierIndex(shown) - 1]]) })}
          </Text>
        </View>
      ) : (
        <View style={styles.tierNote}>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(played / Math.max(1, all.length)) * 100}%`, backgroundColor: TIER_COLOR[shown] }]} />
          </View>
          <Text style={styles.progressText}>
            {played}/{all.length}
          </Text>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={styles.bleed}>
        {(['all', 'new', ...kinds] as Filter[]).map((f) => {
          const on = filter === f;
          const label = f === 'all' ? t('All') : f === 'new' ? t('Not played') : t(KIND_LABEL[f]);
          return (
            <Pressable key={f} onPress={() => setFilter(f)} style={[styles.chip, on && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Every free song of this level as a book: swipe along, tap one out, tap again to open. */}
      {!query && books.length > 0 && (
        <View style={styles.shelfBlock}>
          <View style={styles.shelf3d}>
            <Bookshelf3D
              books={books}
              onSelect={setPicked}
              onOpen={(id) => {
                const x = shelfTunes.find((s) => s.id === id);
                if (x) open(x);
              }}
              style={StyleSheet.absoluteFill}
            />
          </View>
          {pickedTune ? (
            <Pressable onPress={() => open(pickedTune)} accessibilityRole="button">
              {({ pressed }) => (
                <View style={[styles.pickCard, pressed && styles.cardPressed]}>
                  <SongCover seed={pickedTune.id} title={pickedTune.title} by={pickedTune.by} size={48} radius={radius.md} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {pickedTune.title}
                    </Text>
                    <View style={styles.cardFoot}>
                      <Text style={styles.cardBy} numberOfLines={1}>
                        {pickedTune.by}
                      </Text>
                      {!tuneLock(pickedTune, level, plus) && <Stars n={starsFor(state.progress[pickedTune.id])} size={11} />}
                    </View>
                  </View>
                  <View style={styles.pickOpen}>
                    <Text style={styles.pickOpenText}>{t('Open')}</Text>
                  </View>
                </View>
              )}
            </Pressable>
          ) : (
            <Text style={styles.shelfHint}>{t('{n} songs · tap a book to take it out', { n: books.length })}</Text>
          )}
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingTop: insets.top + space(3), paddingBottom: space(10), paddingHorizontal: space(4) }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={6}
        windowSize={7}
        renderItem={({ item }) =>
          item.kind === 'band' ? (
            <Pressable onPress={() => navigation.navigate('Paywall', { from: 'songs' })} accessibilityRole="button">
              {({ pressed }) => (
                <View style={[styles.band, pressed && styles.bandPressed]}>
                  <View style={styles.bandIcon}>
                    <Icon name="crown" size={22} color={colors.onAccent} weight={2.2} />
                  </View>
                  <Text style={styles.bandTitle}>{t('{n} more with Plus', { n: item.count })}</Text>
                  <Icon name="chevron" size={18} color={colors.onAccent} weight={2.4} />
                </View>
              )}
            </Pressable>
          ) : (
            <View style={styles.pair}>
              {item.items.map((tune) => {
                const lock = tuneLock(tune, level, plus);
                return (
                  <Pressable key={tune.id} onPress={() => open(tune)} accessibilityRole="button" accessibilityLabel={`${tune.title}, ${tune.by}`}>
                    {({ pressed }) => (
                      <View style={[styles.card, { width: cardW }, pressed && styles.cardPressed]}>
                        <View>
                          <SongCover seed={tune.id} title={tune.title} by={tune.by} size={cardW - space(3) * 2 - 4} radius={radius.lg} style={lock ? styles.dim : undefined} />
                          {lock && (
                            <View style={[styles.badge, lock === 'plus' && { backgroundColor: colors.accent }]}>
                              <Icon name={lock === 'plus' ? 'crown' : 'lock'} size={14} color={lock === 'plus' ? colors.onAccent : colors.textHi} weight={2.3} />
                            </View>
                          )}
                        </View>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {tune.title}
                        </Text>
                        <View style={styles.cardFoot}>
                          <Text style={styles.cardBy} numberOfLines={1}>
                            {tune.by}
                          </Text>
                          {!lock && <Stars n={starsFor(state.progress[tune.id])} size={11} />}
                        </View>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )
        }
        ListEmptyComponent={<Text style={styles.none}>{t('Nothing matches. Try another word.')}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  head: { gap: space(4), marginBottom: space(4) },
  bleed: { marginHorizontal: -space(4) },

  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...type.title },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  starPill: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingHorizontal: space(3), height: 36, borderRadius: radius.pill, backgroundColor: colors.cardHi },
  starPillText: { fontSize: 14, fontWeight: '800', color: colors.textHi },
  roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: space(2), height: 48, paddingHorizontal: space(3.5), borderRadius: radius.lg, borderWidth: 2, borderColor: colors.cardTop },
  searchInput: { flex: 1, color: colors.textHi, fontSize: 16, padding: 0 },

  shelf: { gap: space(2.5), paddingHorizontal: space(4) },
  mine: {
    width: 104,
    height: 116,
    padding: space(3),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.cardHi,
    justifyContent: 'space-between',
  },
  mineAdd: { borderStyle: 'dashed' },
  minePressed: { borderBottomWidth: 2, marginTop: 3 },
  mineStack: { width: 64, height: 52 },
  mineCard: { position: 'absolute', borderRadius: 4, overflow: 'hidden' },
  minePlus: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  mineTitle: { fontSize: 13, fontWeight: '800', color: colors.textHi },
  mineCount: { position: 'absolute', top: space(3), right: space(3), fontSize: 13, fontWeight: '800', color: colors.textMid },
  medal: { position: 'absolute', right: -5, bottom: -5, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },

  tiers: { flexDirection: 'row', padding: 4, gap: 4, borderRadius: radius.xl, backgroundColor: colors.card },
  tier: { height: 44, borderRadius: radius.lg, flexDirection: 'row', gap: space(1.5), alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(1) },
  tierText: { fontFamily: DISPLAY, fontSize: 15, fontWeight: '800', color: colors.textMid },
  tierNote: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 20 },
  tierNoteText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.textMid },
  progressBar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.cardHi, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4 },
  progressText: { fontSize: 13, fontWeight: '800', color: colors.textMid },

  filters: { gap: space(2), paddingHorizontal: space(4) },
  chip: { paddingHorizontal: space(4), height: 36, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.card },
  chipOn: { backgroundColor: colors.textHi },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.textMid },
  chipTextOn: { color: colors.onAccent },

  shelfBlock: { gap: space(3) },
  shelf3d: {
    height: 300,
    marginHorizontal: -space(4),
    // A dim bookcase back wall behind the transparent 3D view.
    backgroundColor: '#0c0907',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  shelfHint: { fontSize: 13, fontWeight: '700', color: colors.textLow, textAlign: 'center' },
  pickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(3),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.cardHi,
  },
  pickOpen: { height: 36, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' },
  pickOpenText: { fontSize: 14, fontWeight: '800', color: colors.onAccent },

  pair: { flexDirection: 'row', gap: space(3), marginBottom: space(3) },
  card: { padding: space(3), borderRadius: radius.xl, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.cardHi, gap: space(2) },
  cardPressed: { borderBottomWidth: 2, marginTop: 3 },
  dim: { opacity: 0.4 },
  badge: { position: 'absolute', top: space(2), right: space(2), width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textHi },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(2), minHeight: 16 },
  cardBy: { flex: 1, fontSize: 12, fontWeight: '600', color: colors.textMid },

  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    height: 64,
    paddingHorizontal: space(4),
    marginTop: space(2),
    marginBottom: space(5),
    borderRadius: radius.xl,
    backgroundColor: colors.accent,
    borderBottomWidth: 5,
    borderBottomColor: colors.accentEdge,
  },
  bandPressed: { borderBottomWidth: 0, marginTop: space(2) + 5 },
  bandIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(17,17,17,0.12)', alignItems: 'center', justifyContent: 'center' },
  bandTitle: { flex: 1, fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.onAccent },

  none: { fontSize: 15, fontWeight: '600', color: colors.textMid, textAlign: 'center', marginTop: space(8) },
});
