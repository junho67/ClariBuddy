/**
 * Hazel, drawn in code.
 *
 * The original artwork is a single flat image holding a clarinet. To let her
 * wave, cheer, think, worry and grow as the learner progresses, she is rebuilt
 * here as an SVG from swappable parts — pose (arms and what they hold), face
 * (eyes, brows, mouth) and outfit — in the same palette and proportions.
 *
 * Returns a plain SVG string so it can be rendered with SvgXml on every
 * platform and previewed in a browser as-is.
 */

export type HazelPose = 'stand' | 'wave' | 'cheer' | 'think' | 'point' | 'play' | 'sad';
export type HazelFace = 'happy' | 'grin' | 'wow' | 'sad' | 'think' | 'sleepy' | 'blink' | 'wink';
export type HazelItem = 'bowtie' | 'beret' | 'medal' | 'crown';

/** Fur colours, so every squirrel in the practice room looks a little different. */
export type HazelFur =
  | 'classic'
  | 'grey'
  | 'red'
  | 'golden'
  | 'cocoa'
  | 'snow'
  | 'mint'
  | 'rose'
  | 'lavender'
  | 'midnight';

export const FURS: HazelFur[] = ['classic', 'grey', 'red', 'golden', 'cocoa', 'snow', 'mint', 'rose', 'lavender', 'midnight'];

const FUR_PALETTE: Record<HazelFur, [fur: string, dark: string, light: string, cream: string]> = {
  classic: ['#C2743F', '#9E5731', '#D98E55', '#F6DDB6'],
  grey: ['#8E949C', '#6B7078', '#AAB0B8', '#ECE9E4'],
  red: ['#D0582E', '#A8401E', '#E6774A', '#F8D9BF'],
  golden: ['#D9A441', '#B07F28', '#EBC064', '#FAEBC8'],
  cocoa: ['#7A4A2E', '#5A3420', '#966040', '#E9CDAF'],
  snow: ['#E3DED7', '#C2BAAF', '#F2EEE8', '#FFFFFF'],
  // Not squirrel colours at all: the shop's special furs.
  mint: ['#4FB896', '#348F72', '#79D3B4', '#E2F7EE'],
  rose: ['#E27A9B', '#BF5878', '#F09DB7', '#FCE4EC'],
  lavender: ['#9C84D6', '#7861B4', '#B9A6E8', '#EEE8FB'],
  midnight: ['#34406B', '#222B4C', '#4C5A8C', '#C9D2F0'],
};

export interface HazelOptions {
  pose?: HazelPose;
  face?: HazelFace;
  items?: HazelItem[];
  fur?: HazelFur;
}

const C = {
  fur: '#C2743F',
  furDark: '#9E5731',
  furLight: '#D98E55',
  cream: '#F6DDB6',
  creamShade: '#EBC898',
  pink: '#E98A78',
  ink: '#3B2920',
  white: '#FFFFFF',
  blush: '#F0947F',
  clarinet: '#1E1A1C',
  silver: '#D9DDE3',
};

export const HAZEL_VIEWBOX = { w: 200, h: 220 };

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

const tail = `
  <path d="M78 190 C30 196 10 160 22 120 C30 92 58 70 76 86 C92 100 72 114 62 130 C52 148 64 168 86 168 Z"
        fill="${C.furDark}"/>
  <path d="M70 176 C38 176 26 150 34 124 C40 104 58 92 68 100 C76 108 62 120 56 134 C50 150 58 164 76 166 Z"
        fill="${C.fur}"/>
  <path d="M60 160 C46 156 40 138 46 122 C50 112 58 106 63 109" stroke="${C.furLight}" stroke-width="5"
        stroke-linecap="round" fill="none" opacity="0.7"/>`;

