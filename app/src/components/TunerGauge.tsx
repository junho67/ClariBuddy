import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './ui/Text';
import Svg, { ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { colors, FONT_FILES, type } from '../theme/theme';
import { IN_TUNE_CENTS } from '../audio/tuning';

/** Drawing box, in SVG units. The water tank fills it. */
const W = 300;
const H = 175;
const RADIUS = 18;
/** The target line sits in the middle: sharp fills above it, flat sinks below. */
const MID = H / 2;
/** How far the surface may travel from the line before it pins at full scale. */
const TRAVEL = MID - 20;
/** Full-scale deflection, in cents either side of the target. */
const RANGE = 50;

const GREEN = colors.mint;
const RED = colors.danger;
const LABEL_FONT = FONT_FILES.body[700];
const IDLE = '#3A4150';

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Blend two #rrggbb colours; t = 0 gives a, 1 gives b. */
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [hex(a), hex(b)];
  const out = x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0'));
  return `#${out.join('')}`;
};

/** The water's surface across the tank, as a closed shape down to the floor. */
function waterPath(level: number, amp: number, phase: number, freq: number) {
  let d = `M 0 ${H} L 0 ${level}`;
  for (let x = 0; x <= W; x += 6) {
    const y = level + amp * Math.sin(x * freq + phase) + amp * 0.45 * Math.sin(x * freq * 2.3 - phase * 1.7);
    d += ` L ${x} ${y.toFixed(2)}`;
  }
  return `${d} L ${W} ${H} Z`;
}

interface TunerGaugeProps {
  /** Deviation from the target pitch; null when no note is being heard. */
  cents: number | null;
  noteName: string;
  /** Detected frequency, shown as a fine readout. */
  frequencyHz?: number | null;
  /** Shorter tank for screens that also carry a score and a 3D view. */
  compact?: boolean;
}

/**
 * A water tank tuner. The line across the middle is the target note: play
 * sharp and the water rises above it, flat and it sinks below. The water
 * sloshes on its way and ripples while it is off, then settles and turns
 * green when the note is in tune; red while it is not.
 */
export function TunerGauge({ cents, noteName, frequencyHz, compact = false }: TunerGaugeProps) {
  const live = cents !== null;
  const inTune = live && Math.abs(cents) <= IN_TUNE_CENTS;

  const input = useRef({ cents: 0, live: false, inTune: false });
  input.current = { cents: cents ?? 0, live, inTune };

  // Spring physics in one frame loop, so the surface overshoots and sloshes
  // like water instead of sliding to a stop.
  const sim = useRef({ offset: 0, vel: 0, phase: 0, energy: 0, green: 0, wet: 0 });
  const [, setFrame] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = Date.now();
    const step = () => {
      const now = Date.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sim.current;
      const { cents: c, live: on, inTune: ok } = input.current;
      const target = on ? (Math.max(-RANGE, Math.min(RANGE, c)) / RANGE) * TRAVEL : 0;
      s.vel += (target - s.offset) * 90 * dt;
      s.vel *= Math.pow(0.04, dt);
      s.offset += s.vel * dt;
      // Ripples: a little always, more while it moves and while it is off.
      const want = !on ? 1.2 : ok ? 2.2 : 3 + Math.min(1, Math.abs(c) / RANGE) * 5;
      s.energy += (want + Math.min(6, Math.abs(s.vel) * 0.05) - s.energy) * Math.min(1, dt * 4);
      s.phase += dt * (on ? (ok ? 2.2 : 4.2) : 1.4);
      s.green += ((ok ? 1 : 0) - s.green) * Math.min(1, dt * 6);
      s.wet += ((on ? 1 : 0) - s.wet) * Math.min(1, dt * 5);
      setFrame((f) => (f + 1) % 1e6);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const s = sim.current;
  // Up is sharp, so a positive offset lifts the water.
  const level = MID - s.offset;
  const tint = mix(mix(IDLE, RED, s.wet), GREEN, s.green);
  // Rounded, without the minus on a reading that rounds to zero.
  const shown = live ? Math.round(cents!) || 0 : 0;
  const status = !live ? 'Listening…' : inTune ? 'In tune' : cents! < 0 ? 'Flat · play higher' : 'Sharp · play lower';

  return (
    <View
      style={[styles.wrap, compact && styles.wrapCompact]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${noteName ? `${noteName}. ` : ''}${status}`}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <Defs>
          <ClipPath id="tank">
            <Rect x={0} y={0} width={W} height={H} rx={RADIUS} />
          </ClipPath>
          <LinearGradient id="water" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={tint} stopOpacity={0.95} />
            <Stop offset="1" stopColor={tint} stopOpacity={0.35} />
          </LinearGradient>
        </Defs>

        <Rect x={0} y={0} width={W} height={H} rx={RADIUS} fill={colors.cardHi} />
        <G clipPath="url(#tank)">
          {/* Back wave, fainter and out of step, gives the water depth. */}
          <Path d={waterPath(level - 3, s.energy * 0.8, -s.phase * 0.8 + 1.7, 0.028)} fill={tint} opacity={0.3} />
          <Path d={waterPath(level, s.energy, s.phase, 0.022)} fill="url(#water)" />
        </G>

        {/* The target: the line the water should rest on. */}
        <Line x1={10} y1={MID} x2={W - 10} y2={MID} stroke={colors.textHi} strokeWidth={2} strokeDasharray="7 6" opacity={0.85} />
        <SvgText x={W - 12} y={MID - 6} fill={colors.textHi} fontSize={10} fontFamily={LABEL_FONT} textAnchor="end" opacity={0.8}>
          0
        </SvgText>
        <SvgText x={12} y={20} fill={colors.textHi} fontSize={11} fontFamily={LABEL_FONT} opacity={0.7}>
          ♯ SHARP
        </SvgText>
        <SvgText x={12} y={H - 10} fill={colors.textHi} fontSize={11} fontFamily={LABEL_FONT} opacity={0.7}>
          ♭ FLAT
        </SvgText>
        <Rect x={1} y={1} width={W - 2} height={H - 2} rx={RADIUS - 1} fill="none" stroke={inTune ? GREEN : colors.lineHi} strokeWidth={inTune ? 2.5 : 1.5} />
      </Svg>

      <View style={styles.readout} pointerEvents="none">
        <View style={styles.pill}>
          {!!noteName && <Text style={[styles.note, compact && styles.noteCompact]}>{noteName}</Text>}
          <Text style={[styles.status, { color: !live ? colors.textLow : inTune ? GREEN : RED }]}>{status}</Text>
          <Text style={styles.hz}>
            {frequencyHz ? `${frequencyHz.toFixed(1)} Hz` : '— Hz'}
            {live ? `  ·  ${shown > 0 ? '+' : ''}${shown}¢` : ''}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', aspectRatio: W / H, maxHeight: 210 },
  wrapCompact: { maxHeight: 148 },
  readout: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  pill: {
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(10,11,14,0.8)',
  },
  note: { ...type.numeral, fontSize: 34, lineHeight: 38 },
  noteCompact: { fontSize: 28, lineHeight: 32 },
  status: { ...type.label, fontSize: 14 },
  hz: { ...type.micro, marginTop: 2, letterSpacing: 0.6 },
});
