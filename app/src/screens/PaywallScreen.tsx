import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from '../components/ui/Text';
import { Icon } from '../components/ui/Icon';
import { PayLogo } from '../components/ui/PayLogo';
import { SongCover } from '../components/ui/SongCover';
import { Mascot } from '../components/Mascot';
import { SchoolVerify } from '../components/SchoolVerify';
import { ClaimCelebration, type ClaimCelebrationHandle } from '../components/ClaimCelebration';
import { PREMIUM_TUNES, TIERS, TIER_LABEL, TOTAL_TUNES, TUNES, TUNE_BY_ID } from '../data/catalog';
import {
  BILLING_MODE,
  cancelPlus,
  claimPlus,
  hasPlus,
  methodLabel,
  PLANS,
  PLUS_FREE,
  resumePlus,
  subscribePlus,
  useBilling,
  YEARLY_SAVING,
  type PlanId,
} from '../billing/billing';
import { money, useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Paywall'>;

/** Names people know, taken from the Plus scores themselves. */
function headliners(): string[] {
  const wanted = ['Schubert', 'Brahms', 'Schumann', 'Debussy', 'Fauré', 'Mendelssohn', 'Mozart', 'Wolf'];
  const have = new Set<string>();
  for (const tune of TUNES) {
    if (!tune.premium) continue;
    const hit = wanted.find((w) => tune.by.includes(w));
    if (hit) have.add(hit);
  }
  return wanted.filter((w) => have.has(w)).slice(0, 5);
}

/**
 * ClariBuddy Plus.
 *
 * The offer is one thing, said plainly: the rest of the library. The numbers
 * on this screen are counted from the catalog, so they stay true as it
 * changes. Opened from a locked score, it names that score first.
 */
export function PaywallScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const billing = useBilling();
  const [plan, setPlan] = useState<PlanId>('yearly');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [viaSchool, setViaSchool] = useState(false);
  const celebration = useRef<ClaimCelebrationHandle>(null);
  /** Plus is free, but each learner claims it once, with a little ceremony. */
  const claimed = !!billing.plusClaimedAt;
  const claim = () => {
    celebration.current?.play();
    void claimPlus();
  };
  const browse = () => (tune ? navigation.replace('SongDetail', { songId: tune.id }) : navigation.goBack());

  const tune = route.params?.tuneId ? TUNE_BY_ID[route.params.tuneId] : undefined;
  const active = hasPlus(billing);
  const method = billing.methods.find((m) => m.id === billing.defaultMethodId) ?? null;
  const composers = useMemo(headliners, []);
  const perTier = useMemo(() => TIERS.map((tier) => ({ tier, n: TUNES.filter((x) => x.premium && x.tier === tier).length })), []);
  const covers = useMemo(() => TUNES.filter((x) => x.premium).slice(0, 5), []);

  const buy = async () => {
    setNote(null);
    if (!method) return navigation.navigate('PaymentMethods', { pick: true });
    setBusy(true);
    const result = await subscribePlus(plan, method.id);
    setBusy(false);
    if (result.ok) return setDone(true);
    setNote(
      result.reason === 'expired'
        ? t('That card has expired. Choose another way to pay.')
        : result.reason === 'no-method'
          ? t('Add a way to pay first.')
          : t('Purchases are not open yet in this version. Nothing was charged.')
    );
  };

  if (!PLUS_FREE && (done || active)) {
    const sub = billing.plus;
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom + space(6) }]}>
        <Mascot size={170} mood="cheer" />
        <Text style={styles.doneTitle}>{done ? t('Welcome to Plus') : t('You have Plus')}</Text>
        <Text style={styles.doneBody}>{t('All {n} scores are open, in every level.', { n: TOTAL_TUNES })}</Text>
        {billing.school && (
          <Text style={styles.doneMeta}>
            {viaSchool || !sub ? t('Free through {school}.', { school: billing.school.school }) : t('School verified: {school}', { school: billing.school.school })}
          </Text>
        )}
        {sub && !billing.school && (
          <Text style={styles.doneMeta}>
            {sub.cancelled
              ? t('Ends {date}', { date: new Date(sub.renewsAt).toLocaleDateString() })
              : t('Renews {date}', { date: new Date(sub.renewsAt).toLocaleDateString() })}
          </Text>
        )}
        <Pressable
          onPress={() => (tune ? navigation.replace('SongDetail', { songId: tune.id }) : navigation.goBack())}
          style={styles.doneCta}
          accessibilityRole="button"
        >
          {({ pressed }) => (
            <View style={[styles.cta, pressed && styles.ctaPressed]}>
              <Text style={styles.ctaText}>{tune ? t('PLAY IT NOW') : t('BROWSE SONGS')}</Text>
            </View>
          )}
        </Pressable>
        {sub && !done && !billing.school && (
          <Pressable onPress={() => void (sub.cancelled ? resumePlus() : cancelPlus())} hitSlop={10} style={styles.linkBtn} accessibilityRole="button">
            <Text style={styles.link}>{sub.cancelled ? t('Keep Plus') : t('Cancel renewal')}</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2) }]} showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10} style={styles.close} accessibilityRole="button" accessibilityLabel={t('Close')}>
          <Icon name="close" size={18} color={colors.textHi} weight={2.3} />
        </Pressable>

        {/* The pile of music you would get. */}
        <View style={styles.fan}>
          {covers.map((c, i) => {
            const mid = (covers.length - 1) / 2;
            return (
              <View key={c.id} style={[styles.fanCard, { transform: [{ translateX: (i - mid) * 44 }, { translateY: Math.abs(i - mid) * 9 }, { rotate: `${(i - mid) * 7}deg` }], zIndex: 10 - Math.abs(i - mid) }]}>
                <SongCover seed={c.id} title={c.title} by={c.by} size={92} radius={radius.lg} />
              </View>
            );
          })}
          <View style={styles.fanHazel}>
            <Mascot size={96} mood="play" />
          </View>
        </View>

        <View style={{ gap: space(2) }}>
          {tune && (
            <View style={styles.lockedRow}>
              <Icon name="lock" size={14} color={colors.accent} weight={2.3} />
              <Text style={styles.lockedText} numberOfLines={1}>
                {t('“{title}” is a Plus score', { title: tune.title })}
              </Text>
            </View>
          )}
          <Text style={styles.title}>{t('{n} more scores to play', { n: PREMIUM_TUNES })}</Text>
          <Text style={styles.sub}>{composers.join(' · ')}</Text>
        </View>

        <View style={styles.tiers}>
          {perTier.map(({ tier, n }) => (
            <View key={tier} style={styles.tier}>
              <Text style={styles.tierN}>+{n}</Text>
              <Text style={styles.tierName}>{t(TIER_LABEL[tier])}</Text>
            </View>
          ))}
        </View>

        <View style={styles.perks}>
          <Perk icon="note" text={t('Every score has its staff, fingerings and a listen button')} />
          <Perk icon="trophy" text={t('Stars and streaks count on Plus scores too')} />
          <Perk icon="check" text={PLUS_FREE ? t('No payment and no sign-up') : t('Cancel whenever you like')} />
        </View>

        <View style={styles.plans}>
          {(['yearly', 'monthly'] as PlanId[]).map((id) => {
            const p = PLANS[id];
            const on = plan === id;
            return (
              <Pressable key={id} onPress={() => setPlan(id)} disabled={PLUS_FREE} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                {({ pressed }) => (
                  <View style={[styles.plan, on && styles.planOn, pressed && styles.planPressed]}>
                    <View style={[styles.radio, on && styles.radioOn]}>{on && <Icon name="check" size={13} color={colors.onAccent} weight={3.2} />}</View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.planNameRow}>
                        <Text style={styles.planName}>{id === 'yearly' ? t('Yearly') : t('Monthly')}</Text>
                        {id === 'yearly' && (
                          <View style={styles.save}>
                            <Text style={styles.saveText}>{t('Save {n}%', { n: YEARLY_SAVING })}</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.planMeta}>
                        {id === 'yearly' ? t('{price} a year', { price: money(p.price) }) : t('Billed every month')}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.planPrice, PLUS_FREE && styles.struck]}>{money(p.perMonth)}</Text>
                      {PLUS_FREE ? <Text style={styles.free}>{t('Free')}</Text> : <Text style={styles.planPer}>{t('per month')}</Text>}
                    </View>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {!PLUS_FREE && <Pressable onPress={() => navigation.navigate('PaymentMethods', { pick: true })} accessibilityRole="button">
          {({ pressed }) => (
            <View style={[styles.payRow, pressed && { opacity: 0.8 }]}>
              {method ? <PayLogo brand={method.brand} width={40} /> : <Icon name="card" size={22} color={colors.textMid} weight={1.9} />}
              <Text style={styles.payText} numberOfLines={1}>
                {method ? methodLabel(method) : t('Add a way to pay')}
              </Text>
              <Text style={styles.payChange}>{method ? t('Change') : ''}</Text>
              <Icon name="chevron" size={16} color={colors.textMid} weight={2} />
            </View>
          )}
        </Pressable>}

        {note && (
          <Text style={styles.note} accessibilityLiveRegion="polite">
            {note}
          </Text>
        )}

        {!PLUS_FREE && (
          <SchoolVerify
            collapsed
            onVerified={() => {
              setViaSchool(true);
              setDone(true);
            }}
          />
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(3) }]}>
        <Pressable
          onPress={() => (PLUS_FREE ? (claimed ? browse() : claim()) : void buy())}
          disabled={busy}
          accessibilityRole="button"
        >
          {({ pressed }) => (
            <View style={[styles.cta, (pressed || busy) && styles.ctaPressed]}>
              {busy ? (
                <ActivityIndicator color={colors.onAccent} />
              ) : (
                <Text style={styles.ctaText}>
                  {PLUS_FREE ? (!claimed ? t('CLAIM PLUS') : tune ? t('PLAY IT NOW') : t('BROWSE SONGS')) : method ? t('UNLOCK {n} SCORES', { n: PREMIUM_TUNES }) : t('ADD A WAY TO PAY')}
                </Text>
              )}
            </View>
          )}
        </Pressable>
        <Text style={styles.fine}>
          {PLUS_FREE
            ? claimed
              ? t('Plus is yours. It is free for now, and nothing is charged.')
              : t('Plus is free for everyone for now. Nothing is charged.')
            : BILLING_MODE === 'test'
            ? t('Test mode: nothing is charged.')
            : t('{price} today, then the same each {period} until you cancel.', {
                price: money(PLANS[plan].price),
                period: plan === 'yearly' ? t('year') : t('month'),
              })}
        </Text>
      </View>
      {PLUS_FREE && <ClaimCelebration ref={celebration} title={t('Plus is yours')} />}
    </View>
  );
}

function Perk({ icon, text }: { icon: 'note' | 'trophy' | 'check'; text: string }) {
  return (
    <View style={styles.perk}>
      <View style={styles.perkIcon}>
        <Icon name={icon} size={16} color={colors.onAccent} weight={2.4} />
      </View>
      <Text style={styles.perkText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(6), gap: space(3) },
  content: { paddingHorizontal: space(5), paddingBottom: space(6), gap: space(5) },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },

  fan: { height: 150, alignItems: 'center', justifyContent: 'center' },
  fanCard: {
    position: 'absolute',
    top: 14,
    borderRadius: radius.lg,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  fanHazel: { position: 'absolute', bottom: -8, right: 4, zIndex: 20 },

  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  lockedText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.accent },
  title: { fontFamily: DISPLAY, fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -0.9, color: colors.textHi },
  sub: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.textMid },

  tiers: { flexDirection: 'row', gap: space(2) },
  tier: { flex: 1, paddingVertical: space(3), borderRadius: radius.lg, backgroundColor: colors.card, alignItems: 'center', gap: 2 },
  tierN: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.accent },
  tierName: { fontSize: 12, fontWeight: '700', color: colors.textMid },

  perks: { gap: space(3) },
  perk: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  perkIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' },
  perkText: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.textHi },

  plans: { gap: space(3) },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.cardTop,
  },
  planOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  planPressed: { borderBottomWidth: 2, marginTop: 3 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.textLow, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  planNameRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  planName: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.textHi },
  save: { paddingHorizontal: space(2), height: 22, borderRadius: radius.pill, backgroundColor: colors.success, justifyContent: 'center' },
  saveText: { fontSize: 11, fontWeight: '800', color: colors.onAccent },
  planMeta: { fontSize: 13, fontWeight: '600', color: colors.textMid },
  planPrice: { fontFamily: DISPLAY, fontSize: 20, fontWeight: '800', color: colors.textHi },
  struck: { fontSize: 16, color: colors.textLow, textDecorationLine: 'line-through' },
  free: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.success },
  planPer: { fontSize: 11, fontWeight: '700', color: colors.textMid },

  payRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 56, paddingHorizontal: space(4), borderRadius: radius.lg, backgroundColor: colors.card },
  payText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.textHi },
  payChange: { fontSize: 13, fontWeight: '700', color: colors.textMid },
  note: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.danger },

  footer: { paddingHorizontal: space(5), paddingTop: space(3), gap: space(2), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineHi, backgroundColor: colors.bg },
  cta: { height: 56, borderRadius: radius.xl, backgroundColor: colors.accent, borderBottomWidth: 5, borderBottomColor: colors.accentEdge, alignItems: 'center', justifyContent: 'center' },
  ctaPressed: { borderBottomWidth: 0, marginTop: 5 },
  ctaText: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', letterSpacing: 0.6, color: colors.onAccent },
  fine: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.textMid, textAlign: 'center' },

  doneTitle: { fontFamily: DISPLAY, fontSize: 32, fontWeight: '800', letterSpacing: -0.7, color: colors.textHi, textAlign: 'center', marginTop: space(2) },
  doneBody: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: colors.textMid, textAlign: 'center' },
  doneMeta: { fontSize: 13, fontWeight: '700', color: colors.textLow },
  doneCta: { alignSelf: 'stretch', marginTop: space(5) },
  linkBtn: { minHeight: 44, justifyContent: 'center' },
  link: { fontSize: 14, fontWeight: '700', color: colors.textMid },
});
