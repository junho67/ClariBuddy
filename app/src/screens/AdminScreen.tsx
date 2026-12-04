import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { PlainText as Text, TextInput } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Icon } from '../components/ui/Icon';
import { ApiError } from '../online/client';
import {
  adminLogin,
  adminLogout,
  adminSignedIn,
  addBlock,
  getBlocks,
  getBookings,
  getStats,
  removeBlock,
  setStatus,
  type AdminBlock,
  type AdminBooking,
  type AdminStats,
} from '../online/admin';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Admin'>;

/**
 * The teacher's admin screen: lesson requests, installs, and blocked times.
 * Reached from "관리자 로그인" under the account form. Korean only: the
 * teacher is its one user.
 */
export function AdminScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    void adminSignedIn().then(setSignedIn);
  }, []);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top + space(2), paddingHorizontal: space(5) }}>
        <ScreenHeader
          title={signedIn ? '레슨 관리' : '관리자 로그인'}
          onBack={() => navigation.goBack()}
          right={
            signedIn ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="로그아웃"
                hitSlop={8}
                onPress={() => void adminLogout().then(() => setSignedIn(false))}
                style={styles.headerBtn}
              >
                <Text style={styles.headerBtnText}>로그아웃</Text>
              </Pressable>
            ) : undefined
          }
        />
      </View>
      {signedIn === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: space(10) }} />
      ) : signedIn ? (
        <Dashboard onSignedOut={() => setSignedIn(false)} bottom={insets.bottom} />
      ) : (
        <Login onDone={() => setSignedIn(true)} bottom={insets.bottom} />
      )}
    </KeyboardAvoidingView>
  );
}

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

