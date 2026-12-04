import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './ui/Text';
import { Icon } from './ui/Icon';
import { Mascot } from './Mascot';
import { upcomingBookings, useBilling } from '../billing/billing';
import { currentLanguage, useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

/**
 * The door to 1:1 lessons, on the Plan tab.
 *
 * Before a lesson is booked it makes the offer (prices are on the booking page).
 * Once one is, it shows when the next lesson is and whether the teacher has
 * confirmed it, which is what the learner comes back to check.
 */
export function TutoringCard({ onPress }: { onPress: () => void }) {
  const t = useT();
  const billing = useBilling();
  const next = upcomingBookings(billing)[0];

  if (next) {
    const when = new Date(next.startsAt).toLocaleString(currentLanguage(), { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const confirmed = next.status === 'confirmed';
    return (
      <Pressable onPress={onPress} accessibilityRole="button">
        {({ pressed }) => (
          <View style={[styles.booked, pressed && styles.pressed]}>
            <View style={[styles.badge, confirmed && { backgroundColor: colors.success }]}>
              <Icon name={confirmed ? 'check' : 'clock'} size={18} color={colors.onAccent} weight={2.4} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.bookedWhen}>{when}</Text>
              <Text style={styles.bookedMeta}>
                {t('1:1 lesson')} · {confirmed ? t('Confirmed') : t('Waiting for your teacher')}
              </Text>
            </View>
            <Icon name="chevron" size={18} color={colors.textMid} weight={2} />
          </View>
        )}
      </Pressable>
    );
  }

  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      {({ pressed }) => (
        <View style={[styles.card, pressed && styles.pressed]}>
          <View style={{ flex: 1, gap: space(3) }}>
            <Text style={styles.title}>{t('Book your 1:1 lesson with a clarinet professional')}</Text>
            <View style={styles.cta}>
              <Text style={styles.ctaText}>{t('Pick a time')}</Text>
            </View>
          </View>
          <Mascot size={104} mood="play" />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space(5),
    paddingRight: space(2),
    paddingVertical: space(4),
    borderRadius: radius.xl,
    backgroundColor: '#7CC4FF',
    borderBottomWidth: 6,
    borderBottomColor: '#3F86C4',
  },
  pressed: { borderBottomWidth: 2, marginTop: 4 },
  title: { fontFamily: DISPLAY, fontSize: 21, lineHeight: 25, fontWeight: '800', letterSpacing: -0.3, color: colors.onAccent },
  cta: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space(2), height: 40, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: colors.onAccent },
  ctaText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  ctaPrice: { fontSize: 13, fontWeight: '700', color: '#B8DCFF' },

  booked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: '#3F86C4',
    backgroundColor: '#12283B',
  },
  badge: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  bookedWhen: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', color: colors.textHi },
  bookedMeta: { fontSize: 13, fontWeight: '600', color: '#B8DCFF' },
});