const body = `
  <ellipse cx="110" cy="158" rx="40" ry="48" fill="${C.fur}"/>
  <ellipse cx="113" cy="166" rx="25" ry="34" fill="${C.cream}"/>
  <ellipse cx="94" cy="205" rx="16" ry="8" fill="${C.furDark}"/>
  <ellipse cx="130" cy="205" rx="16" ry="8" fill="${C.furDark}"/>
  <path d="M86 205 l3 -4 M93 206 l2 -5 M124 206 l2 -5 M131 205 l3 -4" stroke="${C.fur}" stroke-width="2" stroke-linecap="round"/>`;

const ears = `
  <path d="M66 56 C58 30 68 14 80 18 C92 22 96 40 92 52 Z" fill="${C.fur}"/>
  <path d="M71 50 C66 34 72 24 79 26 C86 29 88 40 86 48 Z" fill="${C.pink}"/>
  <path d="M132 50 C128 26 140 10 152 16 C164 22 162 42 154 56 Z" fill="${C.fur}"/>
  <path d="M137 46 C135 30 142 22 149 25 C156 29 155 40 150 50 Z" fill="${C.pink}"/>
  <path d="M74 16 l4 -6 M80 16 l1 -7 M148 12 l3 -6 M153 14 l5 -5" stroke="${C.fur}" stroke-width="3" stroke-linecap="round"/>`;

const head = `
  <ellipse cx="111" cy="80" rx="54" ry="47" fill="${C.fur}"/>
  <path d="M60 92 C62 70 78 62 92 70 C102 76 108 84 112 84 C116 84 122 76 132 70 C146 62 162 70 164 92
           C164 112 140 124 112 124 C84 124 60 112 60 92 Z" fill="${C.cream}"/>`;

// --- faces -----------------------------------------------------------------

function eye(cx: number, cy: number, look: [number, number] = [2, 1], r = 9.5) {
  return `
    <ellipse cx="${cx}" cy="${cy}" rx="13" ry="15" fill="${C.white}"/>
    <circle cx="${cx + look[0]}" cy="${cy + look[1]}" r="${r}" fill="${C.ink}"/>
    <circle cx="${cx + look[0] - 3.5}" cy="${cy + look[1] - 4}" r="3.2" fill="${C.white}"/>
    <circle cx="${cx + look[0] + 3}" cy="${cy + look[1] + 3.5}" r="1.4" fill="${C.white}"/>`;
}
const closedEye = (cx: number, cy: number) =>
  `<path d="M${cx - 10} ${cy + 2} Q${cx} ${cy + 9} ${cx + 10} ${cy + 2}" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round" fill="none"/>`;
const happyEye = (cx: number, cy: number) =>
  `<path d="M${cx - 10} ${cy + 4} Q${cx} ${cy - 8} ${cx + 10} ${cy + 4}" stroke="${C.ink}" stroke-width="4" stroke-linecap="round" fill="none"/>`;

const nose = `<ellipse cx="113" cy="94" rx="5" ry="3.6" fill="${C.ink}"/>`;
const blush = `
  <ellipse cx="80" cy="102" rx="8" ry="4.5" fill="${C.blush}" opacity="0.55"/>
  <ellipse cx="146" cy="102" rx="8" ry="4.5" fill="${C.blush}" opacity="0.55"/>`;

const mouth = {
  smile: `<path d="M103 100 Q113 110 123 100" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  grin: `<path d="M100 99 Q113 99 126 99 Q124 116 113 117 Q102 116 100 99 Z" fill="${C.ink}"/>
         <path d="M106 110 Q113 104 120 110 Q117 116 113 116 Q109 116 106 110 Z" fill="${C.pink}"/>`,
  o: `<ellipse cx="113" cy="106" rx="6" ry="7.5" fill="${C.ink}"/><ellipse cx="113" cy="109" rx="3.5" ry="3" fill="${C.pink}"/>`,
  frown: `<path d="M104 108 Q113 100 122 108" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  hmm: `<path d="M106 104 Q113 102 121 106" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  small: `<path d="M108 102 Q113 106 118 102" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
};