function Login({ onDone, bottom }: { onDone: () => void; bottom: number }) {
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!id.trim() || !pw) return setError('아이디와 비밀번호를 입력해 주세요.');
    setBusy(true);
    setError(null);
    try {
      await adminLogin(id.trim(), pw);
      onDone();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setError(
        status === 401
          ? '아이디나 비밀번호가 맞지 않아요.'
          : status === 429
            ? '시도가 너무 많아요. 15분 뒤에 다시 해 주세요.'
            : status === 404
              ? '서버에 관리자 계정이 아직 설정되지 않았어요.'
              : e instanceof Error
                ? e.message
                : '로그인하지 못했어요.'
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + space(8) }]} keyboardShouldPersistTaps="handled">
      <Text style={styles.lead}>선생님 계정으로 로그인하면 레슨 신청을 승인하고, 시간을 막고, 앱 설치 수를 볼 수 있어요.</Text>
      <View style={styles.field}>
        <Text style={styles.label}>아이디</Text>
        <TextInput
          value={id}
          onChangeText={setId}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="username"
          autoComplete="username"
          accessibilityLabel="아이디"
          style={styles.input}
          returnKeyType="next"
        />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>비밀번호</Text>
        <TextInput
          value={pw}
          onChangeText={setPw}
          secureTextEntry
          autoCapitalize="none"
          textContentType="password"
          autoComplete="current-password"
          accessibilityLabel="비밀번호"
          style={styles.input}
          onSubmitEditing={() => void submit()}
          returnKeyType="go"
        />
      </View>
      {error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      <PrimaryButton label="로그인" loading={busy} onPress={() => void submit()} />
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

type Tab = 'pending' | 'upcoming' | 'done' | 'rejected' | 'blocks';
const TABS: { id: Tab; label: string }[] = [
  { id: 'pending', label: '승인 대기' },
  { id: 'upcoming', label: '예정' },
  { id: 'done', label: '완료' },
  { id: 'rejected', label: '취소·거절' },
  { id: 'blocks', label: '시간 막기' },
];
const FOCUS: Record<string, string> = { tone: '소리', fingers: '운지', piece: '곡 연습', start: '처음 시작', other: '기타' };

const ended = (b: AdminBooking) => b.startsAt + b.minutes * 60000 < Date.now();
function bucket(b: AdminBooking): Exclude<Tab, 'blocks'> {
  if (b.status === 'requested') return 'pending';
  if (b.status === 'completed' || (b.status === 'confirmed' && ended(b))) return 'done';
  if (b.status === 'confirmed') return 'upcoming';
  return 'rejected';
}

function Dashboard({ onSignedOut, bottom }: { onSignedOut: () => void; bottom: number }) {
  const [tab, setTab] = useState<Tab>('pending');
  const [bookings, setBookings] = useState<AdminBooking[] | null>(null);
  const [blocks, setBlocks] = useState<AdminBlock[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) return onSignedOut();
      setError(e instanceof Error ? e.message : '불러오지 못했어요.');
    },
    [onSignedOut]
  );

  const load = useCallback(async () => {
    try {
      const [b, s, k] = await Promise.all([getBookings(), getStats(), getBlocks()]);
      setBookings(b);
      setStats(s);
      setBlocks(k);
      setError(null);
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  useEffect(() => {
    void load();
  }, [load]);

  const say = (text: string) => {
    setNotice(text);
    setTimeout(() => setNotice((n) => (n === text ? null : n)), 3500);
  };

  const change = async (b: AdminBooking, status: 'confirmed' | 'rejected' | 'completed') => {
    try {
      await setStatus(b.id, status);
      say(status === 'confirmed' ? '승인했어요. 학생 앱에 확정과 입금 안내가 떠요.' : status === 'completed' ? '끝난 레슨으로 옮겼어요.' : '취소했어요. 학생 앱에는 취소로 보여요.');
      await load();
    } catch (e) {
      fail(e);
    }
  };

  const count = (t: Tab) => (t === 'blocks' ? blocks.filter((k) => k.endsAt > Date.now()).length : (bookings ?? []).filter((b) => bucket(b) === t).length);
  const shown = (bookings ?? [])
    .filter((b) => tab !== 'blocks' && bucket(b) === tab)
    .sort((a, b) => (tab === 'pending' || tab === 'upcoming' ? a.startsAt - b.startsAt : b.startsAt - a.startsAt));

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: bottom + space(10) }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          tintColor={colors.accent}
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load().finally(() => setRefreshing(false));
          }}
        />
      }
    >
      {stats && (
        <View style={styles.statsRow}>
          <Stat label="앱 설치" value={stats.installs.total} sub={`iOS ${stats.installs.ios} · Android ${stats.installs.android}`} accent />
          <Stat label="오늘 / 7일" value={stats.installs.today} sub={`7일 +${stats.installs.last7Days}`} />
          <Stat label="계정" value={stats.accounts} sub={`레슨 신청 ${stats.bookings}`} />
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {TABS.map((t) => (
          <Pressable
            key={t.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t.id }}
            onPress={() => setTab(t.id)}
            style={[styles.tab, tab === t.id && styles.tabOn]}
          >
            <Text style={[styles.tabText, tab === t.id && styles.tabTextOn]}>
              {t.label} {bookings ? count(t.id) : ''}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {error && (
        <Pressable onPress={() => void load()} accessibilityRole="button">
          <Text style={styles.error}>{error} 눌러서 다시 시도</Text>
        </Pressable>
      )}
      {notice && <Text style={styles.notice}>{notice}</Text>}

      {bookings === null && !error ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: space(6) }} />
      ) : tab === 'blocks' ? (
        <Blocks blocks={blocks} onChanged={load} onError={fail} say={say} />
      ) : shown.length === 0 ? (
        <Text style={styles.empty}>
          {tab === 'pending' ? '승인할 레슨이 없어요.' : tab === 'upcoming' ? '예정된 레슨이 없어요.' : tab === 'done' ? '끝난 레슨이 없어요.' : '취소되거나 거절한 레슨이 없어요.'}
        </Text>
      ) : (
        shown.map((b) => <BookingCard key={b.id} b={b} onChange={(s) => void change(b, s)} />)
      )}
    </ScrollView>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: number; sub: string; accent?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, accent && { color: colors.accent }]}>{value}</Text>
      <Text style={styles.statSub} numberOfLines={1}>
        {sub}
      </Text>
    </View>
  );
}

