import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PlainText as Text } from '../../components/ui/Text';
import type { AdminBlock } from '../../online/admin';
import { colors, radius, space, DISPLAY } from '../../theme/theme';

/** Shared pieces of the teacher's admin screens. Korean only. */

/** A button that needs a second tap within 4 seconds, for cancelling and turning down. */
export function ConfirmButton({ label, armedLabel, onConfirm }: { label: string; armedLabel: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        if (armed) {
          setArmed(false);
          return onConfirm();
        }
        setArmed(true);
        timer.current = setTimeout(() => setArmed(false), 4000);
      }}
      style={[styles.action, styles.actionDanger, armed && styles.actionDangerArmed]}
    >
      <Text style={[styles.actionText, { color: colors.danger }]}>{armed ? armedLabel : label}</Text>
    </Pressable>
  );
}

export const Chip = ({ text, tone }: { text: string; tone?: 'accent' | 'danger' }) => (
  <View style={[styles.chip, tone === 'accent' && { backgroundColor: colors.accentSoft }, tone === 'danger' && { backgroundColor: colors.dangerSoft }]}>
    <Text style={[styles.chipText, tone === 'danger' && { color: colors.danger }]}>{text}</Text>
  </View>
);
export const Row = ({ k, v }: { k: string; v: string }) => (
  <View style={styles.row}>
    <Text style={styles.rowKey}>{k}</Text>
    <Text style={styles.rowVal} selectable>
      {v}
    </Text>
  </View>
);

// ---------------------------------------------------------------------------
// Korean time, without relying on Intl time zones (not in every engine).
// ---------------------------------------------------------------------------

export const KST = 9 * 3600000;
export const pad = (n: number) => String(n).padStart(2, '0');
export const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
export function kstParts(ms: number) {
  const d = new Date(ms + KST);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), m: d.getUTCMinutes() };
}
/** Midnight Korean time, `offset` days from today. */
export function dayStartKST(offset: number) {
  return Math.floor((Date.now() + KST) / 86400000) * 86400000 - KST + offset * 86400000;
}
export const weekday = (ms: number) => WEEK[kstParts(ms).wd];
export const shortDate = (ms: number) => {
  const p = kstParts(ms);
  return `${p.month}/${p.day}(${WEEK[p.wd]})`;
};
export const longDate = (ms: number) => {
  const p = kstParts(ms);
  return `${p.month}월 ${p.day}일 (${WEEK[p.wd]})`;
};
export const clock = (ms: number) => {
  const p = kstParts(ms);
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  return `${p.h < 12 ? '오전' : '오후'} ${h12}:${pad(p.m)}`;
};
export function relative(ms: number) {
  const d = ms - Date.now();
  const abs = Math.abs(d);
  const h = Math.round(abs / 3600000);
  const text = abs < 3600000 ? `${Math.max(1, Math.round(abs / 60000))}분` : h < 48 ? `${h}시간` : `${Math.round(abs / 86400000)}일`;
  return d > 0 ? `${text} 후` : `${text} 전`;
}
export function blockLabel(k: AdminBlock) {
  const whole = (k.startsAt + KST) % 86400000 === 0 && (k.endsAt - k.startsAt) % 86400000 === 0;
  if (whole) {
    const days = (k.endsAt - k.startsAt) / 86400000;
    return days === 1 ? `${longDate(k.startsAt)} 하루 종일` : `${longDate(k.startsAt)} – ${longDate(k.endsAt - 1)} 종일`;
  }
  const sameDay = Math.floor((k.startsAt + KST) / 86400000) === Math.floor((k.endsAt - 1 + KST) / 86400000);
  return sameDay ? `${longDate(k.startsAt)} ${clock(k.startsAt)} – ${clock(k.endsAt)}` : `${longDate(k.startsAt)} ${clock(k.startsAt)} – ${longDate(k.endsAt)} ${clock(k.endsAt)}`;
}

