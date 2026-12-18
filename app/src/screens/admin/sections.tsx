import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { PlainText as Text, TextInput } from '../../components/ui/Text';
import { Icon } from '../../components/ui/Icon';
import {
  answerTicket,
  closeTicket,
  getLog,
  getReports,
  getTickets,
  getUsers,
  reviewReport,
  setSuspended,
  type AdminLogEntry,
  type AdminReport,
  type AdminTicket,
  type AdminUserRow,
} from '../../online/admin';
import { colors, space } from '../../theme/theme';
import { Chip, ConfirmButton, relative, Row, styles, when } from './kit';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Say = (text: string) => void;
type OnError = (e: unknown) => void;

export const CATEGORY: Record<string, string> = { bug: '오류', privacy: '개인정보', safety: '안전·신고', account: '계정' };
export const REASON: Record<string, string> = { harassment: '괴롭힘', spam: '스팸', other: '기타' };
const LEVEL: Record<string, string> = { beginner: '초급', intermediate: '중급', advanced: '고급' };
export const ACTION: Record<string, string> = {
  password: '임시 비밀번호 발급',
  signout: '모든 기기 로그아웃',
  suspend: '이용 정지',
  unsuspend: '정지 해제',
  delete: '계정 삭제',
  reply: '문의 답장',
  close: '문의 닫기',
  review: '신고 확인',
  'school-add': '제휴 학교 추가',
  'school-remove': '제휴 학교 빼기',
};

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export function Accounts({ onError }: { onError: OnError }) {
  const nav = useNavigation<Nav>();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [more, setMore] = useState(false);

  const load = useCallback(
    async (query: string, offset = 0) => {
      try {
        const r = await getUsers(query, offset);
        setUsers((prev) => (offset && prev ? [...prev, ...r.users] : r.users));
        setTotal(r.total);
      } catch (e) {
        onError(e);
      } finally {
        setMore(false);
      }
    },
    [onError]
  );

  // Search as the teacher types, a moment after the last key.
  useEffect(() => {
    const t = setTimeout(() => void load(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q, load]);

  // Fresh numbers when coming back from an account.
  useEffect(() => nav.addListener('focus', () => void load(q.trim())), [nav, load, q]);

  return (
    <View style={{ gap: space(3) }}>
      <View style={styles.searchBox}>
        <Icon name="search" size={18} color={colors.textLow} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="계정 ID로 찾기"
          placeholderTextColor={colors.textLow}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="계정 ID로 찾기"
          style={styles.searchInput}
        />
      </View>
      <Text style={styles.small}>{users ? `계정 ${total}개${q.trim() ? ` · “${q.trim()}” 검색` : ''}` : ' '}</Text>
      {users === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: space(4) }} />
      ) : users.length === 0 ? (
        <Text style={styles.empty}>{q.trim() ? '찾는 계정이 없어요.' : '아직 계정이 없어요.'}</Text>
      ) : (
        users.map((u) => (
          <Pressable
            key={u.id}
            accessibilityRole="button"
            accessibilityLabel={`${u.username} 계정 열기`}
            onPress={() => nav.navigate('AdminUser', { id: u.id })}
            style={({ pressed }) => [styles.card, styles.userRow, pressed && { opacity: 0.8 }]}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.nameRow}>
                <Text style={styles.when}>{u.username}</Text>
                {u.admin && <Chip text="관리자" />}
                {u.banned && <Chip text="정지됨" tone="danger" />}
              </View>
              <Text style={styles.small}>
                가입 {relative(u.createdAt)} · {u.progress ? `XP ${u.progress.xp} · 연속 ${u.progress.streak}일${u.progress.level ? ` · ${LEVEL[u.progress.level] ?? u.progress.level}` : ''}` : '백업 없음'}
              </Text>
              {(u.lessons > 0 || u.openTickets > 0 || u.reports > 0) && (
                <View style={styles.chips}>
                  {u.lessons > 0 && <Chip text={`레슨 ${u.lessons}`} />}
                  {u.openTickets > 0 && <Chip text={`답장 대기 문의 ${u.openTickets}`} tone="accent" />}
                  {u.reports > 0 && <Chip text={`새 신고 ${u.reports}`} tone="danger" />}
                </View>
              )}
            </View>
            <Icon name="chevron" size={16} color={colors.textLow} />
          </Pressable>
        ))
      )}
      {users && users.length < total && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setMore(true);
            void load(q.trim(), users.length);
          }}
          style={styles.action}
        >
          {more ? <ActivityIndicator color={colors.textHi} /> : <Text style={styles.actionText}>더 보기 ({total - users.length}개 남음)</Text>}
        </Pressable>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Support messages
