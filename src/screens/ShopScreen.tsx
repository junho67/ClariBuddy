import React, { useCallback, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Mascot } from '../components/Mascot';
import { hazelSvg, type HazelFur } from '../components/hazel/hazelSvg';
import { SKINS, SKIN_BY_FUR, RARITY_COLOR } from '../data/skins';
import { useLocalState } from '../storage/useLocalState';
import { spendableXp } from '../storage/localStore';
import { purchaseFur, wearFur } from '../storage/closet';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Shop'>;

/** Hazel's closet: tap a fur to try it on, then buy it with XP or wear it. */
export function ShopScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { state, reload } = useLocalState();
  const [preview, setPreview] = useState<HazelFur | null>(null);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  const balance = spendableXp(state);
  const fur = preview ?? state.fur;
  const skin = SKIN_BY_FUR[fur];
  const owned = state.ownedFurs.includes(fur);
  const wearing = state.fur === fur;

  const act = async () => {
    if (owned) await wearFur(fur);
    else await purchaseFur(fur, skin.price);
    setPreview(null);
    void reload();
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: space(30) }]}>
        <ScreenHeader title="Hazel's closet" onBack={() => navigation.goBack()} />
        <View style={styles.balance}>
          <Text style={styles.balanceText}>⚡ {balance} XP to spend</Text>
        </View>

        <View style={styles.stage}>
          <Mascot size={190} fur={fur} mood={wearing ? 'cheer' : 'wave'} />
          <Text style={styles.name}>{skin.name}</Text>
          <Text style={[styles.rarity, { color: RARITY_COLOR[skin.rarity] }]}>{skin.rarity.toUpperCase()}</Text>
        </View>

        <View style={styles.grid}>
          {SKINS.map((s) => {
            const have = state.ownedFurs.includes(s.fur);
            const on = s.fur === fur;
            return (
              <Pressable
                key={s.fur}
                onPress={() => setPreview(s.fur)}
                style={[styles.card, { borderColor: on ? colors.accent : RARITY_COLOR[s.rarity] + '55' }]}
              >
                <SvgXml xml={hazelSvg({ fur: s.fur, face: 'happy' })} width={58} height={64} />
                <Text style={styles.cardName} numberOfLines={1}>
                  {s.name}
                </Text>
                <Text style={[styles.cardPrice, have && { color: colors.success }]}>
                  {state.fur === s.fur ? 'Wearing' : have ? 'Owned' : `⚡ ${s.price}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <PrimaryButton
          label={wearing ? 'Wearing it ✓' : owned ? 'Wear it' : balance >= skin.price ? `Buy for ⚡ ${skin.price}` : `Need ⚡ ${skin.price - balance} more`}
          disabled={wearing || (!owned && balance < skin.price)}
          onPress={() => void act()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(5) },
  balance: { alignSelf: 'center', paddingHorizontal: space(4), paddingVertical: space(2), borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  balanceText: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', color: colors.accent },
  stage: { alignItems: 'center', gap: space(1) },
  name: { fontFamily: DISPLAY, fontSize: 26, fontWeight: '800', color: colors.textHi },
  rarity: { fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3), justifyContent: 'center' },
  card: { width: 104, alignItems: 'center', gap: 4, padding: space(3), borderRadius: radius.xl, borderWidth: 2, backgroundColor: colors.card },
  cardName: { fontSize: 13, fontWeight: '800', color: colors.textHi },
  cardPrice: { fontSize: 12, fontWeight: '800', color: colors.accent },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space(4), paddingTop: space(3), backgroundColor: colors.bg },
});
