import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './ui/Text';
import { Icon } from './ui/Icon';
import { SongCover } from './ui/SongCover';
import { MascotSays } from './Mascot';
import type { LocalState } from '../storage/localStore';
import { PIECES, STAGES, stepKey, medalFor, MEDAL_EMOJI, type Medal, type Piece } from '../data/repertoire';
import { colors, radius, space, DISPLAY } from '../theme/theme';

const WIND = [0, 64, 0, -64];
const MEDAL_RING: Record<Medal, string> = { gold: '#FFD23F', silver: '#C4CAD4', bronze: '#E09A5B' };

/**
 * The concert path: four stages of real repertoire, a piece per stop.
 *
 * Practice Room → Recital → Concert Hall → Soloist. Each stop is a piece you
 * learn and then perform for a medal; performing it opens the next one. The
 * first stage is open from the start so a returning player can dive straight in.
 */
export function ConcertPath({ state, onOpen }: { state: LocalState; onOpen: (piece: Piece) => void }) {
  const [hint, setHint] = useState<string | null>(null);

  const medalOf = (p: Piece) => medalFor(state.attempts[stepKey(p.id, 'perform')]?.bestMistakes);
  const performed = (p: Piece) => medalOf(p) !== null;
  const unlocked = (p: Piece, i: number) => p.stage === 'room' || (i > 0 && performed(PIECES[i - 1]));
  const next = PIECES.find((p, i) => unlocked(p, i) && !performed(p));

  const tally = useMemo(() => {
    const t: Record<Medal, number> = { gold: 0, silver: 0, bronze: 0 };
    for (const p of PIECES) {
      const m = medalFor(state.attempts[stepKey(p.id, 'perform')]?.bestMistakes);
      if (m) t[m]++;
    }
    return t;
  }, [state.attempts]);

  return (
    <View style={styles.wrap}>
      <MascotSays
        size={88}
        mood={hint ? 'think' : next ? 'point' : 'cheer'}
        message={hint ?? (next ? `Next: ${next.title} 🎭` : 'Every medal won! 👑')}
      />

      <View style={styles.tally}>
        {(Object.keys(tally) as Medal[]).map((m) => (
          <View key={m} style={styles.tallyItem}>
            <Text style={styles.tallyEmoji}>{MEDAL_EMOJI[m]}</Text>
            <Text style={styles.tallyNum}>{tally[m]}</Text>
          </View>
        ))}
        <Text style={styles.tallyOf}>
          {tally.gold + tally.silver + tally.bronze}/{PIECES.length}
        </Text>
      </View>

      {STAGES.map((stage, si) => {
        const pieces = PIECES.map((p, i) => ({ p, i })).filter(({ p }) => p.stage === stage.id);
        return (
          <View key={stage.id} style={styles.stage}>
            <View style={[styles.banner, { backgroundColor: stage.color }]}>
              <Text style={styles.bannerEmoji}>{stage.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerKicker}>STAGE {si + 1}</Text>
                <Text style={styles.bannerTitle}>{stage.title}</Text>
              </View>
              <Text style={styles.bannerLevel}>{'★'.repeat(pieces[0]?.p.level ?? 1)}</Text>
            </View>

            <View style={styles.path}>
              {pieces.map(({ p, i }, k) => {
                const open = unlocked(p, i);
                const medal = medalOf(p);
                const isNext = p === next;
                return (
                  <View key={p.id} style={[styles.slot, { transform: [{ translateX: WIND[k % WIND.length] }] }]}>
                    {isNext && (
                      <View style={styles.bubble}>
                        <Text style={styles.bubbleText}>NEXT</Text>
                        <View style={styles.bubbleTail} />
                      </View>
                    )}
                    <Pressable
                      onPress={() => {
                        if (open) {
                          setHint(null);
                          onOpen(p);
                        } else {
                          setHint(`Perform ${PIECES[i - 1].title} first! 🔒`);
                        }
                      }}
                    >
                      {({ pressed }) => (
                        <View
                          style={[
                            styles.disc,
                            {
                              borderColor: medal ? MEDAL_RING[medal] : isNext ? colors.accent : colors.cardTop,
                              transform: [{ translateY: pressed ? 3 : 0 }],
                            },
                          ]}
                        >
                          <View style={[styles.discInner, !open && styles.locked]}>
                            <SongCover seed={p.id} title={p.title} by={p.composer} size={78} radius={39} />
                          </View>
                          {!open && (
                            <View style={styles.lock}>
                              <Icon name="lock" size={16} color={colors.textHi} weight={2.2} />
                            </View>
                          )}
                          {medal && <Text style={styles.medal}>{MEDAL_EMOJI[medal]}</Text>}
                        </View>
                      )}
                    </Pressable>
                    <Text style={[styles.pieceTitle, !open && { color: colors.textLow }]} numberOfLines={1}>
                      {p.title}
                    </Text>
                    <Text style={styles.pieceComposer} numberOfLines={1}>
                      {p.composer}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space(6) },

  tally: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(4),
    padding: space(3),
    paddingHorizontal: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.cardHi,
  },
  tallyItem: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  tallyEmoji: { fontSize: 22 },
  tallyNum: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.textHi },
  tallyOf: { marginLeft: 'auto', fontSize: 13, fontWeight: '800', color: colors.textLow },

  stage: { gap: space(6) },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(4),
    paddingHorizontal: space(5),
    borderRadius: radius.xl,
    borderBottomWidth: 5,
    borderBottomColor: 'rgba(0,0,0,0.25)',
  },
  bannerEmoji: { fontSize: 32 },
  bannerKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: 'rgba(17,17,17,0.6)' },
  bannerTitle: { fontFamily: DISPLAY, fontSize: 21, fontWeight: '800', color: colors.onAccent },
  bannerLevel: { fontSize: 14, fontWeight: '800', color: 'rgba(17,17,17,0.7)' },

  path: { alignItems: 'center', gap: space(5) },
  slot: { alignItems: 'center', width: 140 },
  disc: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 4,
    borderBottomWidth: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  discInner: { width: 78, height: 78, borderRadius: 39, overflow: 'hidden' },
  locked: { opacity: 0.3 },
  lock: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medal: { position: 'absolute', right: -8, top: -8, fontSize: 28 },
  pieceTitle: { fontSize: 13, fontWeight: '800', color: colors.textHi, marginTop: space(2), textAlign: 'center' },
  pieceComposer: { fontSize: 11, fontWeight: '600', color: colors.textLow, textAlign: 'center' },

  bubble: {
    marginBottom: space(3),
    paddingHorizontal: space(3),
    height: 28,
    borderRadius: radius.lg,
    backgroundColor: colors.textHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleText: { fontFamily: DISPLAY, fontSize: 13, fontWeight: '800', letterSpacing: 0.6, color: colors.onAccent },
  bubbleTail: { position: 'absolute', bottom: -5, width: 10, height: 10, backgroundColor: colors.textHi, transform: [{ rotate: '45deg' }] },
});
