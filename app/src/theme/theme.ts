import { TextStyle, ViewStyle } from 'react-native';

/**
 * Flat, content-first dark theme.
 *
 * Pure black ground, flat cards, cool greys and one bright accent. The UI
 * itself stays quiet; colour and personality come from the cover art and the
 * instrument, not from glows or glass.
 *
 * The older token names (ink, paper, brass, warm*) are kept as aliases so
 * every screen picks up the new palette without each one being rewired.
 */

const base = {
  black: '#000000',
  surface: '#111317',
  surfaceHi: '#1A1D22',
  surfaceTop: '#24272E',
  line: 'rgba(255,255,255,0.08)',
  lineHi: 'rgba(255,255,255,0.16)',

  /** Reed yellow: the one brand colour. Text on it is near-black. */
  accent: '#FFD23F',
  accentPressed: '#E9BC24',
  accentSoft: 'rgba(255,210,63,0.14)',
  onAccent: '#111111',

  /** Right / wrong. Kept apart from the brand colour on purpose. */
  success: '#3DD68C',
  successSoft: 'rgba(61,214,140,0.14)',
  danger: '#FF5A5F',
  dangerSoft: 'rgba(255,90,95,0.14)',

  text: '#F2F4F7',
  textMid: '#98A2B3',
  textLow: '#667085',
};

export const colors = {
  bg: base.black,
  bgRaise: base.surface,
  card: base.surface,
  cardHi: base.surfaceHi,
  cardTop: base.surfaceTop,
  line: base.line,
  lineHi: base.lineHi,

  accent: base.accent,
  accentDeep: base.accentPressed,
  accentSoft: base.accentSoft,
  onAccent: base.onAccent,

  success: base.success,
  successSoft: base.successSoft,
  danger: base.danger,
  dangerSoft: base.dangerSoft,

  /** The streak flame. */
  streak: '#FF9600',
  /** Darker undersides that give game buttons their raised, pressable look. */
  accentEdge: '#C79A12',
  successEdge: '#23A56A',
  lockedFace: '#2A2E35',
  lockedEdge: '#1A1D22',

  gold: base.accent,
  mint: base.success,
  sky: '#5BA8FF',

  textHi: base.text,
  textMid: base.textMid,
  textLow: base.textLow,

  scrim: 'rgba(0,0,0,0.72)',

  warmBg: base.black,
  warmCard: base.surface,
  warmCardHi: base.surfaceHi,
  warmLine: base.line,

  /** Skill-track colours, one per practice area. Pastel so they sit on black. */
  skill: {
    anatomy: '#FFB86B',
    fingering: '#C9A7FF',
    breath: '#7CC4FF',
    intonation: '#6EE7B7',
  },

  ink: base.black,
  inkRaise: base.surface,
  paper: base.text,
  paperDim: '#C4CAD4',
  brass: base.accent,
  brassSoft: base.accentSoft,
  nickel: '#B9BFC7',
  hair: base.line,
  hairStrong: base.lineHi,

  /** Milestone tiers, lowest first. */
  tier: {
    locked: '#3A3F48',
    progress: '#8A93A3',
    explorer: '#FFB86B',
    achiever: base.accent,
    virtuoso: '#C9A7FF',
  },
} as const;

/** Pastel grounds for cover art and banners. */
export const pastel = ['#FFE58A', '#C5F0D2', '#C7DBFF', '#FFD1C2', '#E6D4FF', '#FFE1F0', '#D6F2F5', '#F2E7C9'];

export const radius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  pill: 999,
} as const;

/**
 * Corner radius for a rounded box set inside a rounded card: concentric with
 * the card's corner (the card's radius less the gap between their edges,
 * border included), but never under half the card's radius, so a deep inset
 * does not end up square.
 */
export const concentric = (outer: number, gap: number) => Math.max(outer - gap, outer / 2);

/** 4pt spacing scale. */
export const space = (n: number) => n * 4;

/**
 * Typefaces. Bricolage Grotesque sets headings — it has enough character to
 * carry a screen on its own — and Figtree everything else. The Text component
 * in components/ui picks the right file for each weight.
 */
export const DISPLAY = 'display';
export const BODY = 'body';
/** @deprecated Headings used to be serif; kept so old styles resolve to the display face. */
export const SERIF = DISPLAY;

export const FONT_FILES = {
  display: {
    500: 'BricolageGrotesque_500Medium',
    600: 'BricolageGrotesque_600SemiBold',
    700: 'BricolageGrotesque_700Bold',
    800: 'BricolageGrotesque_800ExtraBold',
  },
  body: {
    400: 'Figtree_400Regular',
    500: 'Figtree_500Medium',
    600: 'Figtree_600SemiBold',
    700: 'Figtree_700Bold',
    800: 'Figtree_800ExtraBold',
  },
} as const;

export const type: Record<string, TextStyle> = {
  displayL: { fontFamily: DISPLAY, fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6, color: colors.textHi },
  displayM: { fontFamily: DISPLAY, fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.4, color: colors.textHi },
  displayS: { fontFamily: DISPLAY, fontSize: 19, lineHeight: 24, fontWeight: '700', letterSpacing: -0.2, color: colors.textHi },
  hero: { fontFamily: DISPLAY, fontSize: 38, lineHeight: 42, fontWeight: '800', letterSpacing: -1, color: colors.textHi },
  title: { fontFamily: DISPLAY, fontSize: 26, lineHeight: 31, fontWeight: '800', letterSpacing: -0.5, color: colors.textHi },
  section: { fontFamily: DISPLAY, fontSize: 19, lineHeight: 24, fontWeight: '700', letterSpacing: -0.2, color: colors.textHi },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400', color: colors.textMid },
  label: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.textMid },
  micro: { fontSize: 11, lineHeight: 14, fontWeight: '600', color: colors.textLow },
  numeral: { fontFamily: DISPLAY, fontSize: 44, lineHeight: 48, fontWeight: '800', letterSpacing: -1, color: colors.textHi },
};

/** Flat design: nothing casts a shadow. Kept so existing spreads still type-check. */
export const shadow: Record<string, ViewStyle> = {
  accent: {},
  card: {},
};
