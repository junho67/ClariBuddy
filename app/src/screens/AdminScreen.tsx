import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { PlainText as Text, TextInput } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Icon } from '../components/ui/Icon';
import { ApiError } from '../online/client';
import {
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
import { signOut, useAccount } from '../online/account';
import { colors, space } from '../theme/theme';
import { Accounts, ActivityLog, Reports, Tickets } from './admin/sections';
import { Schools } from './admin/schools';
import { blockLabel, Chip, clock, ConfirmButton, dayStartKST, kstParts, longDate, pad, relative, Row, shortDate, styles, weekday } from './admin/kit';

type Props = NativeStackScreenProps<RootStackParamList, 'Admin'>;

/**
 * The teacher's lesson admin: lesson requests, installs, and blocked times.
 * Open only to the admin account (ADMIN_USER on the server), which logs in on
 * the normal log-in screen and is brought here. Korean only: the teacher is
 * its one user.
 */
export function AdminScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const account = useAccount();
  const [leaving, setLeaving] = useState(false);
  const logOut = async () => {
    setLeaving(true);
    try {
      await signOut();
    } finally {
      setLeaving(false);
      navigation.goBack();
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top + space(2), paddingHorizontal: space(5) }}>
        <ScreenHeader
          title="관리자"
          onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home', { level: 'beginner' }))}
          right={
            account.admin ? (
              <Pressable accessibilityRole="button" accessibilityLabel="로그아웃" hitSlop={8} disabled={leaving} onPress={() => void logOut()} style={styles.headerBtn}>
                <Text style={styles.headerBtnText}>로그아웃</Text>
              </Pressable>
            ) : undefined
          }
        />
      </View>
      {account.admin ? (
        <Dashboard onSignedOut={() => navigation.replace('Account', { mode: 'signin' })} bottom={insets.bottom} />
      ) : (
        <View style={[styles.content, { alignItems: 'center' }]}>
          <Text style={styles.lead}>admin 계정으로 로그인해야 볼 수 있어요.</Text>
          <PrimaryButton label="로그인" onPress={() => navigation.replace('Account', { mode: 'signin' })} />
        </View>
      )}
    </KeyboardAvoidingView>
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

type Section = 'lessons' | 'accounts' | 'schools' | 'tickets' | 'reports' | 'log';

function Dashboard({ onSignedOut, bottom }: { onSignedOut: () => void; bottom: number }) {
  const [section, setSection] = useState<Section>('lessons');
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
  // Back from an account: its replies, suspensions and deletions change the counts.
  const nav = useNavigation();
  useEffect(() => nav.addListener('focus', () => void load()), [nav, load]);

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

      {stats && (stats.openTickets > 0 || stats.newReports > 0) && (
        <Pressable accessibilityRole="button" onPress={() => setSection(stats.openTickets > 0 ? 'tickets' : 'reports')} style={[styles.card, { borderColor: colors.accent, paddingVertical: space(3) }]}>
          <Text style={styles.label}>
            확인할 것: {[stats.openTickets > 0 && `답장 대기 문의 ${stats.openTickets}개`, stats.newReports > 0 && `새 신고 ${stats.newReports}개`].filter(Boolean).join(' · ')}
          </Text>
        </Pressable>
      )}

      <View style={[styles.tabsRow, { flexWrap: 'wrap' }]}>
        {(
          [
            ['lessons', '레슨'],
            ['accounts', `계정 ${stats?.accounts ?? ''}`],
            ['schools', '학교'],
            ['tickets', `문의${stats?.openTickets ? ` ${stats.openTickets}` : ''}`],
            ['reports', `신고${stats?.newReports ? ` ${stats.newReports}` : ''}`],
            ['log', '기록'],
          ] as [Section, string][]
        ).map(([id, label]) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: section === id }} onPress={() => setSection(id)} style={[styles.sectionTab, section === id && styles.sectionTabOn]}>
            <Text style={[styles.sectionTabText, section === id && styles.sectionTabTextOn]}>{label.trim()}</Text>
          </Pressable>
        ))}
      </View>

      {error && (
        <Pressable onPress={() => void load()} accessibilityRole="button">
          <Text style={styles.error}>{error} 눌러서 다시 시도</Text>
        </Pressable>
      )}
      {notice && <Text style={styles.notice}>{notice}</Text>}

      {section === 'accounts' && <Accounts onError={fail} />}
      {section === 'schools' && <Schools onError={fail} say={say} />}
      {section === 'tickets' && <Tickets onError={fail} say={say} onChanged={() => void load()} />}
      {section === 'reports' && <Reports onError={fail} say={say} onChanged={() => void load()} />}
      {section === 'log' && <ActivityLog onError={fail} />}

      {section === 'lessons' && (<>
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
      </>)}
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

