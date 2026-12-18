import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text, TextInput } from '../components/ui/Text';
import { Icon, type IconName } from '../components/ui/Icon';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Mascot } from '../components/Mascot';
import { TeacherBio } from '../components/TeacherBio';
import { SchoolVerify } from '../components/SchoolVerify';
import {
  bookLesson,
  cancelBooking,
  LESSON_LENGTHS,
  upcomingBookings,
  useBilling,
  type Booking,
  type LessonFocus,
  type LessonFormat,
  type LessonPrices,
} from '../billing/billing';
import { lessonInfo, refreshBookings, startTutoringSync, type TakenSlot } from '../online/tutoring';
import { currentLanguage, money, useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Tutoring'>;

const FORMATS: { id: LessonFormat; label: string; detail: string; icon: IconName }[] = [
  { id: 'video', label: 'Video call', detail: 'From anywhere', icon: 'video' },
  { id: 'in-person', label: 'In person', detail: 'Face to face', icon: 'people' },
];

const FOCUS: { id: LessonFocus; label: string; icon: IconName }[] = [
  { id: 'start', label: 'Getting started', icon: 'clarinet' },
  { id: 'tone', label: 'My sound', icon: 'breath' },
  { id: 'fingers', label: 'Fingerings', icon: 'hand' },
  { id: 'piece', label: 'A piece', icon: 'note' },
  { id: 'other', label: 'Something else', icon: 'spark' },
];

/** Start times offered each day, as local hours. */
const HOURS = [9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20];
const DAYS_AHEAD = 14;

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * Book a 1:1 lesson.
 *
 * Four choices on one page, top to bottom: how long, which day, what time,
 * what about. A booking is a request until the teacher confirms it; both
 * states show at the top of this screen and on the Plan tab. Nothing is
 * charged in the app: once the teacher confirms, the lesson shows the
 * teacher's bank account and the fee to send by bank transfer.
 */
export function TutoringScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const billing = useBilling();
  const lang = currentLanguage();
  const [minutes, setMinutes] = useState<30 | 60>(30);
  const [dayIndex, setDayIndex] = useState(1);
  const [hour, setHour] = useState<number | null>(null);
  const [focus, setFocus] = useState<LessonFocus | null>(null);
  const [format, setFormat] = useState<LessonFormat>('video');
  const [note, setNote] = useState('');
  const [contact, setContact] = useState('');
  const [taken, setTaken] = useState<TakenSlot[]>([]);
  const [prices, setPrices] = useState<LessonPrices>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [booked, setBooked] = useState<Booking | null>(null);

  useFocusEffect(
    useCallback(() => {
      startTutoringSync();
      void lessonInfo().then((info) => {
        setTaken(info.taken);
        setPrices(info.prices);
      });
      void refreshBookings();
    }, [])
  );

  const days = useMemo(() => {
    const now = new Date();
    return Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
  }, []);
  const day = days[dayIndex];
  const price = prices?.[minutes] ?? 0;
  const upcoming = upcomingBookings(billing);
  /** A verified school covers lessons: free, and no way to pay is needed. */
  const school = billing.school?.school ?? null;

  /** A slot is free when it is over an hour away and no live booking overlaps it. */
  const free = useCallback(
    (h: number) => {
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).getTime();
      const end = start + minutes * 60000;
      if (start < Date.now() + 3600000) return false;
      const clash = (s: number, len: number) => s < end && s + len * 60000 > start;
      if (taken.some((x) => clash(x.startsAt, x.minutes))) return false;
      return !upcoming.some((b) => clash(new Date(b.startsAt).getTime(), b.minutes));
    },
    [day, minutes, taken, upcoming]
  );

  const timeLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  const whenLabel = (iso: string) =>
    new Date(iso).toLocaleString(lang, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  const missing = hour === null || !free(hour) ? t('Pick a time') : !focus ? t('Pick what to work on') : contact.trim().length < 3 ? (format === 'video' ? t('Add where to send the video link') : t('Add how your teacher can reach you')) : null;

  const book = async () => {
    setMessage(null);
    if (missing) return setMessage(missing);
    setBusy(true);
    const result = await bookLesson({
      startsAt: new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour!),
      minutes,
      focus: focus!,
      format,
      note,
      contact,
      price,
    });
    setBusy(false);
    setBooked(result.booking);
  };

  if (booked) {
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom + space(6) }]}>
        <Mascot size={170} mood="cheer" />
        <Text style={styles.doneTitle}>{t('Lesson requested')}</Text>
        <Text style={styles.doneWhen}>{whenLabel(booked.startsAt)}</Text>
        <Text style={styles.doneBody}>
          {booked.format === 'in-person'
            ? t('Your teacher confirms the time and place and contacts you at {contact}.', { contact: booked.contact })
            : t('Your teacher confirms the time and sends the video link to {contact}.', { contact: booked.contact })}
        </Text>
        {!booked.school && <Text style={styles.doneBody}>{t('Once it is confirmed, you will see where to send the lesson fee by bank transfer.')}</Text>}
        <Pressable onPress={() => navigation.goBack()} style={{ alignSelf: 'stretch', marginTop: space(5) }} accessibilityRole="button">
          {({ pressed }) => (
            <View style={[styles.cta, pressed && styles.ctaPressed]}>
              <Text style={styles.ctaText}>{t('DONE')}</Text>
            </View>
          )}
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2) }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader title={t('1:1 lesson')} onBack={() => navigation.goBack()} />

        <TeacherBio />

        {upcoming.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.h2}>{t('Your lessons')}</Text>
            {upcoming.map((b) => (
              <View key={b.id} style={styles.booking}>
                <View style={[styles.status, b.status === 'confirmed' && { backgroundColor: colors.success }]}>
                  <Icon name={b.status === 'confirmed' ? 'check' : 'clock'} size={16} color={colors.onAccent} weight={2.4} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.bookingWhen}>{whenLabel(b.startsAt)}</Text>
                  <Text style={styles.bookingMeta}>
                    {t('{n} min', { n: b.minutes })} · {b.status === 'confirmed' ? t('Confirmed') : t('Waiting for your teacher')}
                  </Text>
                </View>
                <Pressable onPress={() => void cancelBooking(b.id)} hitSlop={10} style={styles.cancel} accessibilityRole="button">
                  <Text style={styles.cancelText}>{t('Cancel')}</Text>
                </Pressable>
                {b.status === 'confirmed' && b.pay && (
                  <View style={styles.pay}>
                    <Text style={styles.payTitle}>{t('Pay {price} by bank transfer', { price: money(b.pay.amount, 'KRW') })}</Text>
                    <Text style={styles.payAccount} selectable>
                      {b.pay.bank} {b.pay.account}
                    </Text>
                    <Text style={styles.payHolder}>{t('Account holder: {name}', { name: b.pay.holder })}</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}

        <View style={styles.block}>
          <Text style={styles.h2}>{t('How would you like to meet?')}</Text>
          <View style={styles.lengths}>
            {FORMATS.map((f) => {
              const on = format === f.id;
              return (
                <Pressable key={f.id} style={{ flex: 1 }} onPress={() => setFormat(f.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                  {({ pressed }) => (
                    <View style={[styles.length, styles.format, on && styles.lengthOn, pressed && styles.lengthPressed]}>
                      <Icon name={f.icon} size={26} color={on ? colors.accent : colors.textHi} weight={2} />
                      <Text style={[styles.formatName, on && { color: colors.accent }]}>{t(f.label)}</Text>
                      <Text style={styles.lengthUnit}>{t(f.detail)}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.block}>
          <Text style={styles.h2}>{t('How long?')}</Text>
          <View style={styles.lengths}>
            {LESSON_LENGTHS.map((len) => {
              const on = minutes === len;
              const p = prices?.[len];
              return (
                <Pressable key={len} style={{ flex: 1 }} onPress={() => setMinutes(len)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                  {({ pressed }) => (
                    <View style={[styles.length, on && styles.lengthOn, pressed && styles.lengthPressed]}>
                      <Text style={[styles.lengthN, on && { color: colors.accent }]}>{len}</Text>
                      <Text style={styles.lengthUnit}>{t('minutes')}</Text>
                      {!!p && <Text style={[styles.lengthPrice, school && styles.struck]}>{money(p, 'KRW')}</Text>}
                      {school && <Text style={styles.free}>{t('Free')}</Text>}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.block}>
          <Text style={styles.h2}>{t('Which day?')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} style={styles.bleed}>
            {days.map((d, i) => {
              const on = i === dayIndex;
              return (
                <Pressable
                  key={i}
                  onPress={() => {
                    setDayIndex(i);
                    setHour(null);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  <View style={[styles.day, on && styles.dayOn]}>
                    <Text style={[styles.dayName, on && styles.dayTextOn]}>
                      {sameDay(d, new Date()) ? t('Today') : d.toLocaleDateString(lang, { weekday: 'short' })}
                    </Text>
                    <Text style={[styles.dayNum, on && styles.dayTextOn]}>{d.getDate()}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.block}>
          <Text style={styles.h2}>{t('What time?')}</Text>
          <View style={styles.times}>
            {HOURS.map((h) => {
              const ok = free(h);
              const on = hour === h && ok;
              return (
                <Pressable key={h} disabled={!ok} onPress={() => setHour(h)} style={styles.timeSlot} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !ok }}>
                  <View style={[styles.time, on && styles.timeOn, !ok && styles.timeOff]}>
                    <Text style={[styles.timeText, on && { color: colors.onAccent }, !ok && styles.timeTextOff]}>{timeLabel(h)}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.block}>
          <Text style={styles.h2}>{t('What should we work on?')}</Text>
          <View style={styles.focuses}>
            {FOCUS.map((f) => {
              const on = focus === f.id;
              return (
                <Pressable key={f.id} onPress={() => setFocus(f.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                  <View style={[styles.focus, on && styles.focusOn]}>
                    <Icon name={f.icon} size={17} color={on ? colors.onAccent : colors.textHi} weight={2} />
                    <Text style={[styles.focusText, on && { color: colors.onAccent }]}>{t(f.label)}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={t('Anything your teacher should know? (optional)')}
            placeholderTextColor={colors.textLow}
            multiline
            maxLength={400}
            style={styles.note}
            accessibilityLabel={t('Note for your teacher')}
          />
        </View>

        <View style={styles.block}>
          <Text style={styles.h2}>{format === 'video' ? t('Where should the video link go?') : t('How can your teacher reach you?')}</Text>
          <TextInput
            value={contact}
            onChangeText={setContact}
            placeholder={t('Email or messenger name')}
            placeholderTextColor={colors.textLow}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={120}
            style={styles.input}
            accessibilityLabel={format === 'video' ? t('Where should the video link go?') : t('How can your teacher reach you?')}
          />
        </View>

        <SchoolVerify collapsed />

      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(3) }]}>
        {/* Beside the button, so it is seen wherever the page is scrolled. */}
        {message && (
          <Text style={[styles.message, { textAlign: 'center' }]} accessibilityLiveRegion="polite">
            {message}
          </Text>
        )}
        <Pressable onPress={() => void book()} disabled={busy} accessibilityRole="button">
          {({ pressed }) => (
            <View style={[styles.cta, (pressed || busy) && styles.ctaPressed]}>
              {busy ? (
                <ActivityIndicator color={colors.onAccent} />
              ) : (
                <Text style={styles.ctaText}>
                  {school ? t('BOOK FOR FREE') : t('REQUEST LESSON')}
                </Text>
              )}
            </View>
          )}
        </Pressable>
        <Text style={styles.fine}>
          {school
            ? t('Free with your {school} school code.', { school })
            : t('Nothing is charged in the app. After your teacher confirms, you pay {price} by bank transfer.', { price: price ? money(price, 'KRW') : t('the lesson fee') })}
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(6), gap: space(3) },
  content: { paddingHorizontal: space(4), paddingBottom: space(6), gap: space(6) },
  bleed: { marginHorizontal: -space(4) },

  block: { gap: space(3) },
  h2: { fontFamily: DISPLAY, fontSize: 19, fontWeight: '800', color: colors.textHi },

  booking: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.xl, backgroundColor: colors.card },
  status: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  bookingWhen: { fontSize: 15, fontWeight: '800', color: colors.textHi },
  bookingMeta: { fontSize: 13, fontWeight: '600', color: colors.textMid },
  cancel: { minHeight: 44, paddingHorizontal: space(2), justifyContent: 'center' },
  cancelText: { fontSize: 13, fontWeight: '700', color: colors.textMid },

  lengths: { flexDirection: 'row', gap: space(3) },
  length: { alignItems: 'center', paddingVertical: space(4), borderRadius: radius.xl, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.cardTop, gap: 2 },
  lengthOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  lengthPressed: { borderBottomWidth: 2, marginTop: 3 },
  lengthN: { fontFamily: DISPLAY, fontSize: 34, lineHeight: 38, fontWeight: '800', color: colors.textHi },
  lengthUnit: { fontSize: 13, fontWeight: '700', color: colors.textMid },
  format: { gap: space(1.5) },
  formatName: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.textHi },
  struck: { textDecorationLine: 'line-through', color: colors.textLow },
  free: { fontFamily: DISPLAY, fontSize: 15, fontWeight: '800', color: colors.success },
  lengthPrice: { fontSize: 15, fontWeight: '800', color: colors.textHi, marginTop: space(1) },

  days: { gap: space(2), paddingHorizontal: space(4) },
  day: { width: 58, height: 70, borderRadius: radius.lg, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: 4 },
  dayOn: { backgroundColor: colors.accent },
  dayName: { fontSize: 12, fontWeight: '700', color: colors.textMid },
  dayNum: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.textHi },
  dayTextOn: { color: colors.onAccent },

  times: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space(1), rowGap: space(2) },
  timeSlot: { width: '25%', paddingHorizontal: space(1) },
  time: { height: 46, borderRadius: radius.lg, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  timeOn: { backgroundColor: colors.accent },
  timeOff: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.line },
  timeText: { fontSize: 14, fontWeight: '800', color: colors.textHi },
  timeTextOff: { color: colors.textLow, textDecorationLine: 'line-through' },

  focuses: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  focus: { flexDirection: 'row', alignItems: 'center', gap: space(2), height: 44, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: colors.card },
  focusOn: { backgroundColor: colors.accent },
  focusText: { fontSize: 14, fontWeight: '700', color: colors.textHi },
  note: { minHeight: 76, padding: space(3.5), borderRadius: radius.lg, backgroundColor: colors.card, color: colors.textHi, fontSize: 15, lineHeight: 21, textAlignVertical: 'top' },
  input: { height: 52, paddingHorizontal: space(3.5), borderRadius: radius.lg, backgroundColor: colors.card, color: colors.textHi, fontSize: 16 },

  pay: { width: '100%', gap: 2, paddingTop: space(2), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineHi },
  payTitle: { fontSize: 13, fontWeight: '700', color: colors.textMid },
  payAccount: { fontSize: 16, fontWeight: '800', color: colors.textHi },
  payHolder: { fontSize: 13, fontWeight: '600', color: colors.textMid },
  message: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.danger },

  footer: { paddingHorizontal: space(4), paddingTop: space(3), gap: space(2), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineHi, backgroundColor: colors.bg },
  cta: { height: 56, borderRadius: radius.xl, backgroundColor: colors.accent, borderBottomWidth: 5, borderBottomColor: colors.accentEdge, alignItems: 'center', justifyContent: 'center' },
  ctaPressed: { borderBottomWidth: 0, marginTop: 5 },
  ctaText: { fontFamily: DISPLAY, fontSize: 16, fontWeight: '800', letterSpacing: 0.6, color: colors.onAccent },
  fine: { fontSize: 12, fontWeight: '600', color: colors.textMid, textAlign: 'center' },

  doneTitle: { fontFamily: DISPLAY, fontSize: 30, fontWeight: '800', letterSpacing: -0.6, color: colors.textHi, textAlign: 'center', marginTop: space(2) },
  doneWhen: { fontFamily: DISPLAY, fontSize: 19, fontWeight: '700', color: colors.accent, textAlign: 'center' },
  doneBody: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: colors.textMid, textAlign: 'center' },
});
