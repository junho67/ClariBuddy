import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, ViewStyle } from 'react-native';
import { HtmlView, type HtmlViewHandle } from './HtmlView';
import { BOOKSHELF_PAGE_HTML } from '../three/bookshelfPage';
import { DragHint } from './Clarinet3D';
import { space } from '../theme/theme';

export interface ShelfBook {
  id: string;
  title: string;
  /** Small caps line at the top of the cover: composer or origin. */
  subtitle: string;
  /** Bottom of the cover: difficulty, "My score"... */
  badge: string;
  /** Cloth colour; picked from the title otherwise. */
  color?: string;
  /** A 24×24 SVG path drawn on the cover and spine (the song's cover picture). */
  icon?: string;
}

/**
 * The library as a 3D bookshelf (three.js in a WebView, see
 * src/three/scene/bookshelfScene.js). Swipe along the shelf; tap a book to
 * take it out and turn its cover to you; tap it again to open it.
 */
export function Bookshelf3D({
  books,
  onSelect,
  onOpen,
  style,
}: {
  books: ShelfBook[];
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  style?: ViewStyle;
}) {
  const page = useRef<HtmlViewHandle>(null);
  const [ready, setReady] = useState(false);
  const [swiped, setSwiped] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  const live = useRef({ onSelect, onOpen });
  live.current = { onSelect, onOpen };

  useEffect(() => {
    if (ready) Animated.timing(fade, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, [ready, fade]);

  // Serialised so a new array with the same books doesn't rebuild the shelf.
  const signature = JSON.stringify(books);
  useEffect(() => {
    if (!ready) return;
    page.current?.injectJavaScript(`window.__shelf && window.__shelf.setBooks(${signature}); true;`);
  }, [ready, signature]);

  const handleMessage = useCallback((raw: string) => {
    try {
      const m = JSON.parse(raw) as { type: string; id?: string };
      if (m.type === 'ready') setReady(true);
      else if (m.type === 'select' && m.id) live.current.onSelect(m.id);
      else if (m.type === 'deselect') live.current.onSelect(null);
      else if (m.type === 'open' && m.id) live.current.onOpen(m.id);
      else if (m.type === 'drag') setSwiped(true);
    } catch {
      // Not ours.
    }
  }, []);

  return (
    <Animated.View style={[styles.wrap, style, { opacity: fade }]}>
      <HtmlView ref={page} html={BOOKSHELF_PAGE_HTML} onMessage={handleMessage} />
      {ready && <DragHint dismissed={swiped} bottom={space(4)} size="compact" title="SWIPE TO BROWSE" />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
});
