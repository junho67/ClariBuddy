import { useEffect, useState } from 'react';
import { View, ActivityIndicator, Platform, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
  Figtree_800ExtraBold,
} from '@expo-google-fonts/figtree';
import {
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import { colors } from './src/theme/theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from './src/navigation/RootNavigator';
import { WEB_FRAME_WIDTH } from './src/hooks/useFrameSize';
import { startPresence } from './src/online/presence';
import { reportInstall } from './src/online/installs';
import { CaptureIndicator } from './src/components/CaptureIndicator';
import { CheerToast } from './src/components/CheerToast';
import { XpBurstLayer } from './src/components/fx/XpBurstLayer';
import { TourLayer } from './src/components/tour/TourLayer';
import { refreshReminders } from './src/notifications/reminders';
import { loadLocalState } from './src/storage/localStore';
import { startAccountSync } from './src/online/account';
import type { ExperienceLevel } from './src/navigation/types';
import { loadLanguage } from './src/i18n';
import { loadBilling } from './src/billing/billing';
import { startTutoringSync } from './src/online/tutoring';
import { refreshSchoolPass } from './src/online/school';

export default function App() {
  const [ready, setReady] = useState(false);
  const [startRoute, setStartRoute] = useState<'Welcome' | 'Home'>('Welcome');
  const [startLevel, setStartLevel] = useState<ExperienceLevel>('beginner');
  // Keys become the family names the Text component asks for (theme FONT_FILES).
  const [fontsLoaded, fontError] = useFonts({
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Figtree_800ExtraBold,
    BricolageGrotesque_500Medium,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
  });

  // The page behind the phone-width frame on web.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.body.style.backgroundColor = colors.bg;
  }, []);

  // Join the practice room (no-op offline; it just keeps retrying quietly).
  useEffect(() => {
    void startPresence().catch(() => {});
  }, []);

  // Count this install once on the teacher dashboard (store builds only).
  useEffect(() => {
    void reportInstall();
  }, []);

  // Re-plan the week's practice reminders from today's state.
  useEffect(() => {
    void refreshReminders();
  }, []);

  // A signed-in device syncs with its account before the first screen reads
  // state, but a slow network never holds the app on the spinner for long.
  useEffect(() => {
    const sync = startAccountSync();
    void loadBilling().then(() => {
      startTutoringSync();
      // A school that left, or a pass that ran out, stops counting.
      void refreshSchoolPass();
    });
    void Promise.all([sync.catch(() => {}), loadLanguage()]).then(loadLocalState).then((state) => {
      if (state.onboardingComplete && state.level) {
        setStartRoute('Home');
        setStartLevel(state.level);
      }
      setReady(true);
    });
  }, []);

  // A font that fails to load falls back to the system face rather than
  // holding the app on a spinner.
  if (!ready || (!fontsLoaded && !fontError)) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      {/* On a desktop browser, keep the app phone-shaped and centred. */}
      <View style={Platform.OS === 'web' ? styles.webFrame : styles.fill}>
        <RootNavigator initialRouteName={startRoute} initialLevel={startLevel} />
        <CheerToast />
        <CaptureIndicator />
        <XpBurstLayer />
        <TourLayer />
      </View>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  webFrame: {
    flex: 1,
    width: '100%',
    maxWidth: WEB_FRAME_WIDTH,
    alignSelf: 'center',
    backgroundColor: colors.bg,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
});