function face(f: HazelFace, playing: boolean): string {
  // While playing, the reed is in her mouth: no mouth line, just the mouthpiece.
  const m = (s: string) => (playing ? '' : s);
  switch (f) {
    case 'grin':
      return happyEye(92, 80) + happyEye(132, 80) + nose + blush + m(mouth.grin);
    case 'wow':
      return eye(92, 78, [0, 0], 8) + eye(132, 78, [0, 0], 8) +
        `<path d="M80 58 Q91 52 102 57 M122 57 Q133 52 144 58" stroke="${C.furDark}" stroke-width="3.5" stroke-linecap="round" fill="none"/>` +
        nose + m(mouth.o);
    case 'sad':
      return eye(92, 80, [0, 4]) + eye(132, 80, [0, 4]) +
        `<path d="M80 62 L100 58 M124 58 L144 62" stroke="${C.furDark}" stroke-width="3.5" stroke-linecap="round"/>` +
        nose + m(mouth.frown) +
        `<path d="M145 92 Q149 100 145 104 Q141 100 145 92 Z" fill="#8FD3FF"/>`;
    case 'think':
      return eye(92, 80, [-3, -4]) + eye(132, 80, [-3, -4]) +
        `<path d="M122 60 Q133 52 144 58" stroke="${C.furDark}" stroke-width="3.5" stroke-linecap="round" fill="none"/>` +
        nose + m(mouth.hmm);
    case 'sleepy':
      return closedEye(92, 80) + closedEye(132, 80) + nose + blush + m(mouth.small) +
        `<text x="160" y="52" font-family="Arial, sans-serif" font-weight="700" font-size="16" fill="${C.silver}">z</text>
         <text x="171" y="38" font-family="Arial, sans-serif" font-weight="700" font-size="12" fill="${C.silver}">z</text>`;
    case 'blink':
      return closedEye(92, 80) + closedEye(132, 80) + nose + blush + m(mouth.smile);
    case 'wink':
      return eye(92, 80) + happyEye(132, 80) + nose + blush + m(mouth.grin);
    case 'happy':
    default:
      return eye(92, 80) + eye(132, 80) + nose + blush + m(mouth.smile);
  }
}

// --- arms ------------------------------------------------------------------

function arm(x1: number, y1: number, x2: number, y2: number, cx?: number, cy?: number) {
  const d = cx === undefined ? `M${x1} ${y1} L${x2} ${y2}` : `M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`;
  return `<path d="${d}" stroke="${C.fur}" stroke-width="15" stroke-linecap="round" fill="none"/>
          <circle cx="${x2}" cy="${y2}" r="9" fill="${C.furLight}"/>`;
}
const restL = arm(84, 132, 94, 160, 82, 150);
const restR = arm(136, 132, 128, 160, 140, 150);

/** Mouthpiece at the lips, bell out past the right knee. */
const clarinet = `
  <g transform="translate(113 100) rotate(-20)">
    <rect x="-4.5" y="-2" width="9" height="12" rx="3" fill="${C.clarinet}"/>
    <rect x="-6" y="8" width="12" height="86" rx="4" fill="${C.clarinet}"/>
    <rect x="-7" y="30" width="14" height="4" fill="${C.silver}"/>
    <rect x="-7" y="58" width="14" height="4" fill="${C.silver}"/>
    <circle cx="0" cy="22" r="2.4" fill="${C.silver}"/>
    <circle cx="0" cy="44" r="2.4" fill="${C.silver}"/>
    <circle cx="0" cy="52" r="2.4" fill="${C.silver}"/>
    <circle cx="0" cy="72" r="2.4" fill="${C.silver}"/>
    <circle cx="0" cy="80" r="2.4" fill="${C.silver}"/>
    <path d="M-6 92 L6 92 L13 110 L-13 110 Z" fill="${C.clarinet}"/>
    <rect x="-14" y="108" width="28" height="3.5" rx="1.5" fill="${C.silver}"/>
  </g>`;

