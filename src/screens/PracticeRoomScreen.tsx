import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useLocalState } from '../storage/useLocalState';
import { UNITS } from '../data/curriculum';
import { openItem } from '../navigation/openItem';
import { CHEER_EMOJI, randomName, sendCheer, updateProfile, usePresence, type Player } from '../online/presence';
import { hazelSvg, type HazelFur } from '../components/hazel/hazelSvg';
import { wearFur } from '../storage/closet';
import { Mascot } from '../components/Mascot';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { SvgXml } from 'react-native-svg';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'PracticeRoom'>;

const MAX_SHOWN = 24;

const minutesSince = (t: number) => Math.max(0, Math.floor((Date.now() - t) / 60000));

/**
 * The practice room: everyone who has the app open right now, as squirrels in
 * one classroom. Practising squirrels play; tap one to cheer them on. Press
 * Start and you're playing too — everyone sees it.
 */
export function PracticeRoomScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { state, reload } = useLocalState();
  const { connected, players, me } = usePresence();
  const [picking, setPicking] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string; emoji: string } | null>(null);
  const [editing, setEditing] = useState(false);

  // You first, then whoever is playing, then the lobby.
  const seated = useMemo(() => {
    const others = players.filter((p) => p.id !== me?.id);
    others.sort((a, b) => (a.state === b.state ? a.since - b.since : a.state === 'practicing' ? -1 : 1));
    const self: Player | null = me
      ? players.find((p) => p.id === me.id) ?? { ...me, items: [], state: 'lobby', piece: null, since: Date.now() }
      : null;
    return [...(self ? [self] : []), ...others];
  }, [players, me]);
  const practicing = players.filter((p) => p.state === 'practicing').length;

  const startPracticing = () => {
    const done = (k: string) => (state.attempts[k]?.tries ?? 0) > 0;
    for (const u of UNITS) {
      const l = u.lessons.find((x) => !done(x.id));
      if (l) return openItem(navigation, { kind: 'lesson', refId: l.id });
      if (u.checkpoint && !done(u.checkpoint.id)) return openItem(navigation, { kind: 'checkpoint', refId: u.checkpoint.id });
    }
    navigation.navigate('Home', { level: state.level ?? 'beginner' });
  };

  const cheer = (to: string, emoji: (typeof CHEER_EMOJI)[number]) => {
    sendCheer(to, emoji);
    setPicking(null);
    setSent({ id: to, emoji });
    setTimeout(() => setSent((s) => (s?.id === to ? null : s)), 1500);
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: space(30) }]}>
        <ScreenHeader
          title="🏫 Practice Room"
          onBack={() => navigation.goBack()}
          right={<View style={[styles.dot, { backgroundColor: connected ? colors.success : colors.textLow }]} />}
        />

        {/* The classroom. */}
        <View style={styles.room}>
          <View style={styles.wall}>
            <View style={styles.board}>
              <Text style={styles.boardBig}>{connected ? practicing : '—'}</Text>
              <Text style={styles.boardSmall}>{connected ? 'practicing now 🎵' : 'offline'}</Text>
            </View>
            <Mascot size={92} mood={practicing > 0 ? 'cheer' : 'point'} style={styles.teacher} />
          </View>

          <View style={styles.floor}>
            {seated.slice(0, MAX_SHOWN).map((p) => {
              const isMe = p.id === me?.id;
              const playing = p.state === 'practicing';
              return (
                <Pressable
                  key={p.id}
                  style={styles.seat}
                  onPress={() => (isMe ? setEditing((v) => !v) : setPicking(picking === p.id ? null : p.id))}
                >
                  {sent?.id === p.id && <Text style={styles.sentFloat}>{sent.emoji}</Text>}
                  <Mascot size={78} fur={p.fur} items={p.items} mood={playing ? 'play' : isMe ? 'wave' : 'idle'} />
                  <View style={styles.stand} />
                  <View style={[styles.tag, isMe && styles.tagMe]}>
                    <Text style={[styles.tagName, isMe && { color: colors.onAccent }]} numberOfLines={1}>
                      {isMe ? 'You' : p.name}
                    </Text>
                  </View>
                  {playing && (
                    <Text style={styles.playing} numberOfLines={1}>
                      🎵 {p.piece ?? 'practicing'} · {minutesSince(p.since)}′
                    </Text>
                  )}

                  {picking === p.id && (
                    <View style={styles.picker}>
                      {CHEER_EMOJI.map((e) => (
                        <Pressable key={e} onPress={() => cheer(p.id, e)} hitSlop={4} style={styles.pickerBtn}>
                          <Text style={styles.pickerEmoji}>{e}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </Pressable>
              );
            })}
            {seated.length > MAX_SHOWN && <Text style={styles.more}>+{seated.length - MAX_SHOWN}</Text>}
          </View>
        </View>

        {/* Tap yourself: change name or fur. Only furs you own; more in the shop. */}
        {editing && me && (
          <View style={styles.editor}>
            <View style={styles.furRow}>
              {state.ownedFurs.map((f: HazelFur) => (
                <Pressable key={f} onPress={() => void wearFur(f).then(reload)} style={[styles.fur, state.fur === f && styles.furOn]}>
                  <SvgXml xml={hazelSvg({ fur: f, face: 'happy' })} width={40} height={44} />
                </Pressable>
              ))}
              <Pressable onPress={() => navigation.navigate('Shop')} style={[styles.fur, styles.furShop]} accessibilityLabel="Get more furs">
                <Text style={styles.furShopText}>🛍️</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => void updateProfile({ name: randomName() })} style={styles.dice}>
              <Text style={styles.diceText}>🎲 {me.name}</Text>
            </Pressable>
          </View>
        )}

        {!connected && <Text style={styles.offline}>Can’t reach the room server — just you and me for now 🐿️</Text>}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <Pressable onPress={startPracticing}>
          {({ pressed }) => (
            <View style={[styles.cta, pressed && styles.ctaPressed]}>
              <Text style={styles.ctaText}>START PRACTICING</Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(4) },
  dot: { width: 12, height: 12, borderRadius: 6 },

  room: { borderRadius: radius.xl, overflow: 'hidden', borderWidth: 2, borderColor: colors.cardHi },
  wall: {
    backgroundColor: '#18213A',
    paddingTop: space(5),
    paddingHorizontal: space(5),
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  board: {
    flex: 1,
    marginBottom: space(5),
    marginRight: space(3),
    paddingVertical: space(3),
    borderRadius: radius.md,
    borderWidth: 4,
    borderColor: '#8A5A34',
    backgroundColor: '#22473A',
    alignItems: 'center',
  },
  boardBig: { fontFamily: DISPLAY, fontSize: 34, fontWeight: '800', color: '#F2F4F7' },
  boardSmall: { fontSize: 13, fontWeight: '700', color: 'rgba(242,244,247,0.8)' },
  teacher: { marginBottom: -4 },

  floor: {
    backgroundColor: '#3A2A1F',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    paddingVertical: space(5),
    paddingHorizontal: space(2),
    rowGap: space(5),
    minHeight: 220,
  },
  seat: { width: '33.33%', alignItems: 'center' },
  stand: { width: 34, height: 5, borderRadius: 3, backgroundColor: '#1A1410', marginTop: -2 },
  tag: { marginTop: space(2), paddingHorizontal: space(2), height: 22, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', maxWidth: '96%' },
  tagMe: { backgroundColor: colors.accent },
  tagName: { fontSize: 11, fontWeight: '800', color: colors.textHi },
  playing: { fontSize: 10, fontWeight: '700', color: '#FFE58A', marginTop: 3, maxWidth: '96%' },
  sentFloat: { position: 'absolute', top: -14, fontSize: 28, zIndex: 3 },
  more: { width: '100%', textAlign: 'center', fontSize: 14, fontWeight: '800', color: colors.textMid },

  picker: {
    position: 'absolute',
    top: -8,
    flexDirection: 'row',
    gap: 2,
    padding: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.textHi,
    zIndex: 5,
  },
  pickerBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  pickerEmoji: { fontSize: 18 },

  editor: { gap: space(3), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card },
  furRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  furShop: { width: 52, height: 56, alignItems: 'center', justifyContent: 'center', borderColor: colors.cardHi, borderStyle: 'dashed' },
  furShopText: { fontSize: 22 },
  fur: { padding: 4, borderRadius: radius.lg, borderWidth: 2, borderColor: 'transparent' },
  furOn: { borderColor: colors.accent },
  dice: { alignSelf: 'center', paddingHorizontal: space(4), height: 36, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.cardHi },
  diceText: { fontSize: 14, fontWeight: '800', color: colors.textHi },

  offline: { fontSize: 13, fontWeight: '600', color: colors.textLow, textAlign: 'center' },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space(4),
    paddingTop: space(3),
    backgroundColor: colors.bg,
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
  ctaText: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', letterSpacing: 1, color: colors.onAccent },
});