/** A button that needs a second tap within 4 seconds, for cancelling and turning down. */
function ConfirmButton({ label, armedLabel, onConfirm }: { label: string; armedLabel: string; onConfirm: () => void }) {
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

function BookingCard({ b, onChange }: { b: AdminBooking; onChange: (s: 'confirmed' | 'rejected' | 'completed') => void }) {
  const kind = bucket(b);
  const statusText =
    b.status === 'cancelled' ? '학생이 취소' : b.status === 'rejected' ? '거절·취소함' : b.status === 'completed' ? '완료' : b.status === 'confirmed' ? (ended(b) ? '끝남' : '확정') : '승인 대기';
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.when}>{longDate(b.startsAt)}</Text>
          <Text style={styles.time}>
            {clock(b.startsAt)} – {clock(b.startsAt + b.minutes * 60000)} · {relative(b.startsAt)}
          </Text>
        </View>
        <View style={[styles.badge, kind === 'pending' && styles.badgeWait, kind === 'upcoming' && styles.badgeOk, kind === 'rejected' && styles.badgeOff]}>
          <Text style={styles.badgeText}>{statusText}</Text>
        </View>
      </View>
      <View style={styles.chips}>
        <Chip text={`${b.minutes}분`} />
        <Chip text={b.format === 'in-person' ? '대면' : '화상'} />
        <Chip text={FOCUS[b.focus] ?? b.focus} />
        {b.amount > 0 && <Chip text={`${b.amount.toLocaleString('ko-KR')}원`} />}
        {b.school && <Chip text={`학교 ${b.school}`} />}
      </View>
      <Row k="연락처" v={b.contact || '없음'} />
      <Row k="계정" v={b.account ?? '게스트'} />
      {!!b.note && <Row k="메모" v={b.note} />}
      <Row k="신청" v={`${longDate(b.createdAt)} ${clock(b.createdAt)}`} />
      {kind === 'pending' && (
        <View style={styles.actions}>
          <ConfirmButton label="거절" armedLabel="한 번 더 누르면 거절돼요" onConfirm={() => onChange('rejected')} />
          <Pressable accessibilityRole="button" onPress={() => onChange('confirmed')} style={[styles.action, styles.actionGo]}>
            <Text style={[styles.actionText, { color: colors.onAccent }]}>승인</Text>
          </Pressable>
        </View>
      )}
      {kind === 'upcoming' && (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => onChange('completed')} style={styles.action}>
            <Text style={styles.actionText}>끝난 레슨</Text>
          </Pressable>
          <ConfirmButton label="레슨 취소" armedLabel="한 번 더 누르면 취소돼요" onConfirm={() => onChange('rejected')} />
        </View>
      )}
    </View>
  );
}

const Chip = ({ text }: { text: string }) => (
  <View style={styles.chip}>
    <Text style={styles.chipText}>{text}</Text>
  </View>
);
const Row = ({ k, v }: { k: string; v: string }) => (
  <View style={styles.row}>
    <Text style={styles.rowKey}>{k}</Text>
    <Text style={styles.rowVal} selectable>
      {v}
    </Text>
  </View>
);

// ---------------------------------------------------------------------------
// Blocked times
// ---------------------------------------------------------------------------

/** Start and end choices, on the hour, Korean time. 24 = midnight at the end of the day. */
const HOURS = Array.from({ length: 25 }, (_, h) => h);

function Blocks({ blocks, onChanged, onError, say }: { blocks: AdminBlock[]; onChanged: () => Promise<void>; onError: (e: unknown) => void; say: (t: string) => void }) {
  const days = Array.from({ length: 21 }, (_, i) => dayStartKST(i));
  const [day, setDay] = useState(days[0]);
  const [allDay, setAllDay] = useState(false);
  const [from, setFrom] = useState(9);
  const [to, setTo] = useState(12);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    const start = allDay ? day : day + from * 3600000;
    const end = allDay ? day + 86400000 : day + to * 3600000;
    if (end <= start) return setProblem('끝 시간이 시작보다 뒤여야 해요.');
    if (end <= Date.now()) return setProblem('이미 지난 시간이에요.');
    setProblem(null);
    setBusy(true);
    try {
      const r = await addBlock(start, end, note.trim());
      setNote('');
      say(r.overlapping ? `막았어요. 이 시간에 이미 잡힌 레슨 ${r.overlapping}개는 그대로예요.` : '막았어요. 학생 앱에서 이 시간은 고를 수 없어요.');
      await onChanged();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  const upcoming = blocks.filter((k) => k.endsAt > Date.now()).sort((a, b) => a.startsAt - b.startsAt);

  return (
    <View style={{ gap: space(4) }}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>시간 막기</Text>
        <Text style={styles.small}>막은 시간에는 학생이 레슨을 신청할 수 없어요. 앱에서는 이미 찬 시간처럼 보여요. (한국 시간)</Text>
        <Text style={styles.label}>날짜</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
          {days.map((d, i) => (
            <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: d === day }} onPress={() => setDay(d)} style={[styles.day, d === day && styles.dayOn]}>
              <Text style={[styles.dayTop, d === day && styles.dayTextOn]}>{i === 0 ? '오늘' : weekday(d)}</Text>
              <Text style={[styles.dayNum, d === day && styles.dayTextOn]}>{kstParts(d).day}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: allDay }} onPress={() => setAllDay((v) => !v)} style={styles.check}>
          <View style={[styles.box, allDay && styles.boxOn]}>{allDay && <Icon name="check" size={14} color={colors.onAccent} weight={3.2} />}</View>
          <Text style={styles.checkText}>하루 종일</Text>
        </Pressable>

        {!allDay && (
          <>
            <Text style={styles.label}>시작</Text>
            <HourPicker value={from} options={HOURS.slice(0, 24)} onPick={(h) => (setFrom(h), h >= to && setTo(Math.min(24, h + 1)))} />
            <Text style={styles.label}>끝</Text>
            <HourPicker value={to} options={HOURS.slice(1)} onPick={setTo} />
          </>
        )}

        <Text style={styles.label}>메모 (나만 보여요)</Text>
        <TextInput value={note} onChangeText={setNote} placeholder="예: 연주회, 휴가" placeholderTextColor={colors.textLow} maxLength={120} style={styles.input} />
        {problem && <Text style={styles.error}>{problem}</Text>}
        <PrimaryButton
          label={allDay ? `${shortDate(day)} 하루 종일 막기` : `${shortDate(day)} ${pad(from)}:00–${pad(to)}:00 막기`}
          loading={busy}
          onPress={() => void submit()}
        />
      </View>

      {upcoming.length === 0 ? (
        <Text style={styles.empty}>막아 둔 시간이 없어요.</Text>
      ) : (
        upcoming.map((k) => (
          <View key={k.id} style={[styles.card, styles.blockRow]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.when}>{blockLabel(k)}</Text>
              {!!k.note && <Text style={styles.small}>{k.note}</Text>}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={async () => {
                try {
                  await removeBlock(k.id);
                  say('막기를 풀었어요.');
                  await onChanged();
                } catch (e) {
                  onError(e);
                }
              }}
              style={[styles.action, styles.actionDanger, styles.unblock]}
            >
              <Text style={[styles.actionText, { color: colors.danger }]} numberOfLines={1}>
                막기 풀기
              </Text>
            </Pressable>
          </View>
        ))
      )}
    </View>
  );
}

