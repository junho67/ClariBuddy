import React, { useMemo } from 'react';
import { View, ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { pastel } from '../../theme/theme';

interface SongCoverProps {
  /** Stable identifier — the artwork is derived from it. */
  seed: string;
  size?: number;
  radius?: number;
  style?: ViewStyle;
}

/** Deterministic small hash, so a song always gets the same artwork. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const INK = '#1B1B1F';

/**
 * Generated cover art: a pastel ground with one bold, sticker-like drawing.
 *
 * The repertoire is public-domain melodies with no artwork of their own. Flat
 * pastel plates with a single ink motif read as illustration on a black
 * screen, where the old dark gradients disappeared into it.
 */
export function SongCover({ seed, size = 108, radius = 8, style }: SongCoverProps) {
  const h = useMemo(() => hash(seed), [seed]);
  const ground = pastel[h % pastel.length];
  const second = pastel[(h >> 4) % pastel.length];
  const motif = (h >> 8) % 5;
  const s = size;
  const sw = Math.max(2, s * 0.03);

  return (
    <View style={[{ width: s, height: s, borderRadius: radius, overflow: 'hidden' }, style]}>
      <Svg width={s} height={s}>
        <Rect x="0" y="0" width={s} height={s} fill={ground} />

        {motif === 0 && (
          // A pair of beamed eighth notes.
          <>
            <Ellipse cx={s * 0.34} cy={s * 0.7} rx={s * 0.11} ry={s * 0.08} fill={INK} transform={`rotate(-20 ${s * 0.34} ${s * 0.7})`} />
            <Ellipse cx={s * 0.68} cy={s * 0.62} rx={s * 0.11} ry={s * 0.08} fill={INK} transform={`rotate(-20 ${s * 0.68} ${s * 0.62})`} />
            <Path d={`M ${s * 0.44} ${s * 0.68} L ${s * 0.44} ${s * 0.26} L ${s * 0.78} ${s * 0.18} L ${s * 0.78} ${s * 0.6}`} stroke={INK} strokeWidth={sw * 1.4} fill="none" strokeLinejoin="round" />
            <Path d={`M ${s * 0.44} ${s * 0.34} L ${s * 0.78} ${s * 0.26}`} stroke={INK} strokeWidth={sw * 1.4} />
          </>
        )}

        {motif === 1 && (
          // Sun over rolling hills.
          <>
            <Circle cx={s * 0.66} cy={s * 0.36} r={s * 0.16} fill={second === ground ? '#FFFFFF' : second} stroke={INK} strokeWidth={sw} />
            <Path d={`M 0 ${s * 0.72} Q ${s * 0.3} ${s * 0.5} ${s * 0.6} ${s * 0.7} T ${s * 1.2} ${s * 0.66} L ${s} ${s} L 0 ${s} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={sw} />
          </>
        )}

        {motif === 2 && (
          // A clarinet, leaning.
          <>
            <Rect x={s * 0.44} y={s * 0.1} width={s * 0.12} height={s * 0.7} rx={s * 0.03} fill={INK} transform={`rotate(18 ${s * 0.5} ${s * 0.5})`} />
            <Path d={`M ${s * 0.36} ${s * 0.86} L ${s * 0.66} ${s * 0.86} L ${s * 0.58} ${s * 0.7} L ${s * 0.44} ${s * 0.7} Z`} fill={INK} transform={`rotate(18 ${s * 0.5} ${s * 0.5})`} />
            {[0.28, 0.4, 0.52].map((y) => (
              <Circle key={y} cx={s * 0.5} cy={s * y} r={s * 0.025} fill={ground} transform={`rotate(18 ${s * 0.5} ${s * 0.5})`} />
            ))}
          </>
        )}

        {motif === 3 && (
          // Staff lines with a wandering melody.
          <>
            {[0.3, 0.4, 0.5, 0.6, 0.7].map((y) => (
              <Path key={y} d={`M ${s * 0.08} ${s * y} L ${s * 0.92} ${s * y}`} stroke={INK} strokeWidth={sw * 0.5} />
            ))}
            {[
              [0.24, 0.6],
              [0.42, 0.45],
              [0.6, 0.55],
              [0.78, 0.35],
            ].map(([x, y]) => (
              <Circle key={x} cx={s * x} cy={s * y} r={s * 0.055} fill={INK} />
            ))}
          </>
        )}

        {motif === 4 && (
          // Big round smiling note-head buddy.
          <>
            <Circle cx={s * 0.5} cy={s * 0.56} r={s * 0.26} fill="#FFFFFF" stroke={INK} strokeWidth={sw} />
            <Circle cx={s * 0.42} cy={s * 0.52} r={s * 0.03} fill={INK} />
            <Circle cx={s * 0.58} cy={s * 0.52} r={s * 0.03} fill={INK} />
            <Path d={`M ${s * 0.43} ${s * 0.62} Q ${s * 0.5} ${s * 0.68} ${s * 0.57} ${s * 0.62}`} stroke={INK} strokeWidth={sw * 0.8} fill="none" strokeLinecap="round" />
            <Path d={`M ${s * 0.74} ${s * 0.5} L ${s * 0.74} ${s * 0.14} Q ${s * 0.84} ${s * 0.22} ${s * 0.86} ${s * 0.32}`} stroke={INK} strokeWidth={sw * 1.2} fill="none" strokeLinecap="round" />
          </>
        )}
      </Svg>
    </View>
  );
}
