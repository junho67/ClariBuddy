import React, { useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, ActivityIndicator, Platform } from 'react-native';
import { PlainText, Text, TextInput } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { MascotSays } from '../components/Mascot';
import { StaffNotation } from '../components/StaffNotation';
import { useFrameSize } from '../hooks/useFrameSize';
import { pickScore, type PickedScore } from '../scores/pickScore';
import { pickPdf, pickPhotos, readPages, type PickedPages } from '../scores/readPages';
import { ChunkyCard, IconBubble } from '../components/ui/game';
import type { IconName } from '../components/ui/Icon';
import { convertPart, defaultReading, RANGE_LABEL, type PitchReading } from '../scores/convert';
import { newScoreId } from '../scores/sections';
import { ScoreImportError } from '../scores/types';
import { useCapabilities } from '../online/capabilities';
import { saveScore } from '../storage/localStore';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ImportScore'>;

const PREVIEW_EVENTS = 16;

/**
 * Bring your own music: a MusicXML or MIDI file, or a photo or PDF of a
 * printed score, becomes a score the practice screen can teach, written for
 * B♭ clarinet and inside the fingering chart.
 *
 * Files are read on the device. Photos and PDFs go to the score reader
 * server, which asks Claude to transcribe them; those readings can be wrong
 * in places, so the screen says so and the score screen lets every note be fixed.
 */
