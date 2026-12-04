import React, { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Platform, StyleSheet, ViewStyle } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';

/** The slice of the WebView API the self-contained pages are driven through. */
export interface HtmlViewHandle {
  injectJavaScript: (js: string) => void;
}

interface HtmlViewProps {
  ref?: React.Ref<HtmlViewHandle>;
  html: string;
  /** Receives the strings the page passes to `window.ReactNativeWebView.postMessage`. */
  onMessage: (data: string) => void;
  onError?: (message: string) => void;
  /** Lets the page open the front camera through getUserMedia. */
  camera?: boolean;
  style?: ViewStyle;
}

/**
 * Hosts one of the app's self-contained HTML pages (the 3D scene, the finger
 * camera): a WKWebView / Android WebView on device, an iframe on web.
 *
 * react-native-webview has no web implementation — it renders a "does not
 * support this platform" stub — so on web the page runs in an iframe instead.
 * A small bridge gives the page the `window.ReactNativeWebView.postMessage` it
 * already talks to, forwarding to the parent window.
 */
export function HtmlView(props: HtmlViewProps) {
  return Platform.OS === 'web' ? <WebFrame {...props} /> : <NativeFrame {...props} />;
}

/**
 * getUserMedia only works in a secure context, and a page handed over as a
 * bare string has an opaque origin. Giving it an https base URL makes WKWebView
 * treat it as secure; nothing is ever fetched from this host.
 */
const CAMERA_BASE_URL = 'https://claribuddy.local/';

function NativeFrame({ ref, html, onMessage, onError, camera, style }: HtmlViewProps) {
  const webRef = useRef<WebView>(null);

  useImperativeHandle(ref, () => ({
    injectJavaScript: (js: string) => webRef.current?.injectJavaScript(js),
  }));

  return (
    <WebView
      ref={webRef}
      source={camera ? { html, baseUrl: CAMERA_BASE_URL } : { html }}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={request=>!request.isTopFrame||request.url==='about:blank'||request.url.startsWith(CAMERA_BASE_URL)||request.url.startsWith('data:text/html')}
      style={[styles.fill, style]}
      containerStyle={styles.fill}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      javaScriptEnabled
      domStorageEnabled={false}
      setSupportMultipleWindows={false}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      // The OS camera prompt (backed by NSCameraUsageDescription / the CAMERA
      // permission) still appears; this only skips WebKit's second prompt.
      mediaCapturePermissionGrantType={camera ? 'grant' : 'deny'}
      onMessage={(e: WebViewMessageEvent) => onMessage(e.nativeEvent.data)}
      onError={(e) => onError?.(String(e.nativeEvent.description))}
    />
  );
}

const BRIDGE =
  '<script>window.ReactNativeWebView={postMessage:function(m){parent.postMessage(m,"*");}};</script>';

function WebFrame({ ref, html, onMessage, camera }: HtmlViewProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const srcDoc = useMemo(() => html.replace('<head>', '<head>' + BRIDGE), [html]);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useImperativeHandle(ref, () => ({
    injectJavaScript: (js: string) => {
      const win = frameRef.current?.contentWindow as (Window & { eval(code: string): unknown }) | null;
      win?.eval(js);
    },
  }));

  useEffect(() => {
    const listener = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow || typeof e.data !== 'string') return;
      onMessageRef.current(e.data);
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, []);

  return (
    <iframe
      ref={frameRef}
      srcDoc={srcDoc}
      allow={camera ? 'camera' : undefined}
      style={{ border: 0, width: '100%', height: '100%', background: 'transparent', display: 'block' }}
    />
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
