import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { KeyId } from '../data/fingerings';
import { colors } from '../theme/theme';

/**
 * The fingering chart, drawn as the instrument itself.
 *
 * It is the same view as the 3D clarinet: seen from the front, mouthpiece up,
 * black body and silver keywork, with every key where it sits on the real
 * thing. So the player's left-hand little-finger keys are on the right of the
 * drawing and the right-hand side keys and little-finger keys on the left,
 * exactly as they appear when the 3D model faces you. The thumb hole and the
 * register key are on the back, so they are drawn beside the body, joined to
 * it by a dotted line.
 *
 * A key to press is solid yellow with a soft ring round it; everything else
 * is quiet silver.
 */

const W = 132;
/** The drawing runs 0-300; the view is cropped to the keyed part, with a little of the mouthpiece and bell at each end. */
const TOP = 16;
const H = 266;
const CX = 66;

const SILVER = '#C9CDD6';
const SILVER_DIM = '#565A64';
const KEY_REST = '#2B2E36';
const WOOD = '#111014';

interface Hole {
  id: KeyId;
  cy: number;
}

/** The six finger holes down the front. */
const HOLES: Hole[] = [
  { id: 'L1', cy: 80 },
  { id: 'L2', cy: 102 },
  { id: 'L3', cy: 124 },
  { id: 'R1', cy: 178 },
  { id: 'R2', cy: 200 },
  { id: 'R3', cy: 222 },
];
const HOLE_R = 7.6;

interface Lever {
  id: KeyId | null;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, about the lever's centre. */
  tilt?: number;
}

/**
 * Keys that are pressed rather than covered. `id: null` is a key the app has
 * no fingering for (the three upper trill keys): it is drawn so the instrument
 * looks right, and never lights.
 */
const LEVERS: Lever[] = [
  // Throat A, on top above the first finger, and G♯ beside it.
  { id: 'ThA', x: 60.5, y: 54, w: 11, h: 15 },
  { id: 'ThGs', x: 74, y: 57, w: 9, h: 14, tilt: 14 },
  // The four side keys under the right index finger; the lowest is the one fingerings use.
  { id: null, x: 43, y: 104, w: 10, h: 9 },
  { id: null, x: 43, y: 115, w: 10, h: 9 },
  { id: null, x: 43, y: 126, w: 10, h: 9 },
  { id: 'RS4', x: 43, y: 137, w: 10, h: 10 },
  // Left little finger: C♯/G♯ just under the third ring, then the three long levers.
  { id: 'LpGs', x: 79, y: 131, w: 17, h: 9, tilt: 12 },
  { id: 'LpFs', x: 96, y: 148, w: 15, h: 10 },
  { id: 'LpE', x: 79, y: 151, w: 15, h: 10 },
  { id: 'LpF', x: 79, y: 164, w: 15, h: 10 },
  // Right little finger: two by two at the foot.
  { id: 'RpFs', x: 21, y: 229, w: 15, h: 10 },
  { id: 'RpE', x: 38, y: 229, w: 15, h: 10 },
  { id: 'RpGs', x: 21, y: 242, w: 15, h: 10 },
  { id: 'RpF', x: 38, y: 242, w: 15, h: 10 },
];

/** Back of the instrument, drawn to the side. */
const THUMB = { cx: 27, cy: 86, r: 7.6 };
const REGISTER: Lever = { id: 'REG', x: 21, y: 60, w: 12, h: 16 };

interface FingeringChartProps {
  activeKeys: KeyId[];
  /** Chart notation from the reference chart, drawn under the diagram. */
  caption?: string;
  /** On a light screen: the dotted "back" lines and label are drawn dark. */
  light?: boolean;
  style?: ViewStyle;
}

