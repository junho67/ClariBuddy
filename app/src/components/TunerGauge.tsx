import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './ui/Text';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { colors, type } from '../theme/theme';

const CX = 150;
const CY = 148;
const R = 118;
/** Full-scale deflection of the meter, in cents either side of the target. */
const RANGE = 50;
/** Within this much of the target the note reads as in tune. */
const IN_TUNE_CENTS = 8;

const polar = (angleDeg: number, radius: number) => {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
};

/** Cents offset mapped onto the 180deg..360deg sweep of the dial. */
const centsToAngle = (cents: number) =>
  270 + (Math.max(-RANGE, Math.min(RANGE, cents)) / RANGE) * 90;

const arcPath = (fromDeg: number, toDeg: number, radius: number) => {
  const a = polar(fromDeg, radius);
  const b = polar(toDeg, radius);
  const large = Math.abs(toDeg - fromDeg) > 180 ? 1 : 0;
  const sweep = toDeg > fromDeg ? 1 : 0;
  return `M ${a.x} ${a.y} A ${radius} ${radius} 0 ${large} ${sweep} ${b.x} ${b.y}`;
};

interface TunerGaugeProps {
  /** Deviation from the target pitch; null when no note is being heard. */
  cents: number | null;
  noteName: string;
  /** Detected frequency, shown as a fine readout. */
  frequencyHz?: number | null;
  /** Shorter dial for screens that also carry a score and a 3D view. */
  compact?: boolean;
}

export function TunerGauge({ cents, noteName, frequencyHz, compact = false }: TunerGaugeProps) {
  // Smooth the needle in JS: pitch updates arrive in bursts and a raw value
  // makes the dial twitch.
  const [shown, setShown] = useState(0);
  const target = useRef(0);
  target.current = cents ?? 0;

  useEffect(() => {
    const t = setInterval(() => {
      setShown((prev) => prev + (target.current - prev) * 0.25);
    }, 33);
    return () => clearInterval(t);
  }, []);

  const live = cents !== null;
  const inTune = live && Math.abs(cents) <= IN_TUNE_CENTS;
  const angle = centsToAngle(shown);
  const needle = polar(angle, R);
  const needleInner = polar(angle, R - 26);
  const accent = inTune ? colors.mint : colors.accent;

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <Svg width="100%" height="100%" viewBox="0 0 300 175">
        {/* Dial track */}
        <Path d={arcPath(180, 360, R)} stroke={colors.line} strokeWidth={2} fill="none" />

        {/* Deviation from centre */}
        {live && (
          <Path
            d={arcPath(Math.min(270, angle), Math.max(270, angle), R)}
            stroke={accent}
            strokeWidth={5}
            strokeLinecap="round"
            fill="none"
          />
        )}

        {/* Ticks every 10 cents, emphasised at the extremes and centre */}
        <G>
          {Array.from({ length: 11 }).map((_, i) => {
            const c = -RANGE + i * 10;
            const a = centsToAngle(c);
            const major = c % 25 === 0;
            const p1 = polar(a, R - (major ? 16 : 9));
            const p2 = polar(a, R - 2);
            return (
              <Line
                key={i}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={c === 0 ? colors.textHi : colors.lineHi}
                strokeWidth={c === 0 ? 3 : 1.5}
              />
            );
          })}
        </G>

        <SvgText x={CX - R + 6} y={CY - 10} fill={colors.textLow} fontSize={12} fontWeight="700">
          -50
        </SvgText>
        <SvgText x={CX + R - 6} y={CY - 10} fill={colors.textLow} fontSize={12} fontWeight="700" textAnchor="end">
          +50
        </SvgText>

        {/* Needle */}
        {live && (
          <>
            <Line
              x1={needleInner.x}
              y1={needleInner.y}
              x2={needle.x}
              y2={needle.y}
              stroke={accent}
              strokeWidth={4}
              strokeLinecap="round"
            />
            <Circle cx={needle.x} cy={needle.y} r={7} fill={accent} />
          </>
        )}
        <Circle cx={CX} cy={CY} r={5} fill={colors.lineHi} />
      </Svg>

      <View style={[styles.readout, compact && styles.readoutCompact]} pointerEvents="none">
        <Text style={[styles.note, compact && styles.noteCompact]}>{noteName}</Text>
        <Text style={[styles.status, { color: live ? accent : colors.textLow }]}>
          {!live ? 'Listening…' : inTune ? 'In tune' : cents! < 0 ? 'A little flat' : 'A little sharp'}
        </Text>
        <Text style={styles.hz}>
          {frequencyHz ? `${frequencyHz.toFixed(1)} Hz` : '— Hz'}
          {live ? `  ·  ${cents! > 0 ? '+' : ''}${cents!.toFixed(0)}¢` : ''}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', aspectRatio: 300 / 175, maxHeight: 210 },
  wrapCompact: { maxHeight: 148 },
  readout: {
    position: 'absolute',
    left: 0,
    right: 0,
    // Sits inside the arc rather than under it, so it never fights the scale.
    top: '40%',
    alignItems: 'center',
  },
  readoutCompact: { top: '36%' },
  note: { ...type.numeral, fontSize: 40, lineHeight: 44 },
  noteCompact: { fontSize: 32, lineHeight: 36 },
  status: { ...type.label, marginTop: 2, fontSize: 14 },
  hz: { ...type.micro, marginTop: 4, letterSpacing: 0.6 },
});
