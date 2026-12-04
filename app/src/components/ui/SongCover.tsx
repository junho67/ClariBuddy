import React, { useMemo } from 'react';
import { View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { coverIconFor, coverIconPath } from '../../data/coverIcon';
import { TUNE_BY_ID } from '../../data/catalog';

interface SongCoverProps {
  /** Stable identifier: the colour is derived from it. */
  seed: string;
  size?: number;
  radius?: number;
  style?: ViewStyle;
  /** The song's name: words in it pick the picture ("London Bridge" → a bridge). */
  title?: string;
  /** Composer or origin: an origin like "English carol" helps when the title says nothing. */
  by?: string;
}

/** Deterministic small hash, so a song always gets the same colour. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** [ground, ink]: a light ground and a deep shade of the same hue for the picture. */
const PALETTE: [string, string][] = [
  ['#FFE08A', '#7A4E00'],
  ['#BFE8CF', '#0F5A3A'],
  ['#C7DBFF', '#1D3F8F'],
  ['#FFCDBA', '#8A2E12'],
  ['#E3D2FF', '#4B2591'],
  ['#FFD6EA', '#8C1F55'],
  ['#CDEFF2', '#0F5C66'],
  ['#F1E4C2', '#5C4515'],
];

/** The SVG path of a song's cover picture, for places that draw it themselves (the 3D shelf). */
export function songCoverIconPath(seed: string, title?: string, by?: string): string {
  return coverIconPath(coverIconFor(title, by, TUNE_BY_ID[seed]?.kind, hash(seed) >>> 3));
}

/**
 * A song's cover: one picture of what the song is about, taken from the
 * words of its title (a bridge, a star, a boat, a rose), on the song's own
 * colour. The title itself is never printed here: every screen that shows
 * a cover already prints it beside or under it.
 */
export function SongCover({ seed, size = 108, radius = 8, style, title, by }: SongCoverProps) {
  const h = useMemo(() => hash(seed), [seed]);
  const icon = useMemo(() => coverIconFor(title, by, TUNE_BY_ID[seed]?.kind, h >>> 3), [title, by, seed, h]);
  const [ground, ink] = PALETTE[h % PALETTE.length];
  const art = Math.round(size * 0.56);

  return (
    <View
      style={[{ width: size, height: size, borderRadius: radius, overflow: 'hidden', backgroundColor: ground, alignItems: 'center', justifyContent: 'center' }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={art} height={art} viewBox="0 0 24 24">
        <Path d={coverIconPath(icon)} fill={ink} />
      </Svg>
    </View>
  );
}