function arms(p: HazelPose): { back: string; front: string } {
  switch (p) {
    case 'wave':
      return {
        back: '',
        front: restL + arm(136, 130, 166, 92, 160, 122) +
          `<path d="M178 80 q6 6 4 14 M184 72 q9 9 6 22" stroke="${C.silver}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
      };
    case 'cheer':
      return {
        back: '',
        front: arm(84, 130, 54, 92, 60, 124) + arm(136, 130, 166, 92, 160, 124) +
          `<path d="M40 74 l-6 -8 M50 66 l-2 -10 M176 66 l2 -10 M186 74 l6 -8" stroke="${C.silver}" stroke-width="3" stroke-linecap="round"/>`,
      };
    case 'think':
      return { back: '', front: restL + arm(136, 132, 132, 112, 152, 136) };
    case 'point':
      return { back: '', front: restL + arm(136, 130, 182, 116, 160, 136) };
    case 'play':
      return {
        back: '',
        // Paws sit on the body of the clarinet: left hand high, right hand low.
        front: clarinet + arm(86, 132, 127, 136, 98, 150) + arm(138, 134, 135, 158, 154, 148),
      };
    case 'sad':
      return { back: '', front: arm(84, 134, 98, 166, 82, 156) + arm(136, 134, 124, 166, 140, 156) };
    case 'stand':
    default:
      return { back: '', front: restL + restR };
  }
}

// --- outfit ----------------------------------------------------------------

const ITEM: Record<HazelItem, string> = {
  bowtie: `
    <path d="M113 124 L96 116 L96 134 Z" fill="#E5484D"/>
    <path d="M113 124 L130 116 L130 134 Z" fill="#E5484D"/>
    <circle cx="113" cy="125" r="4.5" fill="#B8323A"/>`,
  beret: `
    <path d="M66 46 C70 22 120 10 150 26 C166 34 160 46 146 46 C120 40 92 42 66 46 Z" fill="#3D4FB5"/>
    <circle cx="112" cy="16" r="4" fill="#3D4FB5"/>`,
  medal: `
    <path d="M104 130 L113 150 L122 130" stroke="#5BA8FF" stroke-width="5" fill="none"/>
    <circle cx="113" cy="156" r="10" fill="#FFD23F" stroke="#C79A12" stroke-width="2.5"/>
    <path d="M109 156 l3 3 l6 -6" stroke="#C79A12" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  crown: `
    <path d="M86 40 L90 18 L102 32 L112 12 L122 32 L134 18 L138 40 Z" fill="#FFD23F" stroke="#C79A12" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="112" cy="30" r="3.5" fill="#E5484D"/>`,
};

// ---------------------------------------------------------------------------

export function hazelSvg(opts: HazelOptions = {}): string {
  const svg = drawHazel(opts);
  const fur = opts.fur ?? 'classic';
  if (fur === 'classic') return svg;
  // Parts are drawn in the classic palette; swap it for this squirrel's.
  const [from, to] = [FUR_PALETTE.classic, FUR_PALETTE[fur]];
  return from.reduce((out, hex, i) => out.split(hex).join(to[i]), svg);
}

function drawHazel({ pose = 'stand', face: f = 'happy', items = [] }: HazelOptions): string {
  const a = arms(pose);
  const playing = pose === 'play';
  // A sad squirrel droops a little.
  const tilt = pose === 'sad' ? 'rotate(4 111 80)' : pose === 'think' ? 'rotate(-5 111 80)' : '';
  const hat = items.includes('crown') ? ITEM.crown : items.includes('beret') ? ITEM.beret : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${HAZEL_VIEWBOX.w} ${HAZEL_VIEWBOX.h}">
  ${tail}
  ${a.back}
  ${body}
  ${items.includes('medal') ? ITEM.medal : ''}
  <g transform="${tilt}">
    ${ears}
    ${head}
    ${face(f, playing)}
    ${hat}
  </g>
  ${items.includes('bowtie') ? ITEM.bowtie : ''}
  ${a.front}
</svg>`;
}
