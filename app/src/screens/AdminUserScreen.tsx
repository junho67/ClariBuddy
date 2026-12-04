import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { PlainText as Text, TextInput } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { ApiError } from '../online/client';
import {
  answerTicket,
  closeTicket,
  deleteUser,
  getUser,
  resetPassword,
  setSuspended,
  signOutEverywhere,
  type AdminUserDetail,
} from '../online/admin';
import { colors, space } from '../theme/theme';
import { Chip, ConfirmButton, relative, Row, styles, when } from './admin/kit';
import { REASON, TicketCard } from './admin/sections';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminUser'>;

const LEVEL: Record<string, string> = { beginner: '초급', intermediate: '중급', advanced: '고급' };
const STATUS: Record<string, string> = { requested: '승인 대기', confirmed: '확정', completed: '완료', rejected: '거절·취소함', cancelled: '학생이 취소' };

/**
 * One account, for the teacher: who it is, how practice is going, its
 * lessons, support messages and reports, and what can be done to it
 * (temporary password, sign out everywhere, suspend, delete).
 */
export function AdminUserScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { id } = route.params;
  const [d, setD] = useState<AdminUserDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [temp, setTemp] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = useCallback((e: unknown) => setError(e instanceof ApiError && e.status === 409 ? '관리자 계정은 서버 설정에서만 바꿀 수 있어요.' : e instanceof Error ? e.message : '하지 못했어요.'), []);
  const load = useCallback(async () => {
    try {
      setD(await getUser(id));
      setError(null);
    } catch (e) {
      fail(e);
    }
  }, [id, fail]);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, text: string) => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await fn();
      setNotice(text);
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const u = d?.user;
  const p = d?.progress;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + space(2), paddingHorizontal: space(5) }}>
        <ScreenHeader title={u?.username ?? '계정'} onBack={() => navigation.goBack()} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space(10) }]} keyboardShouldPersistTaps="handled">
        {error && <Text style={styles.error}>{error}</Text>}
        {notice && <Text style={styles.notice}>{notice}</Text>}
        {!d || !u ? (
          !error && <ActivityIndicator color={colors.accent} style={{ marginTop: space(8) }} />
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.nameRow}>
                <Text style={styles.cardTitle}>{u.username}</Text>
                {u.admin && <Chip text="관리자" />}
                {u.banned && <Chip text="정지됨" tone="danger" />}
              </View>
              <Row k="가입" v={`${when(u.createdAt)} (${relative(u.createdAt)})`} />
              <Row k="백업" v={u.backupEnabled ? '켜짐' : '꺼짐'} />
              <Row k="로그인" v={d.sessions ? `기기 ${d.sessions}대에서 로그인됨` : '로그인된 기기 없음'} />
              <Row k="계정 번호" v={u.id} />
            </View>

            <View style={styles.statsRow}>
              <Mini label="XP" value={p ? String(p.xp) : '–'} />
              <Mini label="연속" value={p ? `${p.streak}일` : '–'} />
              <Mini label="수준" value={p?.level ? LEVEL[p.level] ?? p.level : '–'} />
            </View>
            <Text style={styles.small}>
              {p
                ? `연습한 항목 ${p.itemsPlayed}개 · 가져온 악보 ${p.scores}개 · 마지막 연습 ${p.lastActiveDay ?? '기록 없음'} · 백업 ${relative(p.updatedAt)}`
                : '이 계정은 아직 서버에 연습 기록을 백업하지 않았어요.'}
            </Text>

            {!u.admin && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>계정 관리</Text>
                {temp && (
                  <View style={[styles.card, { borderColor: colors.accent }]}>
                    <Text style={styles.label}>임시 비밀번호</Text>
                    <Text style={styles.bigPassword} selectable>
                      {temp}
                    </Text>
                    <Text style={styles.small}>지금 한 번만 보여요. 학생에게 전해 주고, 로그인한 뒤 설정 → 계정 및 데이터에서 비밀번호를 바꾸라고 알려 주세요. 원래 비밀번호와 로그인된 기기는 모두 끊겼어요.</Text>
                  </View>
                )}
                <Text style={styles.small}>학생이 비밀번호와 복구 키를 모두 잃어버렸을 때 쓰세요. 본인인지 꼭 확인한 다음에요.</Text>
                <View style={styles.actions}>
                  <ConfirmButton
                    label="임시 비밀번호 만들기"
                    armedLabel="한 번 더 누르면 비밀번호가 바뀌어요"
                    onConfirm={() =>
                      void act(async () => {
                        const r = await resetPassword(u.id);
                        setTemp(r.password);
                      }, '임시 비밀번호를 만들었어요.')
                    }
                  />
                </View>
                <View style={styles.actions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void act(async () => {
                      const r = await signOutEverywhere(u.id);
                      setNotice(`기기 ${r.ended}대에서 로그아웃했어요.`);
                    }, '모든 기기에서 로그아웃했어요.')}
                    style={styles.action}
                  >
                    <Text style={styles.actionText}>모든 기기에서 로그아웃</Text>
                  </Pressable>
                  {u.banned ? (
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void act(() => setSuspended(u.id, false), '정지를 풀었어요. 다시 모든 기능을 쓸 수 있어요.')} style={styles.action}>
                      <Text style={styles.actionText}>정지 해제</Text>
                    </Pressable>
                  ) : (
                    <ConfirmButton
                      label="이용 정지"
                      armedLabel="한 번 더 누르면 정지돼요"
                      onConfirm={() => void act(() => setSuspended(u.id, true, '계정 화면에서 정지'), '정지했어요. 바로 로그아웃되고, 연습방과 레슨 신청, 백업을 쓸 수 없어요. 데이터 내보내기, 문의, 계정 삭제는 할 수 있어요.')}
                    />
                  )}
                </View>
              </View>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>레슨 {d.bookings.length}</Text>
              {d.bookings.length === 0 ? (
                <Text style={styles.small}>신청한 레슨이 없어요.</Text>
              ) : (
                d.bookings.map((b) => (
                  <View key={b.id} style={styles.logRow}>
                    <Text style={styles.rowVal}>
                      {when(b.startsAt)} · {b.minutes}분 · {STATUS[b.status] ?? b.status}
                      {b.amount ? ` · ${b.amount.toLocaleString('ko-KR')}원` : ''}
                    </Text>
                    <Text style={styles.logWhen} selectable>
                      연락처 {b.contact || '없음'}
                      {b.note ? ` · 메모: ${b.note}` : ''}
                    </Text>
                  </View>
                ))
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>문의 {d.tickets.length}</Text>
              {d.tickets.length === 0 ? (
                <Text style={styles.small}>보낸 문의가 없어요.</Text>
              ) : (
                d.tickets.map((t) => (
                  <TicketCard
                    key={t.id}
                    t={t}
                    onDone={async (text) => {
                      await act(() => (text ? answerTicket(t.id, text) : closeTicket(t.id)), text ? '답장을 보냈어요.' : '문의를 닫았어요.');
                    }}
                  />
                ))
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>받은 신고 {d.reportsAgainst.length}</Text>
              <Text style={styles.small}>이 계정이 다른 사람을 신고한 횟수: {d.reportsMade}번</Text>
              {d.reportsAgainst.map((r) => (
                <View key={r.id} style={styles.logRow}>
                  <Text style={styles.rowVal}>
                    {REASON[r.reason] ?? r.reason} · {r.reviewed ? '확인함' : '새 신고'}
                  </Text>
                  <Text style={styles.logWhen}>{when(r.createdAt)}</Text>
                </View>
              ))}
            </View>

            {!u.admin && (
              <View style={[styles.section, styles.card, { borderColor: colors.dangerSoft }]}>
                <Text style={[styles.sectionTitle, { color: colors.danger, marginTop: 0 }]}>계정 삭제</Text>
                <Text style={styles.small}>계정, 백업된 연습 기록, 레슨 신청, 문의, 신고가 모두 지워지고 되돌릴 수 없어요. 학생 기기에 있는 기록은 그대로 남아요.</Text>
                <Text style={styles.label}>확인하려면 계정 ID “{u.username}”를 입력하세요</Text>
                <TextInput
                  value={confirmDelete}
                  onChangeText={setConfirmDelete}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder={u.username}
                  placeholderTextColor={colors.textLow}
                  accessibilityLabel="삭제할 계정 ID 입력"
                  style={styles.input}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || confirmDelete.trim().toLowerCase() !== u.username}
                  onPress={() =>
                    void (async () => {
                      setBusy(true);
                      try {
                        await deleteUser(u.id, confirmDelete);
                        navigation.goBack();
                      } catch (e) {
                        fail(e);
                        setBusy(false);
                      }
                    })()
                  }
                  style={[styles.action, styles.actionDanger, confirmDelete.trim().toLowerCase() !== u.username && { opacity: 0.4 }]}
                >
                  <Text style={[styles.actionText, { color: colors.danger }]}>계정 영구 삭제</Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, { fontSize: 22, lineHeight: 28 }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}