// ---------------------------------------------------------------------------

export function Tickets({ onError, say, onChanged }: { onError: OnError; say: Say; onChanged: () => void }) {
  const nav = useNavigation<Nav>();
  const [all, setAll] = useState(false);
  const [tickets, setTickets] = useState<AdminTicket[] | null>(null);
  const load = useCallback(async () => {
    try {
      setTickets(await getTickets(all));
    } catch (e) {
      onError(e);
    }
  }, [all, onError]);
  useEffect(() => {
    setTickets(null);
    void load();
  }, [load]);

  return (
    <View style={{ gap: space(3) }}>
      <View style={styles.tabsRow}>
        <Toggle on={!all} label="답장 대기" onPress={() => setAll(false)} />
        <Toggle on={all} label="전체" onPress={() => setAll(true)} />
      </View>
      <Text style={styles.small}>학생이 앱의 “도움말 및 문의”로 보낸 메시지예요. 답장은 학생 앱의 같은 화면에 보여요.</Text>
      {tickets === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: space(4) }} />
      ) : tickets.length === 0 ? (
        <Text style={styles.empty}>{all ? '받은 문의가 없어요.' : '답장할 문의가 없어요.'}</Text>
      ) : (
        tickets.map((t) => (
          <TicketCard
            key={t.id}
            t={t}
            onOpenAccount={t.account ? () => nav.navigate('AdminUser', { id: t.owner }) : undefined}
            onDone={async (text) => {
              try {
                if (text) await answerTicket(t.id, text);
                else await closeTicket(t.id);
                say(text ? '답장을 보냈어요. 학생 앱의 문의 화면에 보여요.' : '문의를 닫았어요.');
                await load();
                onChanged();
              } catch (e) {
                onError(e);
              }
            }}
          />
        ))
      )}
    </View>
  );
}

export function TicketCard({ t, onDone, onOpenAccount }: { t: Omit<AdminTicket, 'owner' | 'account'> & { account?: string | null }; onDone: (text: string) => Promise<void>; onOpenAccount?: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const open = t.status === 'open';
  const send = async (reply: string) => {
    setBusy(true);
    await onDone(reply);
    setBusy(false);
    setText('');
  };
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.when}>{CATEGORY[t.category] ?? t.category}</Text>
          <Text style={styles.time}>{when(t.createdAt)} · {relative(t.createdAt)}</Text>
        </View>
        <View style={[styles.badge, open ? styles.badgeWait : styles.badgeOk]}>
          <Text style={styles.badgeText}>{open ? '답장 대기' : '처리됨'}</Text>
        </View>
      </View>
      {t.account !== undefined && (
        <Pressable disabled={!onOpenAccount} onPress={onOpenAccount} accessibilityRole={onOpenAccount ? 'link' : undefined}>
          <Row k="보낸 사람" v={t.account ? `${t.account} (계정 보기)` : '게스트 (계정 없음)'} />
        </Pressable>
      )}
      <Text style={styles.message} selectable>
        {t.message}
      </Text>
      {!!t.response && (
        <View style={styles.reply}>
          <Text style={styles.replyLabel}>보낸 답장</Text>
          <Text style={styles.rowVal} selectable>
            {t.response}
          </Text>
        </View>
      )}
      {open && (
        <>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="답장 쓰기 (학생 앱에 보여요)"
            placeholderTextColor={colors.textLow}
            multiline
            maxLength={2000}
            accessibilityLabel="답장"
            style={[styles.input, styles.multiline]}
          />
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void send('')} style={styles.action}>
              <Text style={styles.actionText}>답장 없이 닫기</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy || !text.trim()}
              onPress={() => void send(text.trim())}
              style={[styles.action, styles.actionGo, (!text.trim() || busy) && { opacity: 0.5 }]}
            >
              {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.actionText, { color: colors.onAccent }]}>답장 보내기</Text>}
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Practice-room reports
// ---------------------------------------------------------------------------