function HourPicker({ value, options, onPick }: { value: number; options: number[]; onPick: (h: number) => void }) {
  const ref = useRef<ScrollView>(null);
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: space(2) }}
      onLayout={() => ref.current?.scrollTo({ x: Math.max(0, options.indexOf(value) - 2) * 70, animated: false })}
    >
      {options.map((h) => (
        <Pressable key={h} accessibilityRole="button" accessibilityState={{ selected: h === value }} onPress={() => onPick(h)} style={[styles.hour, h === value && styles.dayOn]}>
          <Text style={[styles.hourText, h === value && styles.dayTextOn]}>{pad(h)}:00</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// Korean time, without relying on Intl time zones (not in every engine).
// ---------------------------------------------------------------------------

const KST = 9 * 3600000;
const pad = (n: number) => String(n).padStart(2, '0');
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
function kstParts(ms: number) {
  const d = new Date(ms + KST);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), m: d.getUTCMinutes() };
}
/** Midnight Korean time, `offset` days from today. */
function dayStartKST(offset: number) {
  return Math.floor((Date.now() + KST) / 86400000) * 86400000 - KST + offset * 86400000;
}
const weekday = (ms: number) => WEEK[kstParts(ms).wd];
const shortDate = (ms: number) => {
  const p = kstParts(ms);
  return `${p.month}/${p.day}(${WEEK[p.wd]})`;
};
const longDate = (ms: number) => {
  const p = kstParts(ms);
  return `${p.month}월 ${p.day}일 (${WEEK[p.wd]})`;
};
const clock = (ms: number) => {
  const p = kstParts(ms);
  const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  return `${p.h < 12 ? '오전' : '오후'} ${h12}:${pad(p.m)}`;
};
function relative(ms: number) {
  const d = ms - Date.now();
  const abs = Math.abs(d);
  const h = Math.round(abs / 3600000);
  const text = abs < 3600000 ? `${Math.max(1, Math.round(abs / 60000))}분` : h < 48 ? `${h}시간` : `${Math.round(abs / 86400000)}일`;
  return d > 0 ? `${text} 후` : `${text} 전`;
}
function blockLabel(k: AdminBlock) {
  const whole = (k.startsAt + KST) % 86400000 === 0 && (k.endsAt - k.startsAt) % 86400000 === 0;
  if (whole) {
    const days = (k.endsAt - k.startsAt) / 86400000;
    return days === 1 ? `${longDate(k.startsAt)} 하루 종일` : `${longDate(k.startsAt)} – ${longDate(k.endsAt - 1)} 종일`;
  }
  const sameDay = Math.floor((k.startsAt + KST) / 86400000) === Math.floor((k.endsAt - 1 + KST) / 86400000);
  return sameDay ? `${longDate(k.startsAt)} ${clock(k.startsAt)} – ${clock(k.endsAt)}` : `${longDate(k.startsAt)} ${clock(k.startsAt)} – ${longDate(k.endsAt)} ${clock(k.endsAt)}`;
}

const styles = StyleSheet.create({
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
  rowKey: { width: 52, fontSize: 13, color: colors.textLow },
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
});