/** A date and time in one line, Korean time. */
export const when = (ms: number) => `${longDate(ms)} ${clock(ms)}`;

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(5), paddingTop: space(4), gap: space(4) },
  lead: { fontSize: 15, lineHeight: 22, color: colors.textMid },
  field: { gap: space(2) },
  label: { fontSize: 14, fontWeight: '700', color: colors.textHi },
  small: { fontSize: 13, lineHeight: 19, color: colors.textMid },
  input: {
    height: 52,
    paddingHorizontal: space(4),
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.cardTop,
    color: colors.textHi,
    backgroundColor: colors.card,
    fontSize: 16,
  },
  error: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.danger },
  notice: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.success },
  empty: { textAlign: 'center', fontSize: 15, color: colors.textMid, paddingVertical: space(8) },
  headerBtn: { minHeight: 36, paddingHorizontal: space(3), borderRadius: 18, backgroundColor: colors.cardHi, justifyContent: 'center' },
  headerBtnText: { fontSize: 13, fontWeight: '700', color: colors.textMid },

  statsRow: { flexDirection: 'row', gap: space(2) },
  stat: { flex: 1, padding: space(3), borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, gap: 2 },
  statLabel: { fontSize: 12, fontWeight: '700', color: colors.textMid },
  statValue: { fontFamily: DISPLAY, fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.textHi },
  statSub: { fontSize: 11, color: colors.textLow },

  tabs: { gap: space(2) },
  tab: { minHeight: 40, paddingHorizontal: space(4), borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  tabOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  tabText: { fontSize: 14, fontWeight: '700', color: colors.textMid },
  tabTextOn: { color: colors.onAccent },

  card: { padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, gap: space(3) },
  cardTitle: { fontFamily: DISPLAY, fontSize: 20, fontWeight: '800', color: colors.textHi },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space(3) },
  when: { fontSize: 17, fontWeight: '800', color: colors.textHi },
  time: { fontSize: 14, color: colors.textMid, marginTop: 2 },
  badge: { paddingHorizontal: space(3), paddingVertical: 4, borderRadius: 12, backgroundColor: colors.cardHi },
  badgeWait: { backgroundColor: colors.accentSoft },
  badgeOk: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.dangerSoft },
  badgeText: { fontSize: 12, fontWeight: '800', color: colors.textHi },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: { paddingHorizontal: space(3), paddingVertical: 4, borderRadius: 10, backgroundColor: colors.cardHi },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.textHi },
  row: { flexDirection: 'row', gap: space(3) },
  rowKey: { width: 76, fontSize: 13, color: colors.textLow },
  rowVal: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textHi },
  actions: { flexDirection: 'row', gap: space(2), marginTop: space(1) },
  action: { flex: 1, minHeight: 46, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cardHi, paddingHorizontal: space(2) },
  actionGo: { backgroundColor: colors.accent },
  actionDanger: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.dangerSoft },
  actionDangerArmed: { borderColor: colors.danger },
  actionText: { fontSize: 14, fontWeight: '800', color: colors.textHi, textAlign: 'center' },

  day: { width: 52, height: 60, borderRadius: radius.lg, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.accent },
  dayTop: { fontSize: 12, fontWeight: '700', color: colors.textMid },
  dayNum: { fontSize: 18, fontWeight: '800', color: colors.textHi },
  dayTextOn: { color: colors.onAccent },
  hour: { width: 62, height: 40, borderRadius: radius.md, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  hourText: { fontSize: 14, fontWeight: '700', color: colors.textHi },
  check: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 40 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: colors.textLow, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkText: { fontSize: 15, fontWeight: '700', color: colors.textHi },
  blockRow: { flexDirection: 'row', alignItems: 'center' },
  unblock: { flex: 0, flexShrink: 0, minWidth: 92, paddingHorizontal: space(4) },

  sectionTab: { minHeight: 40, paddingHorizontal: space(4), borderRadius: radius.lg, backgroundColor: colors.cardHi, justifyContent: 'center' },
  sectionTabOn: { backgroundColor: colors.textHi },
  sectionTabText: { fontSize: 15, fontWeight: '800', color: colors.textMid },
  sectionTabTextOn: { color: colors.bg },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: space(2), height: 50, paddingHorizontal: space(4), borderRadius: radius.lg, borderWidth: 2, borderColor: colors.cardTop, backgroundColor: colors.card },
  searchInput: { flex: 1, height: '100%', color: colors.textHi, fontSize: 16 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), flexWrap: 'wrap' },
  message: { fontSize: 15, lineHeight: 22, color: colors.textHi, padding: space(3), borderRadius: radius.md, backgroundColor: colors.cardHi },
  reply: { gap: 4, padding: space(3), borderRadius: radius.md, borderLeftWidth: 3, borderLeftColor: colors.success, backgroundColor: colors.successSoft },
  replyLabel: { fontSize: 12, fontWeight: '800', color: colors.success },
  multiline: { height: 96, paddingTop: space(3), textAlignVertical: 'top' },
  tabsRow: { flexDirection: 'row', gap: space(2) },
  logRow: { gap: 2, paddingVertical: space(2), borderBottomWidth: 1, borderBottomColor: colors.line },
  logWhen: { fontSize: 12, color: colors.textLow },
  section: { gap: space(2) },
  sectionTitle: { fontFamily: DISPLAY, fontSize: 18, fontWeight: '800', color: colors.textHi, marginTop: space(2) },
  bigPassword: { fontFamily: DISPLAY, fontSize: 28, letterSpacing: 1, fontWeight: '800', color: colors.accent, textAlign: 'center', paddingVertical: space(2) },
});
