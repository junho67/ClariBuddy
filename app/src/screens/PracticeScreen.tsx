import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, LayoutChangeEvent } from 'react-native';
import { useFrameSize } from '../hooks/useFrameSize';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { FINGERING_BY_NOTE, writtenMidiToSoundingFrequencyHz } from '../data/fingerings';
import { findLesson, ALL_LESSONS } from '../data/courses';
import { SONG_BY_ID } from '../data/library';
import { TUNE_BY_ID, tuneEvents } from '../data/catalog';
import { DRILL_BY_ID } from '../data/drills';
import { CHECKPOINT_BY_ID, levelDone, nextLevel } from '../data/curriculum';
import { PIECE_BY_ID, stepsOf, stepEvents, stepKey, type ScoreEvent } from '../data/repertoire';
import { usePitchDetection } from '../audio/usePitchDetection';
import { isPitchMatch } from '../audio/pitchMatch';
import { loadLocalState, markSeen, recordAttempt, recordSongResult, setLevel } from '../storage/localStore';
import { Mascot, refreshHazelOutfit } from '../components/Mascot';
import { setPresenceStatus } from '../online/presence';
import { unitsCompleted } from '../components/hazel/outfit';
import { TourAnchor } from '../components/tour/TourAnchor';
import { dropTour, startTour } from '../components/tour/tourStore';
import { PRACTICE_TOUR, PRACTICE_TOUR_KEY, wantsTour } from '../components/tour/tours';
import { unlockDiff } from '../data/unlocks';
import { Clarinet3D } from '../components/Clarinet3D';
import { FingerCam } from '../components/FingerCam';
import { loadCalibration, saveCalibration } from '../vision/calibrationStore';
import {
  describeWrong,
  emptyCalibration,
  FINGERS,
  gradedCount,
  learnFromPlay,
  type Calibration,
  type FingerReading,
  type FramePair,
} from '../vision/fingerModel';
import { StaffNotation, type NoteMark } from '../components/StaffNotation';
import { ScoreFullscreen } from '../components/ScoreFullscreen';
import { FingeringChart } from '../components/FingeringChart';
import { TunerGauge } from '../components/TunerGauge';
import { GlassPanel } from '../components/ui/GlassPanel';
import { Icon } from '../components/ui/Icon';
import { colors, radius, space, type, SERIF } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Practice'>;

// Once a note matches, ignore further pitch events briefly — otherwise the
// same sustained breath re-triggers a match against the *next* note's target
// before the player has consciously moved on.
const ADVANCE_LOCK_MS = 600;
/** A detected pitch stops being shown on the dial after this long. */
const SIGNAL_TIMEOUT_MS = 700;

/**
 * With the finger camera on, a matching pitch only counts if the camera saw the
 * right fingering this recently. Readings arrive every frame, so anything older
 * means the hands left the frame.
 */
const FINGER_FRESH_MS = 500;

/**
 * Learning from play (see learnFromPlay): when the mic hears the right note,
 * the camera frames from just before are labelled with that note's fingering.
 * Only the last moment counts, so fingers still moving into place don't.
 */
const LEARN_WINDOW_MS = 300;
/** At most this often, so a long held note doesn't refit every pitch reading. */
const LEARN_EVERY_MS = 250;
/** Camera frames kept for that. */
const FRAME_BUFFER_MS = 1500;
/** Learned changes are written to storage this often, and when leaving. */
const SAVE_EVERY_MS = 5000;
/** Fingers the camera can grade at best (the thumb, hidden behind the instrument, isn't one). */
const GRADABLE_FINGERS = FINGERS.length;


/** Distance from the target pitch, in cents. */
const centsBetween = (heardHz: number, targetHz: number) =>
  1200 * Math.log2(heardHz / targetHz);