export function FingeringChart({ activeKeys, caption, light = false, style }: FingeringChartProps) {
  const on = new Set(activeKeys);
  const guide = light ? '#8B8780' : 'rgba(255,255,255,0.38)';
  const label = light ? '#6B6873' : colors.textMid;

  const lever = (k: Lever, key: string) => {
    const active = !!k.id && on.has(k.id);
    const cx = k.x + k.w / 2;
    const cy = k.y + k.h / 2;
    const r = Math.min(k.w, k.h) / 2;
    return (
      <G key={key} transform={k.tilt ? `rotate(${k.tilt} ${cx} ${cy})` : undefined}>
        {active && <Rect x={k.x - 3} y={k.y - 3} width={k.w + 6} height={k.h + 6} rx={r + 3} fill={colors.accent} opacity={0.3} />}
        <Rect
          x={k.x}
          y={k.y}
          width={k.w}
          height={k.h}
          rx={r}
          fill={active ? colors.accent : KEY_REST}
          stroke={active ? colors.accent : k.id ? SILVER : SILVER_DIM}
          strokeWidth={1.3}
        />
      </G>
    );
  };

  const thumbOn = on.has('T');

  return (
    <View style={[styles.wrap, style]}>
      <Svg width="100%" height="100%" viewBox={`0 ${TOP} ${W} ${H}`}>
        <Defs>
          {/* A round black tube under a studio light: brighter down the middle-left. */}
          <LinearGradient id="fcWood" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#060507" />
            <Stop offset="0.32" stopColor="#3A3740" />
            <Stop offset="0.5" stopColor="#17151B" />
            <Stop offset="1" stopColor="#050406" />
          </LinearGradient>
          <LinearGradient id="fcMetal" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#7C808A" />
            <Stop offset="0.35" stopColor="#F4F5F8" />
            <Stop offset="1" stopColor="#8A8E98" />
          </LinearGradient>
        </Defs>

        {/* Mouthpiece, with its ligature. */}
        <Path d={`M ${CX - 3.5} 3 Q ${CX} 1 ${CX + 3.5} 3 L ${CX + 8} 27 L ${CX - 8} 27 Z`} fill="url(#fcWood)" stroke={WOOD} strokeWidth={0.6} />
        <Rect x={CX - 7.4} y={14} width={14.8} height={8} rx={1.5} fill="url(#fcMetal)" />

        {/* Barrel. */}
        <Path d={`M ${CX - 9} 28 Q ${CX - 11.5} 38 ${CX - 9} 48 L ${CX + 9} 48 Q ${CX + 11.5} 38 ${CX + 9} 28 Z`} fill="url(#fcWood)" />

        {/* Upper and lower joints. */}
        <Rect x={CX - 9} y={49} width={18} height={104} fill="url(#fcWood)" />
        <Rect x={CX - 9} y={155} width={18} height={102} fill="url(#fcWood)" />

        {/* Bell. */}
        <Path
          d={`M ${CX - 9} 258 C ${CX - 10} 274 ${CX - 15} 286 ${CX - 22} 296 L ${CX + 22} 296 C ${CX + 15} 286 ${CX + 10} 274 ${CX + 9} 258 Z`}
          fill="url(#fcWood)"
        />

        {/* The silver rings where the pieces join. */}
        {[27.5, 48, 153.5, 257].map((y) => (
          <Rect key={y} x={CX - 10} y={y - 1.6} width={20} height={3.2} rx={1.2} fill="url(#fcMetal)" />
        ))}
        <Rect x={CX - 22.5} y={294.4} width={45} height={2.6} rx={1.3} fill="url(#fcMetal)" />

        {/* Back of the instrument: the thumb hole and the register key above it. */}
        <Line x1={THUMB.cx + THUMB.r} y1={THUMB.cy} x2={CX - 9} y2={THUMB.cy} stroke={guide} strokeWidth={1} strokeDasharray="2.5,2.5" />
        <Line x1={REGISTER.x + REGISTER.w} y1={REGISTER.y + 8} x2={CX - 9} y2={REGISTER.y + 8} stroke={guide} strokeWidth={1} strokeDasharray="2.5,2.5" />
        {thumbOn && <Circle cx={THUMB.cx} cy={THUMB.cy} r={THUMB.r + 3.4} fill={colors.accent} opacity={0.3} />}
        <Circle
          cx={THUMB.cx}
          cy={THUMB.cy}
          r={THUMB.r}
          fill={thumbOn ? colors.accent : '#000000'}
          stroke={thumbOn ? colors.accent : SILVER}
          strokeWidth={1.8}
        />
        {lever(REGISTER, 'REG')}
        <SvgText x={27} y={104} fill={label} fontSize={8.5} fontWeight="700" textAnchor="middle">
          back
        </SvgText>

        {/* The six holes down the front. */}
        {HOLES.map((h) => {
          const active = on.has(h.id);
          return (
            <G key={h.id}>
              {active && <Circle cx={CX} cy={h.cy} r={HOLE_R + 3.4} fill={colors.accent} opacity={0.3} />}
              <Circle cx={CX} cy={h.cy} r={HOLE_R} fill={active ? colors.accent : '#000000'} stroke={active ? colors.accent : SILVER} strokeWidth={1.8} />
            </G>
          );
        })}

        {/* Arms from the body out to each cluster, so the keys read as part of the instrument. */}
        <G stroke={SILVER_DIM} strokeWidth={1.4} strokeLinecap="round">
          <Line x1={CX - 9} y1={126} x2={53} y2={126} />
          <Line x1={CX + 9} y1={136} x2={80} y2={136} />
          <Line x1={CX + 9} y1={161} x2={79} y2={161} />
          <Line x1={CX - 9} y1={240} x2={53} y2={240} />
        </G>

        {LEVERS.map((k, i) => lever(k, `${k.id ?? 'trill'}-${i}`))}
      </Svg>

      {caption ? (
        <View style={styles.caption}>
          <SvgCaption text={caption} />
        </View>
      ) : null}
    </View>
  );
}

/** The chart's own shorthand, e.g. T 123|---. */
function SvgCaption({ text }: { text: string }) {
  return (
    <Svg width="100%" height={18}>
      <SvgText x="50%" y={13} fill={colors.accent} fontSize={11} fontWeight="700" textAnchor="middle" letterSpacing={1.4}>
        {text}
      </SvgText>
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 108, aspectRatio: W / H, alignSelf: 'center' },
  caption: { marginTop: 4 },
});
