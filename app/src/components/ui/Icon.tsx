import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'clarinet'
  | 'hand'
  | 'breath'
  | 'note'
  | 'clef'
  | 'trophy'
  | 'target'
  | 'games'
  | 'chart'
  | 'flame'
  | 'calendar'
  | 'spark'
  | 'search'
  | 'lock'
  | 'check'
  | 'play'
  | 'chevron'
  | 'camera'
  | 'bolt'
  | 'home'
  | 'user'
  | 'gear'
  | 'plus'
  | 'more'
  | 'close'
  | 'back'
  | 'star'
  | 'heart'
  | 'crown'
  | 'globe'
  | 'card'
  | 'clock'
  | 'video'
  | 'people'
  | 'chest'
  | 'sheet'
  | 'shield'
  | 'mic'
  | 'trash'
  | 'swap';

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  /** Stroke weight. */
  weight?: number;
  /** Fill the shape too (solid icons, e.g. a lit flame). */
  fill?: string;
}

/**
 * Line icons drawn as SVG paths on a 24x24 grid.
 *
 * Emoji were standing in for these, which read as clip-art against the dark
 * metallic surfaces this design uses.
 */
export function Icon({ name, size = 22, color = '#FFFFFF', weight = 1.6, fill }: IconProps) {
  const common = {
    stroke: color,
    strokeWidth: weight,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: fill ?? 'none',
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'clarinet' && (
        <>
          {/* mouthpiece, body, bell */}
          <Path d="M10.4 2.6h3.2l-.5 2.6h-2.2z" {...common} />
          <Path d="M10.2 5.2h3.6v11.2h-3.6z" {...common} />
          <Path d="M10.2 16.4 8.4 21.4h7.2l-1.8-5z" {...common} />
          <Circle cx="12" cy="8" r="0.9" {...common} />
          <Circle cx="12" cy="11" r="0.9" {...common} />
          <Circle cx="12" cy="14" r="0.9" {...common} />
        </>
      )}

      {name === 'hand' && (
        <>
          <Path d="M8.5 12V6.6a1.3 1.3 0 0 1 2.6 0V11" {...common} />
          <Path d="M11.1 10.6V5.4a1.3 1.3 0 0 1 2.6 0v5.2" {...common} />
          <Path d="M13.7 10.9V6.8a1.3 1.3 0 0 1 2.6 0V13" {...common} />
          <Path d="M8.5 12c-1.5-1-3 .3-2.2 1.7l2.6 4.2a5 5 0 0 0 4.3 2.4h.6a3.5 3.5 0 0 0 3.5-3.5V13" {...common} />
        </>
      )}

      {name === 'bolt' && <Path d="M13.2 2.8 5.4 13.4h5.8l-1 7.8 7.8-10.6h-5.8z" {...common} />}

      {name === 'camera' && (
        <>
          <Rect x="3.4" y="7" width="12.4" height="10" rx="2.2" {...common} />
          <Path d="M15.8 10.6 20.6 8v8l-4.8-2.6z" {...common} />
        </>
      )}

      {name === 'breath' && (
        <>
          <Path d="M3 8.5h9.2a2.6 2.6 0 1 0-2.6-2.6" {...common} />
          <Path d="M3 12.5h13a2.6 2.6 0 1 1-2.6 2.6" {...common} />
          <Path d="M3 16.6h6.4" {...common} />
        </>
      )}

      {name === 'note' && (
        <>
          <Circle cx="8" cy="17.5" r="3" {...common} />
          <Path d="M11 17.5V5l8-1.6v11.4" {...common} />
          <Circle cx="16" cy="14.8" r="3" {...common} />
        </>
      )}

      {name === 'clef' && (
        <>
          <Line x1="3" y1="6" x2="21" y2="6" {...common} />
          <Line x1="3" y1="10" x2="21" y2="10" {...common} />
          <Line x1="3" y1="14" x2="21" y2="14" {...common} />
          <Line x1="3" y1="18" x2="21" y2="18" {...common} />
          <Circle cx="9" cy="14" r="1.8" fill={color} stroke="none" />
        </>
      )}

      {name === 'trophy' && (
        <>
          <Path d="M7 4h10v5a5 5 0 0 1-10 0z" {...common} />
          <Path d="M7 5.5H4.6A2.6 2.6 0 0 0 7 10.4" {...common} />
          <Path d="M17 5.5h2.4A2.6 2.6 0 0 1 17 10.4" {...common} />
          <Path d="M12 14v3.5" {...common} />
          <Path d="M8.5 20.5h7l-.8-3h-5.4z" {...common} />
        </>
      )}

      {name === 'target' && (
        <>
          <Circle cx="12" cy="12" r="8.5" {...common} />
          <Circle cx="12" cy="12" r="4.6" {...common} />
          <Circle cx="12" cy="12" r="1.2" fill={color} stroke="none" />
        </>
      )}

      {name === 'games' && (
        <>
          <Rect x="2.5" y="7.5" width="19" height="10.5" rx="4.5" {...common} />
          <Line x1="7" y1="11" x2="7" y2="14.5" {...common} />
          <Line x1="5.3" y1="12.7" x2="8.8" y2="12.7" {...common} />
          <Circle cx="16" cy="11.8" r="1" fill={color} stroke="none" />
          <Circle cx="18.4" cy="14.2" r="1" fill={color} stroke="none" />
        </>
      )}

      {name === 'chart' && (
        <>
          <Line x1="4.5" y1="19.5" x2="4.5" y2="11" {...common} />
          <Line x1="10" y1="19.5" x2="10" y2="5.5" {...common} />
          <Line x1="15.5" y1="19.5" x2="15.5" y2="9" {...common} />
          <Line x1="21" y1="19.5" x2="21" y2="14" {...common} />
        </>
      )}

      {name === 'flame' && (
        <Path
          d="M12 21c3.6 0 6-2.4 6-5.6 0-3.9-3.4-5.6-4.4-9.4-2 1.3-2.6 3.3-2.2 5.2-1-.5-1.6-1.6-1.7-2.8C8.2 9.6 6 11.9 6 15.4 6 18.6 8.4 21 12 21z"
          {...common}
        />
      )}

      {name === 'calendar' && (
        <>
          <Rect x="3.5" y="5" width="17" height="15.5" rx="3" {...common} />
          <Line x1="3.5" y1="9.6" x2="20.5" y2="9.6" {...common} />
          <Line x1="8" y1="2.8" x2="8" y2="6.2" {...common} />
          <Line x1="16" y1="2.8" x2="16" y2="6.2" {...common} />
        </>
      )}

      {name === 'spark' && (
        <>
          <Path d="M12 3.2 13.7 9l5.8 1.7-5.8 1.7L12 18.2l-1.7-5.8L4.5 10.7 10.3 9z" {...common} />
          <Path d="M18.6 16.4l.7 2.2 2.2.7-2.2.7-.7 2.2-.7-2.2-2.2-.7 2.2-.7z" {...common} />
        </>
      )}

      {name === 'search' && (
        <>
          <Circle cx="10.8" cy="10.8" r="6.6" {...common} />
          <Line x1="15.6" y1="15.6" x2="20.4" y2="20.4" {...common} />
        </>
      )}

      {name === 'lock' && (
        <>
          <Rect x="5" y="10.4" width="14" height="9.6" rx="2.6" {...common} />
          <Path d="M8.2 10.4V7.6a3.8 3.8 0 0 1 7.6 0v2.8" {...common} />
        </>
      )}

      {name === 'check' && <Path d="M5 12.6 9.8 17.4 19 7.6" {...common} />}

      {name === 'play' && <Path d="M8 5.6 18.4 12 8 18.4z" {...common} />}

      {name === 'chevron' && <Path d="M9.4 5.6 15.8 12l-6.4 6.4" {...common} />}

      {name === 'home' && (
        <>
          <Path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" {...common} />
          <Path d="M9 22V12h6v10" {...common} />
        </>
      )}

      {name === 'user' && (
        <>
          <Circle cx={12} cy={8.4} r={3.8} {...common} />
          <Path d="M4.6 20c.9-3.6 3.9-5.8 7.4-5.8s6.5 2.2 7.4 5.8" {...common} />
        </>
      )}

      {name === 'gear' && (
        <>
          <Circle cx={12} cy={12} r={3} {...common} />
          <Path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
            {...common}
          />
        </>
      )}

      {name === 'plus' && (
        <>
          <Line x1="12" y1="5" x2="12" y2="19" {...common} />
          <Line x1="5" y1="12" x2="19" y2="12" {...common} />
        </>
      )}

      {name === 'more' && (
        <>
          <Circle cx="12" cy="5.4" r="1.5" fill={color} stroke="none" />
          <Circle cx="12" cy="12" r="1.5" fill={color} stroke="none" />
          <Circle cx="12" cy="18.6" r="1.5" fill={color} stroke="none" />
        </>
      )}

      {name === 'close' && (
        <>
          <Line x1="6" y1="6" x2="18" y2="18" {...common} />
          <Line x1="18" y1="6" x2="6" y2="18" {...common} />
        </>
      )}

      {name === 'back' && <Path d="M14.6 5.6 8.2 12l6.4 6.4" {...common} />}

      {name === 'star' && (
        <Path d="M12 3.4l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.8l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" {...common} />
      )}

      {name === 'heart' && (
        <Path d="M12 20.2S4 15.4 4 9.6A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 8 2.2c0 5.8-8 10.6-8 10.6z" {...common} />
      )}

      {name === 'crown' && (
        <>
          <Path d="M3.6 8.2 7.4 12 12 5.4l4.6 6.6 3.8-3.8-1.6 9.6H5.2z" {...common} />
          <Line x1="5.4" y1="20.6" x2="18.6" y2="20.6" {...common} />
        </>
      )}

      {name === 'globe' && (
        <>
          <Circle cx="12" cy="12" r="8.6" {...common} />
          <Path d="M3.4 12h17.2" {...common} />
          <Path d="M12 3.4c2.6 2.4 3.8 5.3 3.8 8.6s-1.2 6.2-3.8 8.6c-2.6-2.4-3.8-5.3-3.8-8.6S9.4 5.8 12 3.4z" {...common} />
        </>
      )}

      {name === 'card' && (
        <>
          <Rect x="2.8" y="5.4" width="18.4" height="13.2" rx="2.6" {...common} />
          <Line x1="2.8" y1="10" x2="21.2" y2="10" {...common} />
          <Line x1="6.4" y1="14.6" x2="10" y2="14.6" {...common} />
        </>
      )}

      {name === 'clock' && (
        <>
          <Circle cx="12" cy="12" r="8.6" {...common} />
          <Path d="M12 7.2V12l3.2 2" {...common} />
        </>
      )}

      {name === 'video' && (
        <>
          <Rect x="2.8" y="6.4" width="12.8" height="11.2" rx="2.6" {...common} />
          <Path d="M15.6 10.4 21.2 7.6v8.8l-5.6-2.8z" {...common} />
        </>
      )}

      {name === 'people' && (
        <>
          <Circle cx="9" cy="8.6" r="3.2" {...common} />
          <Path d="M3 19.4c.7-3 3.1-4.8 6-4.8s5.3 1.8 6 4.8" {...common} />
          <Path d="M15.4 5.8a3.2 3.2 0 0 1 0 5.8" {...common} />
          <Path d="M17.6 14.9c1.8.6 3 2.2 3.4 4.500" {...common} />
        </>
      )}

      {name === 'chest' && (
        <>
          <Path d="M3.6 10.4V9a4.2 4.2 0 0 1 4.2-4.2h8.400A4.2 4.2 0 0 1 20.4 9v1.4z" {...common} />
          <Rect x="3.6" y="10.4" width="16.8" height="8.8" rx="1.6" {...common} />
          <Rect x="10.4" y="9" width="3.2" height="4" rx="1" {...common} />
        </>
      )}

      {name === 'sheet' && (
        <>
          <Path d="M6.4 3h8.200l4 4v12.600a1.400 1.400 0 0 1-1.400 1.400H6.400A1.400 1.400 0 0 1 5 19.600V4.400A1.400 1.400 0 0 1 6.400 3z" {...common} />
          <Line x1="8" y1="10" x2="16" y2="10" {...common} />
          <Line x1="8" y1="13.2" x2="16" y2="13.2" {...common} />
          <Line x1="8" y1="16.4" x2="16" y2="16.4" {...common} />
        </>
      )}

      {name === 'shield' && (
        <>
          <Path d="M12 3.2 19 6v5.400c0 4.300-2.800 7.800-7 9.400-4.200-1.600-7-5.100-7-9.400V6z" {...common} />
          <Path d="M9 12l2.200 2.200L15.200 10" {...common} />
        </>
      )}

      {name === 'mic' && (
        <>
          <Rect x="9" y="3" width="6" height="11" rx="3" {...common} />
          <Path d="M5.6 11.4a6.400 6.400 0 0 0 12.800 0" {...common} />
          <Line x1="12" y1="17.8" x2="12" y2="21" {...common} />
        </>
      )}

      {name === 'trash' && (
        <>
          <Path d="M4.6 6.8h14.800" {...common} />
          <Path d="M9.2 6.800V4.600h5.600v2.200" {...common} />
          <Path d="M6.4 6.800 7.200 20h9.600l.8-13.200" {...common} />
        </>
      )}
      {name === 'swap' && (
        <>
          <Path d="M4 8.4h14.6M14.8 4.6l3.8 3.8-3.8 3.8" {...common} />
          <Path d="M20 15.6H5.4M9.2 11.8l-3.8 3.8 3.8 3.8" {...common} />
        </>
      )}
    </Svg>
  );
}
