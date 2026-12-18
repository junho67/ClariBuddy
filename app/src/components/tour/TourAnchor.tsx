import React, { useEffect, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { anchorPressed, registerAnchor, type Box } from './tourStore';

/**
 * Marks something Hazel's tour can point at. It only measures where its
 * child is and notices when the child is pressed; the child's own press
 * still does what it always does.
 */
export function TourAnchor({ id, style, children }: { id: string; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const ref = useRef<View>(null);

  useEffect(
    () =>
      registerAnchor(
        id,
        () =>
          new Promise<Box | null>((resolve) => {
            const view = ref.current;
            if (!view) return resolve(null);
            view.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
          })
      ),
    [id]
  );

  // Watch the touch on its way down to the child (the capture phase), and
  // let the child take it as usual. Buttons on the web swallow their click,
  // so listening for it to bubble up would miss it there.
  const watch = () => {
    anchorPressed(id);
    return false;
  };

  return (
    <View ref={ref} collapsable={false} style={style} onStartShouldSetResponderCapture={watch}>
      {children}
    </View>
  );
}