export function Reports({ onError, say, onChanged }: { onError: OnError; say: Say; onChanged: () => void }) {
  const nav = useNavigation<Nav>();
  const [reports, setReports] = useState<AdminReport[] | null>(null);
  const load = useCallback(async () => {
    try {
      setReports(await getReports());
    } catch (e) {
      onError(e);
    }
  }, [onError]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (fn: () => Promise<unknown>, text: string) => {
    try {
      await fn();
      say(text);
      await load();
      onChanged();
    } catch (e) {
      onError(e);
    }
  };
  return (
    <View style={{ gap: space(3) }}>
      <Text style={styles.small}>연습방에서 다른 사람을 신고한 내역이에요. 신고한 사람에게는 신고된 사람이 이미 차단돼 있어요.</Text>
      {reports === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: space(4) }} />
      ) : reports.length === 0 ? (
        <Text style={styles.empty}>신고가 없어요.</Text>
      ) : (
        reports.map((r) => (
          <View key={r.id} style={[styles.card, r.reviewed && { opacity: 0.7 }]}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.when}>{REASON[r.reason] ?? r.reason}</Text>
                <Text style={styles.time}>{when(r.createdAt)} · {relative(r.createdAt)}</Text>
              </View>
              <View style={[styles.badge, r.reviewed ? styles.badgeOk : styles.badgeWait]}>
                <Text style={styles.badgeText}>{r.reviewed ? '확인함' : '새 신고'}</Text>
              </View>
            </View>
            <Pressable disabled={!r.targetName} onPress={() => nav.navigate('AdminUser', { id: r.target })}>
              <Row k="신고된 사람" v={`${r.targetName ? `${r.targetName} (계정 보기)` : '게스트'} · 지금까지 신고 ${r.targetReports}번${r.targetSuspended ? ' · 정지됨' : ''}`} />
            </Pressable>
            <Row k="신고한 사람" v={r.ownerName ?? '게스트'} />
            <View style={styles.actions}>
              {!r.reviewed && (
                <Pressable accessibilityRole="button" onPress={() => void act(() => reviewReport(r.id), '확인으로 표시했어요.')} style={styles.action}>
                  <Text style={styles.actionText}>확인함으로 표시</Text>
                </Pressable>
              )}
              {r.targetSuspended ? (
                <Pressable accessibilityRole="button" onPress={() => void act(() => setSuspended(r.target, false), '정지를 풀었어요.')} style={styles.action}>
                  <Text style={styles.actionText}>정지 해제</Text>
                </Pressable>
              ) : (
                <ConfirmButton
                  label="신고된 사람 정지"
                  armedLabel="한 번 더 누르면 정지돼요"
                  onConfirm={() =>
                    void act(async () => {
                      await setSuspended(r.target, true, `연습방 신고: ${REASON[r.reason] ?? r.reason}`);
                      if (!r.reviewed) await reviewReport(r.id);
                    }, '정지했어요. 그 사람은 바로 로그아웃되고, 연습방과 레슨 신청을 쓸 수 없어요.')
                  }
                />
              )}
            </View>
          </View>
        ))
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Log
// ---------------------------------------------------------------------------

export function ActivityLog({ onError }: { onError: OnError }) {
  const [entries, setEntries] = useState<AdminLogEntry[] | null>(null);
  useEffect(() => {
    getLog().then(setEntries, onError);
  }, [onError]);
  return (
    <View style={{ gap: space(2) }}>
      <Text style={styles.small}>관리자 계정으로 한 조치가 모두 남아요. 최근 200개.</Text>
      {entries === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: space(4) }} />
      ) : entries.length === 0 ? (
        <Text style={styles.empty}>아직 기록이 없어요.</Text>
      ) : (
        entries.map((e) => (
          <View key={e.id} style={styles.logRow}>
            <Text style={styles.logWhen}>{when(e.at)}</Text>
            <Text style={styles.rowVal}>
              {ACTION[e.action] ?? e.action}
              {e.targetName ? ` · ${e.targetName}` : e.target ? ' · 게스트' : ''}
              {e.detail ? ` · ${e.detail}` : ''}
            </Text>
          </View>
        ))
      )}
    </View>
  );
}

export function Toggle({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.tab, on && styles.tabOn]}>
      <Text style={[styles.tabText, on && styles.tabTextOn]}>{label}</Text>
    </Pressable>
  );
}