export function PracticeScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useFrameSize();
  const landscape = winW > winH;
  /**
   * A run comes from one of four places — a course lesson, a bank drill, a
   * unit checkpoint or a library song — and they all reduce to the same thing:
   * a title and a list of notes to play.
   */
  const lesson = useMemo((): {
    id: string;
    title: string;
    subtitle: string;
    notes: string[];
    /** Full score with rhythm and rests, for concert pieces. */
    events?: ScoreEvent[];
    /** Articulation, slurs and dynamics, one per note (drills only). */
    marks?: (NoteMark | undefined)[];
  } => {
    const { lessonId, songId, drillId, checkpointId, pieceId, stepId, imported } = route.params;
    if (imported) {
      return {
        id: imported.key,
        title: imported.title,
        subtitle: imported.subtitle,
        notes: imported.events.flatMap((e) => (e.pitch ? [e.pitch] : [])),
        events: imported.events,
      };
    }
    if (pieceId) {
      const piece = PIECE_BY_ID[pieceId];
      const step = piece && stepsOf(piece).find((s) => s.id === stepId);
      if (piece && step) {
        const events = stepEvents(piece, step);
        return {
          id: stepKey(piece.id, step.id),
          title: `${piece.title} · ${step.title}`,
          subtitle: piece.composer,
          notes: events.flatMap((e) => (e.pitch ? [e.pitch] : [])),
          events,
        };
      }
    }
    if (songId && TUNE_BY_ID[songId]) {
      // A catalog tune: real rhythm, and bars for the bar lines.
      const tune = TUNE_BY_ID[songId];
      const events = tuneEvents(tune.id);
      return { id: tune.id, title: tune.title, subtitle: tune.by, notes: events.flatMap((e) => (e.pitch ? [e.pitch] : [])), events };
    }
    if (songId) {
      const song = SONG_BY_ID[songId];
      if (song) {
        return { id: song.id, title: song.title, subtitle: song.origin, notes: song.notes };
      }
    }
    if (drillId) {
      const drill = DRILL_BY_ID[drillId];
      if (drill) {
        return { id: drill.id, title: drill.title, subtitle: drill.prompt, notes: drill.notes, marks: drill.marks };
      }
    }
    if (checkpointId) {
      const cp = CHECKPOINT_BY_ID[checkpointId];
      if (cp) {
        return { id: cp.id, title: cp.title, subtitle: cp.summary, notes: cp.notes };
      }
    }
    const found = lessonId ? findLesson(lessonId) : undefined;
    return found ?? ALL_LESSONS[0];
  }, [route.params]);

  const [index, setIndex] = useState(0);
  const [isWrong, setIsWrong] = useState(false);
  const [micError, setMicError] = useState(false);
  const [heardHz, setHeardHz] = useState<number | null>(null);
  const [staffWidth, setStaffWidth] = useState(0);
  // The 3D hand shows the grip, not the exact key — the chart and the lit
  // ring do that — so it stays off until the learner asks for it.
  const [showHands, setShowHands] = useState(true);
  /** Score only: the staff full screen, for a phone turned sideways. */
  const [scoreOnly, setScoreOnly] = useState(false);
  // Where the floating panels sit over the full-screen instrument, so the
  // camera can keep every key in the gap between them.
  const [screenH, setScreenH] = useState(0);
  const [topBarBottom, setTopBarBottom] = useState(0);
  const [deckTop, setDeckTop] = useState(0);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const [showTour, setShowTour] = useState(false);
  useEffect(() => {
    if (!showTour) return;
    startTour('practice', PRACTICE_TOUR, () => void markSeen(PRACTICE_TOUR_KEY));
    return () => dropTour('practice');
  }, [showTour]);

  // Show up in the practice room as playing this.
  useEffect(() => {
    setPresenceStatus('practicing', lesson.title);
    return () => setPresenceStatus('lobby');
  }, [lesson.title]);
  const [plainScore, setPlainScoreOn] = useState(false);
  useEffect(() => {
    void loadLocalState().then((st) => {
      setShowTour(wantsTour(st, PRACTICE_TOUR_KEY));
      setPlainScoreOn(!!st.plainScore);
    });
  }, []);
  // Finger camera: grades the hands alongside the pitch.
  const [camOn, setCamOn] = useState(false);
  const [calibration, setCalibration] = useState<Calibration | null>(null);
  const [fingerHint, setFingerHint] = useState<string | null>(null);
  const readingRef = useRef<{ at: number; reading: FingerReading } | null>(null);
  /** Fingering mistakes are counted once per note, not once per frame. */
  const fingerMissIndexRef = useRef(-1);

  const startTimeRef = useRef(Date.now());
  const lockUntilRef = useRef(0);
  const indexRef = useRef(0);
  const mistakeCountRef = useRef(0);
  const lastSignalRef = useRef(0);
  indexRef.current = index;

  const currentNote = lesson.notes[index];

  // With a real score, the staff shows rests and rhythm too; map the note
  // being played to its place among all events.
  const staffNotes = lesson.events ? lesson.events.map((e) => e.pitch) : lesson.notes;
  const staffBeats = lesson.events?.map((e) => e.beats);
  const staffBars = lesson.events?.map((e) => e.bar);
  const staffMarks = lesson.events ? undefined : lesson.marks;
  const pitchedAt = useMemo(
    () => (lesson.events ? lesson.events.flatMap((e, i) => (e.pitch ? [i] : [])) : null),
    [lesson.events]
  );
  const staffIndex = pitchedAt ? pitchedAt[index] ?? pitchedAt[pitchedAt.length - 1] : index;
  const currentFingering = FINGERING_BY_NOTE[currentNote];
  const targetHz = writtenMidiToSoundingFrequencyHz(currentFingering.writtenMidi);

  // What the camera has learned while playing, kept in step for the pitch
  // callback and written back to storage now and then.
  const calRef = useRef<Calibration | null>(null);
  calRef.current = calibration;
  const calDirtyRef = useRef(false);
  const framesRef = useRef<{ at: number; frame: FramePair }[]>([]);
  const learnedAtRef = useRef(0);

  const saveLearned = useCallback(() => {
    if (!calDirtyRef.current || !calRef.current) return;
    calDirtyRef.current = false;
    void saveCalibration(calRef.current);
  }, []);

  // Coming back from calibration should pick up the new one. Without a saved
  // one, keep whatever has been learned this session.
  useFocusEffect(
    useCallback(() => {
      void loadCalibration().then((saved) => setCalibration((prev) => saved ?? prev));
      return saveLearned;
    }, [saveLearned])
  );

  useEffect(() => {
    const t = setInterval(saveLearned, SAVE_EVERY_MS);
    return () => clearInterval(t);
  }, [saveLearned]);

  const onFrame = useCallback((frame: FramePair) => {
    const now = Date.now();
    const buf = framesRef.current;
    buf.push({ at: now, frame });
    while (buf.length && now - buf[0].at > FRAME_BUFFER_MS) buf.shift();
  }, []);

  /** The right note is sounding: learn the fingering from the last moment of frames. */
  const learnFingering = (keys: typeof currentFingering.keys) => {
    const cal = calRef.current;
    const now = Date.now();
    if (!cal || !camOnRef.current || now - learnedAtRef.current < LEARN_EVERY_MS) return;
    const since = Math.max(learnedAtRef.current, now - LEARN_WINDOW_MS);
    learnedAtRef.current = now;
    const frames = framesRef.current.filter((f) => f.at > since).map((f) => f.frame);
    if (frames.length < 3) return;
    const next = learnFromPlay(cal, frames, keys);
    if (next === cal) return;
    calRef.current = next;
    calDirtyRef.current = true;
    setCalibration(next);
  };

  const camOnRef = useRef(camOn);
  camOnRef.current = camOn;
  // The camera is hidden behind the score-only view, so it can't hold notes back there.
  const fingerGrading = camOn && calibration !== null && !scoreOnly;
  const fingerGradingRef = useRef(fingerGrading);
  fingerGradingRef.current = fingerGrading;

  const toggleCam = () => {
    if (camOn) {
      setCamOn(false);
      setFingerHint(null);
      readingRef.current = null;
      return;
    }
    // No calibration needed to start: the camera learns the player's hands
    // from the notes they play, grading each finger once it knows it.
    if (!calibration) setCalibration(emptyCalibration());
    setCamOn(true);
  };

  const keysRef = useRef(currentFingering.keys);
  keysRef.current = currentFingering.keys;
  const onReading = useCallback((reading: FingerReading) => {
    readingRef.current = { at: Date.now(), reading };
    const hint = describeWrong(reading, keysRef.current);
    setFingerHint((prev) => (prev === hint ? prev : hint));
  }, []);

  /** Whether the camera currently agrees with the score. */
  const fingeringConfirmed = () => {
    if (!fingerGradingRef.current) return true;
    const r = readingRef.current;
    return !!r && Date.now() - r.at < FINGER_FRESH_MS && r.reading.overall === 'match';
  };

  const { start, stop } = usePitchDetection(({ frequencyHz }) => {
    setHeardHz(frequencyHz);
    lastSignalRef.current = Date.now();

    if (Date.now() < lockUntilRef.current) return;

    // The right note means the right fingering, near enough: teach the camera.
    if (isPitchMatch(frequencyHz, targetHz)) learnFingering(keysRef.current);

    if (isPitchMatch(frequencyHz, targetHz) && !fingeringConfirmed()) {
      // Right note, but the camera doesn't see the fingering the score asks
      // for — an alternate or half-covered hole. Hold here until both agree.
      if (fingerMissIndexRef.current !== indexRef.current) {
        fingerMissIndexRef.current = indexRef.current;
        mistakeCountRef.current += 1;
      }
      setIsWrong(true);
      return;
    }

    if (isPitchMatch(frequencyHz, targetHz)) {
      lockUntilRef.current = Date.now() + ADVANCE_LOCK_MS;
      setIsWrong(false);
      const nextIndex = indexRef.current + 1;

      if (nextIndex >= lesson.notes.length) {
        void stop();
        const elapsedMs = Date.now() - startTimeRef.current;
        // Every run is logged against its own id; the accuracy tables and the
        // planner both read this and nothing else. The unlock diff is taken
        // around that write, so the result screen can announce exactly what
        // this run opened rather than what is open in general.
        void (async () => {
          const beforeState = await loadLocalState();
          const before = beforeState.attempts;
          const after = (await recordAttempt(lesson.id, { mistakes: mistakeCountRef.current }))
            .attempts;
          // Finishing the last step of a level's course moves the learner up a level.
          const level = beforeState.level ?? 'beginner';
          const up = nextLevel(level);
          const newLevel = up && !levelDone(level, before) && levelDone(level, after) ? up : undefined;
          if (newLevel) await setLevel(newLevel);
          // Stars for an imported score come from playing it straight through.
          const imported = route.params.imported;
          if (route.params.songId || (imported && imported.key === imported.scoreId)) {
            await recordSongResult(lesson.id, {
              mistakeCount: mistakeCountRef.current,
              elapsedMs,
            });
          }
          const opened = unlockDiff(before, after);
          const unitsBefore = unitsCompleted({ attempts: before });
          const unitsAfter = unitsCompleted({ attempts: after });
          void refreshHazelOutfit();
          navigation.replace('Result', {
            lessonId: lesson.id,
            correctCount: lesson.notes.length,
            totalCount: lesson.notes.length,
            mistakeCount: mistakeCountRef.current,
            elapsedMs,
            newNotes: opened.notes,
            newSongs: opened.songs.map((s) => s.id),
            newOutfit: unitsAfter > unitsBefore ? unitsAfter - 1 : undefined,
            newLevel,
            pieceId: route.params.pieceId,
            stepId: route.params.stepId,
            scoreId: route.params.imported?.scoreId,
            scoreSection: route.params.imported?.section,
          });
        })();
        return;
      }
      setIndex(nextIndex);
    } else {
      mistakeCountRef.current += 1;
      setIsWrong(true);
    }
  });

  useEffect(() => {
    startTimeRef.current = Date.now();
    mistakeCountRef.current = 0;
    fingerMissIndexRef.current = -1;
    setIndex(0);
    setIsWrong(false);
    setMicError(false);
    start().catch(() => setMicError(true));
    return () => {
      void stop();
    };
    // Re-run only when the lesson itself changes, not on every index update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);

  // Drop the needle back to idle when the player stops blowing.
  useEffect(() => {
    const t = setInterval(() => {
      if (heardHz !== null && Date.now() - lastSignalRef.current > SIGNAL_TIMEOUT_MS) {
        setHeardHz(null);
      }
    }, 200);
    return () => clearInterval(t);
  }, [heardHz]);

  const cents = heardHz !== null ? centsBetween(heardHz, targetHz) : null;

  /** What the finger camera wants the player to know, if it is on. */
  const graded = calibration ? gradedCount(calibration) : 0;
  /** A finger the camera sees wrong: shown like a wrong note. Learning progress isn't. */
  const camWarn = camOn ? fingerHint : null;
  const camHint = !camOn
    ? null
    : fingerHint ?? (graded < GRADABLE_FINGERS ? `📷 Learning your hands · ${graded}/${GRADABLE_FINGERS}` : null);

  /** The camera beside the instrument: same fingering, two views. */
  const camPanel = (
    <View style={styles.camCol}>
      <FingerCam
        style={styles.camView}
        targetKeys={currentFingering.keys}
        calibration={calibration}
        onReading={onReading}
        onFrame={onFrame}
      />
      <Pressable
        onPress={() => navigation.navigate('FingerCalibration')}
        hitSlop={8}
        style={styles.camChip}
      >
        <Text style={styles.camChipText}>{graded > 0 ? 'Recalibrate' : 'Set up'}</Text>
      </Pressable>
    </View>
  );

  if (scoreOnly) {
    return (
      <ScoreFullscreen
        title={lesson.title}
        step={`${index + 1} / ${lesson.notes.length}`}
        noteLabel={currentFingering.label}
        notes={staffNotes}
        beats={staffBeats}
        bars={staffBars}
        marks={staffMarks}
        plain={plainScore}
        currentIndex={staffIndex}
        wrong={isWrong}
        hint={micError ? 'No mic 🎤' : isWrong ? 'Almost! 👆' : `Play ${currentFingering.label}!`}
        onClose={() => setScoreOnly(false)}
      />
    );
  }

  // ---- landscape: the score gets the room, the fingering sits beside it ----
  if (landscape) {
    const railW = 64;
    const panelW = 230;
    const staffW = Math.max(240, winW - railW - panelW - insets.left - insets.right - 24);

    return (
      <View style={[styles.lContainer, { paddingLeft: insets.left, paddingRight: insets.right }]}>
        <View style={styles.rail}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={10} style={styles.railBtn}>
            <Text style={styles.railClose}>✕</Text>
          </Pressable>
          <Pressable onPress={() => setIndex(0)} hitSlop={10} style={styles.railBtn}>
            <Icon name="chevron" size={16} color={colors.paperDim} />
          </Pressable>
          <Pressable onPress={() => setShowHands((v) => !v)} hitSlop={10} style={styles.railBtn}>
            <Icon name="hand" size={17} color={showHands ? colors.brass : colors.paperDim} />
          </Pressable>
          <Pressable onPress={toggleCam} hitSlop={10} style={styles.railBtn}>
            <Icon name="camera" size={18} color={camOn ? colors.brass : colors.paperDim} />
          </Pressable>
          <Pressable onPress={() => setScoreOnly(true)} hitSlop={10} style={styles.railBtn} accessibilityLabel="Score only">
            <Icon name="clef" size={18} color={colors.paperDim} />
          </Pressable>
        </View>

        <View style={styles.lMain}>
          <View style={styles.lStaff}>
            <StaffNotation notes={staffNotes} beats={staffBeats} bars={staffBars} marks={staffMarks} plain={plainScore} currentIndex={staffIndex} width={staffW} height={150} />
          </View>
          <View style={styles.lStage}>
            <Clarinet3D
              style={styles.lGl}
              framing="keys"
              activeKeys={currentFingering.keys}
              autoRotate={false}
              showHands={showHands}
              interactive
            />
            {camOn && camPanel}
          </View>
        </View>

        <View style={styles.lPanel}>
          <Text style={styles.lStep}>
            {index + 1} / {lesson.notes.length}
          </Text>
          <Text style={styles.lNote}>{currentFingering.label}</Text>
          <Text style={styles.lNotation}>{currentFingering.notation}</Text>
          <FingeringChart activeKeys={currentFingering.keys} />
          <Text style={[styles.lHint, (isWrong || !!camWarn) && styles.hintWrong]} numberOfLines={3}>
            {micError
              ? 'No mic 🎤'
              : camHint
                ? camHint
                : isWrong
                ? 'Almost! 👆'
                : `Play ${currentFingering.label}!`}
          </Text>
        </View>
      </View>
    );
  }

  const onStaffLayout = (e: LayoutChangeEvent) => setStaffWidth(e.nativeEvent.layout.width);

  return (
    <View style={styles.container} onLayout={(e) => setScreenH(e.nativeEvent.layout.height)}>
      {/* The instrument is the backdrop; everything else floats on glass. */}
      {!camOn && (
        <>
          <Clarinet3D
            style={styles.bg}
            framing="keys"
            viewInsets={{
              top: topBarBottom,
              bottom: screenH > 0 && deckTop > 0 ? screenH - deckTop : 0,
            }}
            activeKeys={currentFingering.keys}
            autoRotate={false}
            showHands={showHands}
            interactive
          />
          <View style={styles.scrim} pointerEvents="none" />
        </>
      )}

      <View
        style={[styles.top, { paddingTop: insets.top + space(2) }]}
        onLayout={(e) => setTopBarBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
      >
        <GlassPanel radius={20} style={styles.topBar} contentStyle={styles.topBarRow}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.topBtn}>
            <Text style={styles.topBtnIcon}>‹</Text>
          </Pressable>
          <View style={styles.topMid}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {lesson.title}
            </Text>
            <Text style={styles.topMeta}>
              {index + 1} / {lesson.notes.length}
            </Text>
          </View>
          <TourAnchor id="practice.hands">
            <Pressable
              onPress={() => setShowHands((v) => !v)}
              hitSlop={12}
              style={[styles.topBtn, showHands && styles.topBtnOn]}
            >
              <Icon name="hand" size={17} color={showHands ? colors.brass : colors.paperDim} />
            </Pressable>
          </TourAnchor>
          <TourAnchor id="practice.camera">
            <Pressable
              onPress={toggleCam}
              hitSlop={12}
              style={[styles.topBtn, styles.topBtnGap, camOn && styles.topBtnOn]}
            >
              <Icon name="camera" size={18} color={camOn ? colors.brass : colors.paperDim} />
            </Pressable>
          </TourAnchor>
          <Pressable
            onPress={() => setScoreOnly(true)}
            hitSlop={12}
            style={[styles.topBtn, styles.topBtnGap]}
            accessibilityLabel="Score only"
          >
            <Icon name="clef" size={18} color={colors.paperDim} />
          </Pressable>
        </GlassPanel>
      </View>

      {camOn ? (
        <View style={styles.camStage}>
          <Clarinet3D
            style={styles.stageGl}
            framing="keys"
            activeKeys={currentFingering.keys}
            autoRotate={false}
            showHands={showHands}
            interactive
          />
          {camPanel}
        </View>
      ) : (
        <View style={styles.spacer} pointerEvents="box-none" />
      )}

      <View
        style={[styles.deck, { paddingBottom: insets.bottom + space(3) }]}
        onLayout={(e) => setDeckTop(e.nativeEvent.layout.y)}
      >
        <TourAnchor id="practice.staff">
        <GlassPanel radius={22} style={styles.staffPanel} contentStyle={styles.staffInner}>
          <View onLayout={onStaffLayout} style={styles.staffFill}>
            {staffWidth > 0 && (
              <StaffNotation
                notes={staffNotes}
                beats={staffBeats}
                bars={staffBars}
                marks={staffMarks}
                plain={plainScore}
                currentIndex={staffIndex}
                width={staffWidth}
                height={136}
              />
            )}
          </View>
        </GlassPanel>
        </TourAnchor>

        <GlassPanel radius={22} style={winH >= 800 ? styles.playPanelTall : styles.playPanel} contentStyle={styles.playInner}>
          <TourAnchor id="practice.tuner" style={styles.playLeft}>
            <Text style={styles.noteName}>{currentFingering.label}</Text>
            <Text style={styles.notation}>{currentFingering.notation}</Text>
            <TunerGauge cents={cents} noteName="" frequencyHz={heardHz} compact />
          </TourAnchor>
          <TourAnchor id="practice.fingers" style={styles.chartCol}>
            <FingeringChart activeKeys={currentFingering.keys} style={styles.chartFit} />
          </TourAnchor>
        </GlassPanel>

        {/* Hazel coaches from the corner. */}
        <View style={styles.coach}>
          <Mascot size={58} mood={micError || isWrong || camWarn ? 'oops' : heardHz !== null ? 'play' : 'idle'} key={`${index}-${isWrong}`} />
          <View style={[styles.coachBubble, (isWrong || !!camWarn || micError) && styles.coachBubbleWrong]}>
            <Text style={[styles.hint, (isWrong || !!camWarn) && styles.hintWrong]} numberOfLines={2}>
              {micError
                ? "Can't hear you 🎤"
                : camHint
                  ? camHint
                  : isWrong
                    ? 'Almost! Check fingers 👆'
                    : `Play ${currentFingering.label}!`}
            </Text>
          </View>
        </View>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.ink },
  bg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '52%',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },

  top: { paddingHorizontal: space(4) },
  topBar: { height: 56 },
  topBarRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(2) },
  topBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  topBtnOn: { backgroundColor: 'rgba(255,210,63,0.18)' },
  topBtnGap: { marginLeft: space(2) },
  topBtnIcon: { color: colors.paper, fontSize: 24, fontWeight: '600', marginTop: -3 },
  topMid: { flex: 1, alignItems: 'center' },
  topTitle: { fontFamily: SERIF, fontSize: 16, fontWeight: '700', color: colors.paper },
  topMeta: { fontSize: 11, fontWeight: '600', color: colors.paperDim, marginTop: 1 },

  spacer: { flex: 1 },

  // --- finger camera beside the instrument ---
  camStage: {
    flex: 1,
    flexDirection: 'row',
    gap: space(2),
    paddingHorizontal: space(4),
    paddingVertical: space(3),
  },
  stageGl: { flex: 1 },
  camCol: { flex: 1, borderRadius: radius.lg, overflow: 'hidden' },
  camView: { flex: 1 },
  camChip: {
    position: 'absolute',
    top: space(2),
    right: space(2),
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
    borderRadius: radius.pill,
    backgroundColor: colors.scrim,
  },
  camChipText: { ...type.micro, color: colors.paper },

  deck: { paddingHorizontal: space(4), gap: space(3) },
  staffPanel: { height: 152 },
  staffInner: { justifyContent: 'center' },
  staffFill: { flex: 1, justifyContent: 'center' },

  playPanel: { height: 210 },
  /** On a tall phone the chart gets room to be read at arm's length. */
  playPanelTall: { height: 252 },
  playInner: { flexDirection: 'row', padding: space(3), gap: space(3) },
  chartFit: { width: undefined, height: '100%' },
  playLeft: { flex: 1, justifyContent: 'flex-start' },
  noteName: { fontFamily: SERIF, fontSize: 34, fontWeight: '700', color: colors.paper },
  notation: { fontSize: 11, fontWeight: '700', color: colors.brass, letterSpacing: 1.2, marginTop: 2 },
  chartCol: { alignItems: 'center', justifyContent: 'center' },

  // --- landscape lesson mode ---
  lContainer: { flex: 1, flexDirection: 'row', backgroundColor: colors.ink },
  rail: { width: 64, alignItems: 'center', paddingTop: space(3), gap: space(3) },
  railBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  railClose: { color: colors.paper, fontSize: 15, fontWeight: '700' },
  lMain: { flex: 1, paddingTop: space(2) },
  lStaff: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  lStage: { flex: 1, flexDirection: 'row', gap: space(2), marginTop: space(2) },
  lGl: { flex: 1 },
  lPanel: {
    width: 230,
    paddingHorizontal: space(4),
    paddingTop: space(3),
    borderLeftWidth: 1,
    borderLeftColor: colors.hair,
    alignItems: 'center',
  },
  lStep: { ...type.micro, color: colors.paperDim, letterSpacing: 1.6 },
  lNote: { fontFamily: SERIF, fontSize: 34, fontWeight: '700', color: colors.paper, marginTop: space(1) },
  lNotation: { fontSize: 12, fontWeight: '700', color: colors.brass, letterSpacing: 1.2, marginBottom: space(3) },
  lHint: { fontSize: 12, color: colors.paperDim, textAlign: 'center', marginTop: space(3) },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(4),
    paddingBottom: space(1),
  },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backIcon: { color: colors.textHi, fontSize: 30, fontWeight: '600', marginTop: -4 },
  headerCenter: { alignItems: 'center' },
  headerTitle: { ...type.section, fontSize: 16 },
  headerMeta: { ...type.micro, marginTop: 2 },

  staff: {
    height: 152,
    marginHorizontal: space(3),
    borderRadius: radius.lg,
    backgroundColor: colors.bgRaise,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },

  stage: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: space(3),
    paddingTop: space(3),
    gap: space(3),
  },
  glWrap: { flex: 1, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.bgRaise },
  gl: { flex: 1 },
  handChip: {
    position: 'absolute',
    top: space(2),
    left: space(2),
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.scrim,
  },
  handChipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipPressed: { opacity: 0.8 },
  handChipText: { ...type.micro, letterSpacing: 0.4 },
  handChipTextOn: { color: colors.accent },
  dragHint: {
    ...type.micro,
    textAlign: 'center',
    paddingBottom: space(2),
    letterSpacing: 0.4,
  },
  chartWrap: {
    width: 132,
    borderRadius: radius.lg,
    backgroundColor: colors.bgRaise,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: space(3),
    paddingHorizontal: space(2),
    alignItems: 'center',
  },
  chartLabel: { ...type.micro, marginBottom: space(2) },

  footer: { paddingTop: space(1), paddingHorizontal: space(4) },
  coach: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  coachBubble: {
    flex: 1,
    paddingHorizontal: space(3),
    paddingVertical: space(2.5),
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.cardTop,
  },
  coachBubbleWrong: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  hint: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
    color: colors.textHi,
  },
  hintWrong: { color: colors.danger, fontWeight: '700' },
});
