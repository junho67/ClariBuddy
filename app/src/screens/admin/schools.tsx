import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { PlainText as Text, TextInput } from '../../components/ui/Text';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { addSchool, getSchools, removeSchool, type AdminSchool } from '../../online/admin';
import { searchSchools } from '../../data/schools';
import { colors, space } from '../../theme/theme';
import { ConfirmButton, styles } from './kit';

type Say = (text: string) => void;
type OnError = (e: unknown) => void;

/**
 * Partner schools: a school's name and the end of its students' email
 * addresses. A student whose school email ends that way can verify in the
 * app and gets Plus and 1:1 lessons free. Removing a school ends that at once.
 *
 * The name should be the one in the app's school list, so that picking the
 * school in onboarding offers the email check; the name field suggests it.
 */
export function Schools({ onError, say }: { onError: OnError; say: Say }) {
  const [schools, setSchools] = useState<AdminSchool[] | null>(null);
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = async () => {
    try {
      setSchools(await getSchools());
    } catch (e) {
      onError(e);
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Names from the app's list, so the school matches what students pick.
  const suggestions = useMemo(() => {
    const q = name.trim();
    if (q.length < 2) return [];
    const hits = searchSchools(q, 4);
    return hits.some((s) => s.name === q) ? [] : hits;
  }, [name]);

  const submit = async () => {
    const d = domain.trim().toLowerCase().replace(/^@/, '');
    if (name.trim().length < 2) return setProblem('학교 이름을 적어 주세요.');
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return setProblem('이메일 @ 뒤 부분을 적어 주세요. 예: school.org');
    setProblem(null);
    setBusy(true);
    try {
      await addSchool(name.trim(), d);
      say(`${name.trim()} 추가했어요. @${d} 메일로 인증할 수 있어요.`);
      setName('');
      setDomain('');
      await load();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space(4) }}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>제휴 학교 추가</Text>
        <Text style={styles.small}>
          이 도메인으로 끝나는 학교 이메일로 인증한 학생은 Plus와 1:1 레슨이 무료예요. 학생이 고르는 목록의 이름과 같게 적어야 처음 실행 화면에서 인증이 나와요.
        </Text>
        <Text style={styles.label}>학교 이름</Text>
        <TextInput value={name} onChangeText={setName} placeholder="예: Seoul Foreign School" placeholderTextColor={colors.textLow} maxLength={80} style={styles.input} />
        {suggestions.length > 0 && (
          <View style={{ gap: space(1.5) }}>
            {suggestions.map((s) => (
              <Pressable key={s.id} accessibilityRole="button" onPress={() => setName(s.name)} style={[styles.action, { alignSelf: 'flex-start' }]}>
                <Text style={styles.actionText} numberOfLines={1}>
                  {s.name}
                  {s.ko ? ` · ${s.ko}` : ''}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <Text style={styles.label}>이메일 도메인 (@ 뒤)</Text>
        <TextInput
          value={domain}
          onChangeText={setDomain}
          placeholder="예: sfs.or.kr"
          placeholderTextColor={colors.textLow}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={120}
          style={styles.input}
        />
        {problem && <Text style={styles.error}>{problem}</Text>}
        <PrimaryButton label="추가하기" loading={busy} onPress={() => void submit()} />
      </View>

      {schools === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: space(4) }} />
      ) : schools.length === 0 ? (
        <Text style={styles.empty}>제휴 학교가 없어요.</Text>
      ) : (
        schools.map((s) => (
          <View key={s.domain} style={[styles.card, styles.blockRow]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.when}>{s.school}</Text>
              <Text style={styles.small}>
                @{s.domain} · 인증한 학생 {s.verified}명
              </Text>
            </View>
            {/* A narrow button, so the school and domain keep the row's width. */}
            <View style={{ width: 128, flexDirection: 'row', marginLeft: space(3) }}>
              <ConfirmButton
                label="빼기"
                armedLabel="한 번 더 눌러요"
                onConfirm={async () => {
                  try {
                    await removeSchool(s.domain);
                    say(`${s.school}(@${s.domain})를 뺐어요. 이 학교 인증은 바로 효력이 없어져요.`);
                    await load();
                  } catch (e) {
                    onError(e);
                  }
                }}
              />
            </View>
          </View>
        ))
      )}
    </View>
  );
}
