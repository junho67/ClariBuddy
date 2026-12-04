import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from './ui/Text';
import Svg, { Circle, G, Ellipse, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme/theme';

/**
 * Treble-clef staff for the practice screen.
 *
 * The staff scrolls under a fixed playhead rather than moving a cursor along
 * it, which keeps the note you are playing in the same place on screen and
 * makes the motion continuous for long songs.
 *
 * Drag sideways to look ahead (or back) through the rest of the score; a
 * button then appears to glide back to the note being played. The score keeps
 * following the player underneath, so going back lands on wherever they are
 * now, not where they were when they started looking.
 */

const LINE_GAP = 13;
const STAFF_H = LINE_GAP * 4;
const TOP = 46;
/** y of the bottom staff line, which is written E4. */
const BASE_Y = TOP + STAFF_H;
const NOTE_SPACING = 74;
/** With rhythm shown, longer notes get more room (but never less than a quarter's worth). */
const spacingFor = (beats: number) => 44 + 26 * Math.min(beats, 2);
const LEAD_IN = 96;
/** Where the playhead sits, as a fraction of the visible width. */
const PLAYHEAD_AT = 0.34;

const LETTERS = 'CDEFGAB';

/** Diatonic steps above written E4, which is the bottom line of the staff. */
function diatonicStep(note: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(note);
  if (!m) return 0;
  const letter = LETTERS.indexOf(m[1]);
  const octave = parseInt(m[3], 10);
  return (octave - 4) * 7 + (letter - LETTERS.indexOf('E'));
}

function accidentalOf(note: string): '♯' | '♭' | null {
  if (note.includes('#')) return '♯';
  if (note.includes('b') && note.length > 2) return '♭';
  return null;
}

const yForStep = (step: number) => BASE_Y - (step * LINE_GAP) / 2;

export type Articulation = 'staccato' | 'accent' | 'tenuto';
export type Dynamic = 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff';

/**
 * Expression marks on one note. Slurs and hairpins are spans: one starts on a
 * note and runs to the next note marked as its end (or the next start).
 */
export interface NoteMark {
  art?: Articulation;
  dyn?: Dynamic;
  slur?: 'start' | 'end';
  hairpin?: 'cresc' | 'dim' | 'end';
}

/** Dynamics are set in an italic serif, the way printed music shows them. */
const DYN_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' });

/** Pairs each span start with the next end after it. */
function spans<K extends 'slur' | 'hairpin'>(marks: (NoteMark | undefined)[] | undefined, key: K) {
  const out: Array<{ from: number; to: number; kind: NonNullable<NoteMark[K]> }> = [];
  if (!marks) return out;
  let open: { from: number; kind: NonNullable<NoteMark[K]> } | null = null;
  marks.forEach((m, i) => {
    const v = m?.[key];
    if (!v) return;
    if (v === 'end') {
      if (open) out.push({ from: open.from, to: i, kind: open.kind });
      open = null;
    } else {
      // A new start closes any open span here, so a crescendo can turn
      // straight into a diminuendo on the same note.
      if (open) out.push({ from: open.from, to: i, kind: open.kind });
      open = { from: i, kind: v as NonNullable<NoteMark[K]> };
    }
  });
  return out;
}

interface StaffNotationProps {
  /** Written pitches; null is a rest. */
  notes: (string | null)[];
  /**
   * Lengths in quarter-note beats, one per note. When given, notes are drawn
   * with real rhythm (hollow, flagged, dotted) and rests appear; without it
   * every note is a plain quarter, as the beginner course uses.
   */
  beats?: number[];
  currentIndex: number;
  /** Visible width of the staff viewport. */
  width: number;
  height?: number;
  /** Palette for the light game screens. */
  light?: boolean;
  /**
   * Plain sheet music: black notes on white paper, nothing tinted to match
   * the app. Turned on in Settings for anyone who finds the dark staff hard
   * to read.
   */
  plain?: boolean;
  /** Zero-based bar of each note; when given, bar lines are drawn. */
  bars?: number[];
  /** Articulation, slurs and dynamics, one entry per note. */
  marks?: (NoteMark | undefined)[];
  /** Hide the note-name row, so a quiz cannot give away its answer. */
  hideNames?: boolean;
  /** The moving cursor belongs to a practice run, not to a preview. */
  playhead?: boolean;
  /**
   * How much the staff is scaled up on screen (ScoreFullscreen draws it
   * enlarged), so a drag moves it exactly with the finger.
   */
  gestureScale?: number;
  style?: ViewStyle;
}

export function StaffNotation({
  notes,
  beats,
  currentIndex,
  width,
  height = 168,
  light = false,
  plain = false,
  bars,
  marks,
  hideNames = false,
  playhead = true,
  gestureScale = 1,
  style,
}: StaffNotationProps) {
  const inkHi = plain ? '#000000' : light ? '#141218' : colors.textHi;
  const inkLow = plain ? '#8A8A8A' : light ? '#8B8780' : colors.textMid;
  // The dark staff used to be drawn at 8% white, which is nearly invisible.
  const rule = plain ? '#000000' : light ? '#B9B5AE' : 'rgba(255,255,255,0.34)';
  const ruleHi = plain ? '#000000' : light ? '#8B8780' : 'rgba(255,255,255,0.5)';
  /** The note being played. On white paper yellow would vanish, so it is blue there. */
  const now = plain ? '#0B5FD8' : colors.accent;
  const nowSoft = plain ? 'rgba(11,95,216,0.12)' : colors.accentSoft;
  const playheadX = width * PLAYHEAD_AT;

  const noteX = useMemo(() => {
    let x = LEAD_IN;
    return notes.map((_, i) => {
      const at = x;
      x += beats ? spacingFor(beats[i] ?? 1) : NOTE_SPACING;
      return at;
    });
  }, [notes, beats]);
  const contentW = (noteX[noteX.length - 1] ?? LEAD_IN) + 120;

  /**
   * Vertical fit. The staff sits at a fixed height, which leaves room for a
   * couple of ledger lines; the clarinet's low E and F (and its top notes)
   * reach well past that, and in a short panel they fell off the edge. When
   * the notes on show do not fit, the drawing is moved, and if need be shrunk,
   * until they do. Anything that already fits is drawn exactly as before.
   */
  const fit = useMemo(() => {
    const steps = notes.filter((n): n is string => n !== null).map(diatonicStep);
    const hasMarks = !!marks?.some(Boolean);
    // Articulations and slurs sit just past the noteheads; leave them room.
    const lo = Math.min(0, ...steps) - (hasMarks ? 3 : 0);
    const hi = Math.max(8, ...steps) + (hasMarks ? 3 : 0);
    const hasDyn = !!marks?.some((m) => m?.dyn || m?.hairpin);
    // Dynamics go in a row under the staff, and the note names drop below them.
    const dynY = Math.max(BASE_Y + 34, yForStep(lo) + 20);
    const nameY = Math.max(BASE_Y + 52, yForStep(lo) + 24, hasDyn ? dynY + 22 : 0);
    const top = Math.min(TOP - 26, yForStep(hi) - 12);
    const bottom = hideNames ? Math.max(TOP + STAFF_H + 34, yForStep(lo) + 12) : nameY + 6;
    // How far down the playhead band reaches: the lowest notehead.
    const lowY = yForStep(lo) + 10;
    const bottomAll = hasDyn ? Math.max(bottom, dynY + 8) : bottom;
    if (top >= 0 && bottomAll <= height) return { scale: 1, viewY: 0, viewH: height, nameY, lowY, dynY };
    const span = bottomAll - top;
    const scale = Math.min(1, height / span);
    const viewH = height / scale;
    return { scale, viewY: top - (viewH - span) / 2, viewH, nameY, lowY, dynY };
  }, [notes, height, hideNames, marks]);

  const slurs = useMemo(() => spans(marks, 'slur'), [marks]);
  const hairpins = useMemo(() => spans(marks, 'hairpin'), [marks]);
  /** Drawing units to on-screen pixels, vertically. */
  const sy = (y: number) => (y - fit.viewY) * fit.scale;

  const shift = useRef(new Animated.Value(0)).current;
  /** How far the learner has dragged away from the playhead position. */
  const drag = useRef(new Animated.Value(0)).current;
  const dragNow = useRef(0);
  const base = useRef(0);
  const [browsing, setBrowsing] = useState(false);

  // Where the staff sits with the current note under the playhead.
  base.current = -(noteX[currentIndex] ?? 0) * fit.scale + playheadX;
  const fullW = contentW * fit.scale;
  // The drag handler is made once (rebuilding it mid-gesture drops the drag),
  // so everything it reads that changes lives in this ref.
  const geo = useRef({ width, fullW, playheadX, gestureScale, browsing });
  geo.current = { width, fullW, playheadX, gestureScale, browsing };
  /** Keep the dragged staff on screen: from its first note to its last. */
  const clampDrag = (d: number) => {
    const g = geo.current;
    const minTotal = Math.min(g.playheadX, g.width - g.fullW);
    const maxTotal = g.playheadX;
    return Math.max(minTotal, Math.min(maxTotal, base.current + d)) - base.current;
  };

  const backToNote = () => {
    Animated.spring(drag, { toValue: 0, friction: 9, tension: 60, useNativeDriver: true }).start();
    dragNow.current = 0;
    setBrowsing(false);
  };

  // A new piece of music starts back at its current note.
  useEffect(() => {
    drag.setValue(0);
    dragNow.current = 0;
    setBrowsing(false);
  }, [notes, drag]);

  const pan = useMemo(() => {
    let start = 0;
    return PanResponder.create({
      // Only sideways drags; vertical ones are left to the page's scroll.
      // Capture, so a drag starting on a note or name still moves the staff.
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        drag.stopAnimation();
        start = dragNow.current;
      },
      onPanResponderMove: (_, g) => {
        const d = clampDrag(start + g.dx / geo.current.gestureScale);
        dragNow.current = d;
        drag.setValue(d);
        if (Math.abs(d) > 24 !== geo.current.browsing) setBrowsing(Math.abs(d) > 24);
      },
      onPanResponderRelease: () => setBrowsing(Math.abs(dragNow.current) > 24),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const target = base.current;
    Animated.timing(shift, {
      toValue: target,
      duration: 420,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [currentIndex, noteX, playheadX, shift, fit.scale]);

  return (
    <View style={[styles.wrap, { width, height }, plain && styles.paper, style]} {...pan.panHandlers}>
      <Animated.View style={{ transform: [{ translateX: Animated.add(shift, drag) }] }}>
        <Svg
          width={contentW * fit.scale}
          height={height}
          viewBox={`0 ${fit.viewY} ${contentW} ${fit.viewH}`}
        >
          {/* Staff */}
          {[0, 1, 2, 3, 4].map((i) => (
            <Line
              key={i}
              x1={0}
              y1={TOP + i * LINE_GAP}
              x2={contentW}
              y2={TOP + i * LINE_GAP}
              stroke={rule}
              strokeWidth={1.2}
            />
          ))}

          {/* Clef */}
          <SvgText
            x={30}
            y={BASE_Y + 6}
            fill={plain ? '#000000' : light ? '#3A3630' : colors.textHi}
            fontSize={64}
            textAnchor="middle"
          >
            𝄞
          </SvgText>

          {/* Bar lines, halfway between the last note of one bar and the first of the next. */}
          {bars?.map((b, i) =>
            i > 0 && b !== bars[i - 1] ? (
              <Line
                key={`bar-${i}`}
                x1={(noteX[i - 1] + noteX[i]) / 2 + 6}
                y1={TOP}
                x2={(noteX[i - 1] + noteX[i]) / 2 + 6}
                y2={TOP + STAFF_H}
                stroke={rule}
                strokeWidth={1.2}
              />
            ) : null
          )}

          {notes.map((note, i) => {
            const x = noteX[i];
            const done = i < currentIndex;
            const active = i === currentIndex;
            const fill = active && playhead ? now : done && playhead ? inkLow : inkHi;
            const len = beats?.[i] ?? 1;
            const dotted = beats ? [3, 1.5, 0.75, 0.375].includes(len) : false;
            const base = dotted ? len / 1.5 : len;

            if (note === null) {
              return <Rest key={`r-${i}`} x={x} beats={base} dotted={dotted} fill={fill} />;
            }

            const step = diatonicStep(note);
            const y = yForStep(step);
            const stemUp = step < 4;
            const acc = accidentalOf(note);
            const hollow = base >= 2;
            const stem = base < 4;
            const flags = base <= 0.25 ? 2 : base <= 0.5 ? 1 : 0;
            const stemX = stemUp ? x + 6.8 : x - 6.8;
            const stemEnd = stemUp ? y - 40 : y + 40;

            // Ledger lines below the staff (down to the note) and above it.
            const ledgers: number[] = [];
            for (let s = -2; s >= step - (step % 2 === 0 ? 0 : 1); s -= 2) ledgers.push(s);
            for (let s = 10; s <= step; s += 2) ledgers.push(s);

            return (
              <G key={`${note}-${i}`}>
                {ledgers.map((s) => (
                  <Line
                    key={s}
                    x1={x - 13}
                    y1={yForStep(s)}
                    x2={x + 13}
                    y2={yForStep(s)}
                    stroke={active && playhead ? now : ruleHi}
                    strokeWidth={1.2}
                  />
                ))}

                {acc && (
                  <SvgText x={x - 20} y={y + 5} fill={fill} fontSize={19} fontWeight="600" textAnchor="middle">
                    {acc}
                  </SvgText>
                )}

                <Ellipse
                  cx={x}
                  cy={y}
                  rx={7.4}
                  ry={5.4}
                  fill={hollow ? 'transparent' : fill}
                  stroke={fill}
                  strokeWidth={hollow ? 2 : 0}
                  transform={`rotate(-18 ${x} ${y})`}
                />
                {stem && <Line x1={stemX} y1={y} x2={stemX} y2={stemEnd} stroke={fill} strokeWidth={2} />}
                {Array.from({ length: flags }).map((_, k) => {
                  const fy = stemEnd + (stemUp ? k * 9 : -k * 9);
                  const d = stemUp
                    ? `M ${stemX} ${fy} q 10 8 8 22`
                    : `M ${stemX} ${fy} q 10 -8 8 -22`;
                  return <Path key={k} d={d} stroke={fill} strokeWidth={2.4} fill="none" strokeLinecap="round" />;
                })}
                {dotted && <Circle cx={x + 13} cy={step % 2 === 0 ? y - 4 : y} r={2.4} fill={fill} />}
                {marks?.[i]?.art && <ArticulationMark kind={marks[i]!.art!} x={x} y={y} step={step} below={stemUp} fill={fill} />}

                {!hideNames && !plain && (
                  <SvgText
                    x={x}
                    y={fit.nameY}
                    fill={active ? now : inkLow}
                    fontSize={12}
                    fontWeight={active ? '800' : '600'}
                    textAnchor="middle"
                  >
                    {note}
                  </SvgText>
                )}
              </G>
            );
          })}

          {/* Slurs: on the notehead side, or over the stems when they point both ways. */}
          {slurs.map(({ from, to }) => {
            const idx = Array.from({ length: to - from + 1 }, (_, k) => from + k).filter((k) => notes[k] !== null);
            if (idx.length < 2) return null;
            const st = idx.map((k) => diatonicStep(notes[k] as string));
            const allUp = st.every((v) => v < 4);
            const allDown = st.every((v) => v >= 4);
            const x1 = noteX[from] + 2;
            const x2 = noteX[to] - 2;
            let y0: number;
            let bend: number;
            if (allUp) {
              y0 = Math.max(...st.map(yForStep)) + 11;
              bend = 12;
            } else if (allDown) {
              y0 = Math.min(...st.map(yForStep)) - 11;
              bend = -12;
            } else {
              y0 = Math.min(...st.map((v) => yForStep(v) - 40)) - 6;
              bend = -10;
            }
            const done = to < currentIndex;
            const c = done && playhead ? inkLow : inkHi;
            const mx = (x1 + x2) / 2;
            // Two curves make a slur that is thick in the middle and thin at the tips.
            const d = `M ${x1} ${y0} Q ${mx} ${y0 + bend * 1.6} ${x2} ${y0} Q ${mx} ${y0 + bend * 1.3} ${x1} ${y0} Z`;
            return <Path key={`slur-${from}`} d={d} fill={c} stroke={c} strokeWidth={0.6} />;
          })}

          {/* Hairpins, in the dynamics row. */}
          {hairpins.map(({ from, to, kind }) => {
            const x1 = noteX[from] + (marks?.[from]?.dyn ? 16 : -4);
            const x2 = noteX[to] - (marks?.[to]?.dyn ? 16 : -4);
            if (x2 - x1 < 12) return null;
            const yc = fit.dynY - 4;
            const open = 6;
            const c = to < currentIndex && playhead ? inkLow : inkHi;
            const d =
              kind === 'cresc'
                ? `M ${x2} ${yc - open} L ${x1} ${yc} L ${x2} ${yc + open}`
                : `M ${x1} ${yc - open} L ${x2} ${yc} L ${x1} ${yc + open}`;
            return <Path key={`hp-${from}`} d={d} stroke={c} strokeWidth={1.6} fill="none" strokeLinejoin="round" />;
          })}

          {/* Dynamic letters under the staff. */}
          {marks?.map((m, i) =>
            m?.dyn ? (
              <SvgText
                key={`dyn-${i}`}
                x={noteX[i]}
                y={fit.dynY}
                fill={i === currentIndex && playhead ? now : i < currentIndex && playhead ? inkLow : inkHi}
                fontSize={17}
                fontWeight="700"
                fontStyle="italic"
                fontFamily={DYN_FONT}
                textAnchor="middle"
              >
                {m.dyn}
              </SvgText>
            ) : null
          )}
        </Svg>
      </Animated.View>

      {/* Playhead stays put; the staff slides beneath it. */}
      {playhead && !hideNames && (
      <View style={[styles.playhead, { left: playheadX - 18, opacity: browsing ? 0.25 : 1 }]} pointerEvents="none">
        <Svg width={36} height={height}>
          <Rect
            x={0}
            y={sy(TOP - 24)}
            width={36}
            height={sy(Math.max(TOP + STAFF_H + 34, fit.lowY)) - sy(TOP - 24)}
            rx={18}
            fill={nowSoft}
          />
          <Line
            x1={18}
            y1={sy(TOP - 22)}
            x2={18}
            y2={sy(Math.max(TOP + STAFF_H + 30, fit.lowY - 4))}
            stroke={now}
            strokeWidth={2}
          />
        </Svg>
      </View>
      )}

      {browsing && (
        <Pressable onPress={backToNote} hitSlop={8} style={[styles.back, light && styles.backLight]} accessibilityLabel="Back to current note">
          <Text style={[styles.backText, light && styles.backTextLight]}>
            {playhead ? '↩ Back to current note' : '↩ Back to start'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', justifyContent: 'center' },
  paper: { backgroundColor: '#FFFFFF' },
  back: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    backgroundColor: colors.accent,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  backLight: { backgroundColor: '#141218' },
  backText: { fontSize: 12, fontWeight: '800', color: colors.onAccent },
  backTextLight: { color: '#fff' },
  playhead: { position: 'absolute', top: 0, bottom: 0 },
});

/** Rest symbols, drawn rather than set in a font so every platform shows them. */
function Rest({ x, beats, dotted, fill }: { x: number; beats: number; dotted: boolean; fill: string }) {
  const mid = TOP + LINE_GAP * 2;
  return (
    <G>
      {beats >= 4 ? (
        // Whole rest hangs from the fourth line.
        <Rect x={x - 7} y={TOP + LINE_GAP} width={14} height={6} fill={fill} />
      ) : beats >= 2 ? (
        // Half rest sits on the middle line.
        <Rect x={x - 7} y={mid - 6} width={14} height={6} fill={fill} />
      ) : beats >= 1 ? (
        // Quarter rest: the zig-zag.
        <Path
          d={`M ${x - 3} ${mid - 16} l 6 8 l -6 6 l 6 8 q -8 -3 -4 6`}
          stroke={fill}
          strokeWidth={2.4}
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : (
        // Eighth / sixteenth rest: a slanted stem with one or two blobs.
        <G>
          <Line x1={x + 4} y1={mid - 8} x2={x - 2} y2={mid + 12} stroke={fill} strokeWidth={2} />
          <Circle cx={x - 2} cy={mid - 7} r={3} fill={fill} />
          {beats <= 0.25 && <Circle cx={x - 4} cy={mid + 1} r={3} fill={fill} />}
        </G>
      )}
      {dotted && <Circle cx={x + 11} cy={mid - 4} r={2.4} fill={fill} />}
    </G>
  );
}

/**
 * Staccato, accent or tenuto, on the notehead side (away from the stem).
 * On a line the mark would sit on the line itself, so it moves into the next space.
 */
function ArticulationMark({ kind, x, y, step, below, fill }: { kind: Articulation; x: number; y: number; step: number; below: boolean; fill: string }) {
  const dir = below ? 1 : -1;
  let my = y + dir * 12;
  // Inside the staff, keep the mark off the lines.
  const inStaff = my > TOP - 2 && my < BASE_Y + 2;
  if (inStaff && step % 2 === 0) my += dir * 2;
  if (kind === 'staccato') return <Circle cx={x} cy={my} r={2.4} fill={fill} />;
  if (kind === 'tenuto') return <Line x1={x - 6} y1={my} x2={x + 6} y2={my} stroke={fill} strokeWidth={2.2} strokeLinecap="round" />;
  // Accent: a wide ">" a little further out.
  const ay = my + dir * 2;
  return (
    <Path
      d={`M ${x - 7} ${ay - 4} L ${x + 7} ${ay} L ${x - 7} ${ay + 4}`}
      stroke={fill}
      strokeWidth={1.8}
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}
