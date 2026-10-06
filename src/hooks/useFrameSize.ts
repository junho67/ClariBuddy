import { Platform, useWindowDimensions } from 'react-native';

/** Width of the phone frame the app is drawn in on desktop web (see App.tsx). */
export const WEB_FRAME_WIDTH = 480;

/**
 * The size the app actually has to draw in. On device that is the window; on
 * a desktop browser the app sits in a phone-width frame, so the window's width
 * would make screens think they are a wide landscape tablet.
 */
export function useFrameSize() {
  const { width, height } = useWindowDimensions();
  return Platform.OS === 'web' ? { width: Math.min(width, WEB_FRAME_WIDTH), height } : { width, height };
}
