import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import type { KeyId } from '../data/fingerings';
import { colors } from '../theme/theme';

/**
 * Conventional clarinet fingering diagram: the instrument seen from the front,
 * thumb side folded out to the left. A filled shape means the hole is covered
 * or the key is pressed.
 */

const W = 132;
const H = 300;
const BODY_X = 58;
const BODY_W = 26;

interface Hole {
  id: KeyId;
  cx: number;
  cy: number;
  r: number;
}

interface KeyShape {
  id: KeyId;
  x: number;
  y: number;
  w: number;
  h: number;
}

const HOLES: Hole[] = [
  { id: 'T', cx: 34, cy: 74, r: 9 },
  { id: 'L1', cx: BODY_X + BODY_W / 2, cy: 66, r: 9.5 },
  { id: 'L2', cx: BODY_X + BODY_W / 2, cy: 94, r: 9.5 },
  { id: 'L3', cx: BODY_X + BODY_W / 2, cy: 122, r: 9.5 },
  { id: 'R1', cx: BODY_X + BODY_W / 2, cy: 178, r: 9.5 },
  { id: 'R2', cx: BODY_X + BODY_W / 2, cy: 206, r: 9.5 },
  { id: 'R3', cx: BODY_X + BODY_W / 2, cy: 234, r: 9.5 },
];

const KEYS: KeyShape[] = [
  // Register key, above the thumb hole.
  { id: 'REG', x: 24, y: 42, w: 20, h: 10 },
  // Throat A, a side key by the left index finger, and the G♯ key below it.
  { id: 'ThA', x: 90, y: 46, w: 20, h: 9 },
  { id: 'ThGs', x: 90, y: 58, w: 16, h: 8 },
  // Side E♭/B♭, worked by the side of the right index finger.
  { id: 'RS4', x: 92, y: 128, w: 14, h: 18 },
  // Left-hand little finger cluster.
  { id: 'LpE', x: 26, y: 146, w: 22, h: 9 },
  { id: 'LpF', x: 26, y: 158, w: 22, h: 9 },
  { id: 'LpFs', x: 26, y: 170, w: 22, h: 9 },
  { id: 'LpGs', x: 26, y: 182, w: 22, h: 9 },
  // Right-hand little finger cluster.
  { id: 'RpE', x: 92, y: 246, w: 22, h: 9 },
  { id: 'RpF', x: 92, y: 258, w: 22, h: 9 },
  { id: 'RpFs', x: 92, y: 270, w: 22, h: 9 },
  { id: 'RpGs', x: 92, y: 282, w: 22, h: 9 },
];

interface FingeringChartProps {
  activeKeys: KeyId[];
  /** Chart notation from the reference chart, drawn under the diagram. */
  caption?: string;
  /** Palette for the light game screens. */
  light?: boolean;
  style?: ViewStyle;
}

export function FingeringChart({ activeKeys, caption, light = false, style }: FingeringChartProps) {
  const on = new Set(activeKeys);
  const body = light ? '#FFFFFF' : colors.card;
  const line = light ? '#D7D4CE' : colors.line;
  const lineHi = light ? '#A9A5A0' : colors.lineHi;
  const label = light ? '#6B6873' : colors.textLow;

  return (
    <View style={[styles.wrap, style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
        {/* Instrument body */}
        <Rect
          x={BODY_X}
          y={26}
          width={BODY_W}
          height={252}
          rx={13}
          fill={body}
          stroke={line}
          strokeWidth={1.5}
        />
        {/* Joint break between the hands */}
        <Line
          x1={BODY_X - 3}
          y1={150}
          x2={BODY_X + BODY_W + 3}
          y2={150}
          stroke={lineHi}
          strokeWidth={2}
        />
        {/* Leader from the body to the thumb hole, which sits on the back */}
        <Line
          x1={43}
          y1={74}
          x2={BODY_X - 2}
          y2={74}
          stroke={lineHi}
          strokeWidth={1}
          strokeDasharray="3,3"
        />

        <G>
          {HOLES.map((hole) => {
            const active = on.has(hole.id);
            return (
              <Circle
                key={hole.id}
                cx={hole.cx}
                cy={hole.cy}
                r={hole.r}
                fill={active ? colors.accent : 'transparent'}
                stroke={active ? colors.accent : lineHi}
                strokeWidth={2}
              />
            );
          })}
        </G>

        <G>
          {KEYS.map((key) => {
            const active = on.has(key.id);
            return (
              <Rect
                key={key.id}
                x={key.x}
                y={key.y}
                width={key.w}
                height={key.h}
                rx={key.h / 2}
                fill={active ? colors.accent : 'transparent'}
                stroke={active ? colors.accent : lineHi}
                strokeWidth={1.6}
              />
            );
          })}
        </G>

        <SvgText x={100} y={42} fill={label} fontSize={8} fontWeight="700" textAnchor="middle">
          A
        </SvgText>
        <SvgText x={34} y={22} fill={label} fontSize={9} fontWeight="700" textAnchor="middle">
          BACK
        </SvgText>
        <SvgText x={BODY_X + BODY_W / 2} y={22} fill={label} fontSize={9} fontWeight="700" textAnchor="middle">
          FRONT
        </SvgText>
      </Svg>

      {caption ? (
        <View style={styles.caption}>
          <SvgCaption text={caption} />
        </View>
      ) : null}
    </View>
  );
}

/** Small monospaced-looking readout of the chart's own shorthand. */
function SvgCaption({ text }: { text: string }) {
  return (
    <Svg width="100%" height={18}>
      <SvgText
        x="50%"
        y={13}
        fill={colors.accent}
        fontSize={11}
        fontWeight="700"
        textAnchor="middle"
        letterSpacing={1.4}
      >
        {text}
      </SvgText>
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 108, aspectRatio: W / H, alignSelf: 'center' },
  caption: { marginTop: 4 },
});