export function ImportScoreScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const capabilities = useCapabilities();
  const { width } = useFrameSize();
  const [picked, setPicked] = useState<PickedScore | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** What is being waited on, for the spinner's caption. */
  const [busy, setBusy] = useState<'file' | 'reading' | null>(null);
  /** The picked score came from the AI reader rather than a notation file. */
  const [fromReader, setFromReader] = useState(false);
  const [partId, setPartId] = useState<string | null>(null);
  const [reading, setReading] = useState<PitchReading>('concert');
  const [title, setTitle] = useState('');
  const [pendingPages, setPendingPages] = useState<PickedPages | null>(null);
  const upload = async () => {
    if (!pendingPages) return;
    const pages = pendingPages;setPendingPages(null);setBusy('reading');setError(null);
    try { load(await readPages(pages), true); }
    catch(e) { fail(e, 'This score could not be read.'); }
    finally { setBusy(null); }
  };

  const part = picked?.score.parts.find((p) => p.id === partId) ?? picked?.score.parts[0];
  const converted = useMemo(() => (part ? convertPart(part, reading) : null), [part, reading]);

  const load = (result: PickedScore, viaReader: boolean) => {
    const first = result.score.parts[0];
    setPicked(result);
    setFromReader(viaReader);
    setPartId(first.id);
    setReading(defaultReading(first));
    setTitle(result.score.title ?? result.fileName.replace(/\.[^.]+$/, ''));
  };

  const fail = (e: unknown, fallback: string) =>
    setError(e instanceof ScoreImportError ? e.message : fallback);

  /** A photo or PDF: pick it, then wait for the reader. */
  const scan = async (pick: () => Promise<PickedPages | null>) => {
    setError(null);
    try {
      const pages = await pick();
      if (!pages) return;
      setPendingPages(pages);
    } catch (e) {
      fail(e, 'This score couldn’t be read.');
    } finally {
      setBusy(null);
    }
  };

  const choose = async () => {
    setBusy('file');
    setError(null);
    try {
      const result = await pickScore();
      if (!result) return;
      load(result, false);
    } catch (e) {
      fail(e, 'This file couldn’t be read.');
    } finally {
      setBusy(null);
    }
  };

  const startOver = () => {
    setPicked(null);
    setError(null);
  };

  const selectPart = (id: string) => {
    const p = picked?.score.parts.find((x) => x.id === id);
    if (!p) return;
    setPartId(id);
    setReading(defaultReading(p));
  };

  const save = async () => {
    if (!picked || !converted || !converted.noteCount) return;
    const id = newScoreId();
    await saveScore({
      id,
      title: title.trim() || 'My score',
      composer: picked.score.composer,
      tempo: picked.score.tempo,
      events: converted.events,
      sourceFile: picked.fileName,
      createdAt: new Date().toISOString(),
    });
    navigation.replace('MyScore', { scoreId: id });
  };

  const bars = converted?.events.length ? converted.events[converted.events.length - 1].bar - converted.events[0].bar + 1 : 0;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: space(32) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Add a score" onBack={() => navigation.goBack()} />
        {pendingPages && <View style={{ padding:20, gap:12 }} accessibilityViewIsModal>
          <PlainText style={{ fontSize: 20, fontWeight: '800' }}>Send this score to AI?</PlainText>
          <PlainText>Your selected photos or PDF will be uploaded through ClariBuddy to Anthropic PBC, a US provider, for transcription. Provider processing locations follow its data residency policies. Personal information visible on the pages will be sent too. Our server does not save the source files. Anthropic’s standard API policy generally deletes inputs and outputs within 30 days, with contractual, safety and legal exceptions. We do not promise zero provider retention. Upload only music you have permission to process. AI notes can be wrong.</PlainText>
          <Pressable onPress={() => navigation.navigate('Privacy')}><PlainText style={{ color: colors.accent, fontWeight: '700' }}>Read privacy policy and AI data details</PlainText></Pressable>
          <PrimaryButton label="Agree and send to Anthropic" onPress={() => void upload()} />
          <Pressable onPress={() => setPendingPages(null)}><PlainText style={{ color: colors.textMid, fontWeight: '700' }}>Cancel — keep on this device</PlainText></Pressable>
        </View>}


        {!picked && !pendingPages && busy !== 'reading' && (
          <>
            <MascotSays size={84} mood="point" message="Bring a song you love 🎼" />
            <View style={{ gap: space(3) }}>
              {capabilities.readerEnabled && Platform.OS !== 'web' && (
                <Source icon="camera" title="Take a photo" detail="One page of printed music" onPress={() => void scan(() => pickPhotos(true))} />
              )}
              {capabilities.readerEnabled && <Source icon="note" title="Choose photos" detail={`Up to 10 pages, in order`} onPress={() => void scan(() => pickPhotos(false))} />}
              {capabilities.readerEnabled && <Source icon="clef" title="Choose a PDF" detail="A printed or scanned score" onPress={() => void scan(pickPdf)} />}
              <Source
                icon="chart"
                title="MusicXML or MIDI file"
                detail="Most accurate · .musicxml .mxl .mid"
                onPress={() => void choose()}
                busy={busy === 'file'}
              />
            </View>
            <Text style={styles.hint}>
              {capabilities.readerEnabled?'Photos and PDFs are sent to Anthropic only after you agree. AI notes may need corrections. You can also import MusicXML or MIDI.':'Import a MusicXML or MIDI score from your notation app. File import runs on this device and does not require AI.'}
            </Text>
          </>
        )}

        {busy === 'reading' && (
          <View style={styles.reading}>
            <ActivityIndicator color={colors.accent} size="large" />
            <Text style={styles.cardTitle}>Reading your score…</Text>
            <Text style={styles.hint}>This can take up to a minute for a long piece.</Text>
          </View>
        )}

        {error && (
          <View style={[styles.card, styles.errorCard]}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {picked && part && converted && (
          <>
            {fromReader && (
              <View style={[styles.card, styles.noticeCard]}>
                <Text style={styles.noticeText}>
                  Read by AI from {picked.fileName}. Play it through with Listen after saving, and fix any note that
                  sounds wrong with Edit.
                </Text>
                <Pressable accessibilityRole="button" onPress={()=>navigation.navigate('Support',{topic:'ai'})}>
                  <PlainText style={{ color: colors.accent, fontWeight: '700' }}>Report a problem with this AI reading</PlainText>
                </Pressable>
              </View>
            )}
            <View style={{ gap: space(2) }}>
              <Text style={styles.label}>Title</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Score title"
                placeholderTextColor={colors.textLow}
                style={styles.input}
              />
              <Text style={styles.fileName} numberOfLines={1}>
                {picked.fileName}
              </Text>
            </View>

            {picked.score.parts.length > 1 && (
              <View style={{ gap: space(2) }}>
                <Text style={styles.label}>Which part is yours?</Text>
                <View style={styles.wrap}>
                  {picked.score.parts.map((p) => (
                    <Choice key={p.id} label={p.name} on={p.id === part.id} onPress={() => selectPart(p.id)} />
                  ))}
                </View>
              </View>
            )}

            <View style={{ gap: space(2) }}>
              <Text style={styles.label}>These notes are written for…</Text>
              <View style={styles.wrap}>
                <Choice label="Concert pitch (piano, flute, MIDI)" on={reading === 'concert'} onPress={() => setReading('concert')} />
                <Choice label="B♭ clarinet" on={reading === 'clarinet'} onPress={() => setReading('clarinet')} />
              </View>
              <Text style={styles.hint}>
                {reading === 'concert'
                  ? 'Moved up a whole step, so it sounds right on your B♭ clarinet.'
                  : 'Used exactly as printed.'}
              </Text>
            </View>

            <View style={styles.staff}>
              <StaffNotation
                notes={converted.events.slice(0, PREVIEW_EVENTS).map((e) => e.pitch)}
                beats={converted.events.slice(0, PREVIEW_EVENTS).map((e) => e.beats)}
                currentIndex={0}
                width={Math.min(width - space(8), 520)}
                playhead={false}
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.body}>
                {converted.noteCount} notes · {bars} bars
              </Text>
              {converted.octaveShift !== 0 && (
                <Text style={styles.hint}>
                  Moved {converted.octaveShift > 0 ? 'up' : 'down'} {Math.abs(converted.octaveShift)} octave
                  {Math.abs(converted.octaveShift) > 1 ? 's' : ''} to fit the clarinet.
                </Text>
              )}
              {converted.folded > 0 && (
                <Text style={[styles.hint, { color: colors.streak }]}>
                  {converted.folded} note{converted.folded > 1 ? 's were' : ' was'} outside {RANGE_LABEL} and moved by an
                  octave. You can fix any note after saving.
                </Text>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {picked && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
          <PrimaryButton label="Save score" onPress={() => void save()} disabled={!converted?.noteCount} />
          <PrimaryButton label="Start over" variant="ghost" onPress={startOver} />
        </View>
      )}
    </View>
  );
}

function Source({
  icon,
  title,
  detail,
  onPress,
  busy = false,
}: {
  icon: IconName;
  title: string;
  detail: string;
  onPress: () => void;
  busy?: boolean;
}) {
  return (
    <ChunkyCard onPress={busy ? undefined : onPress} style={styles.source}>
      <IconBubble icon={icon} color={colors.accent} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.sourceTitle}>{title}</Text>
        <Text style={styles.hint}>{detail}</Text>
      </View>
      {busy && <ActivityIndicator color={colors.textHi} />}
    </ChunkyCard>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, on && styles.choiceOn]}>
      <Text style={[styles.choiceText, on && styles.choiceTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(5) },
  card: { padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card, gap: space(2) },
  cardTitle: { fontFamily: DISPLAY, fontSize: 17, fontWeight: '800', color: colors.textHi },
  body: { fontSize: 15, lineHeight: 22, color: colors.textMid, fontWeight: '600' },
  errorCard: { backgroundColor: colors.dangerSoft },
  noticeCard: { backgroundColor: colors.accentSoft },
  noticeText: { fontSize: 14, lineHeight: 20, color: colors.accent, fontWeight: '700' },
  reading: { alignItems: 'center', gap: space(3), paddingVertical: space(16) },
  source: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  sourceTitle: { fontSize: 16, fontWeight: '800', color: colors.textHi },
  errorText: { fontSize: 15, lineHeight: 22, color: colors.danger, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '800', color: colors.textMid, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    height: 48,
    paddingHorizontal: space(3),
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.cardHi,
    color: colors.textHi,
    fontSize: 17,
    fontWeight: '700',
  },
  fileName: { fontSize: 12, color: colors.textLow, fontWeight: '600' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  choice: { paddingHorizontal: space(3.5), paddingVertical: space(2), borderRadius: radius.pill, backgroundColor: colors.card },
  choiceOn: { backgroundColor: colors.textHi },
  choiceText: { fontSize: 14, fontWeight: '700', color: colors.textMid },
  choiceTextOn: { color: colors.onAccent },
  hint: { fontSize: 13, lineHeight: 19, color: colors.textLow, fontWeight: '600' },
  staff: { alignItems: 'center', borderRadius: radius.xl, backgroundColor: colors.card, paddingVertical: space(2), overflow: 'hidden' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space(4), paddingTop: space(3), gap: space(2), backgroundColor: colors.bg },
});
