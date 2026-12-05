import React, { useEffect } from 'react';
import { createNavigationContainerRef, DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { ExperienceLevel, RootStackParamList } from './types';
import { colors } from '../theme/theme';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { LevelCheckScreen } from '../screens/LevelCheckScreen';
import { ClarinetSelectScreen } from '../screens/ClarinetSelectScreen';
import { WelcomeScreen } from '../screens/WelcomeScreen';
import { SchoolScreen } from '../screens/SchoolScreen';
import { MainTabs } from './MainTabs';
import { InstrumentCourseScreen } from '../screens/InstrumentCourseScreen';
import { AssemblyScreen } from '../screens/AssemblyScreen';
import { SongDetailScreen } from '../screens/SongDetailScreen';
import { CoachScreen } from '../screens/CoachScreen';
import { GuideScreen } from '../screens/GuideScreen';
import { SyllabusScreen } from '../screens/SyllabusScreen';
import { PlanSetupScreen } from '../screens/PlanSetupScreen';
import { MetronomeScreen } from '../screens/MetronomeScreen';
import { LongToneScreen } from '../screens/LongToneScreen';
import { TunerScreen } from '../screens/TunerScreen';
import { WarmUpScreen } from '../screens/WarmUpScreen';
import { PracticeScreen } from '../screens/PracticeScreen';
import { ResultScreen } from '../screens/ResultScreen';
import { FingerCalibrationScreen } from '../screens/FingerCalibrationScreen';
import { PieceScreen } from '../screens/PieceScreen';
import { PracticeRoomScreen } from '../screens/PracticeRoomScreen';
import { ImportScoreScreen } from '../screens/ImportScoreScreen';
import { MyScoreScreen } from '../screens/MyScoreScreen';
import { ShopScreen } from '../screens/ShopScreen';
import { CollectionScreen } from '../screens/CollectionScreen';
import { AccountScreen } from '../screens/AccountScreen';

import { CreditsScreen } from '../screens/CreditsScreen';
import { SupportScreen } from '../screens/SupportScreen';
import { PrivacyScreen } from '../screens/PrivacyScreen';
import { AccountManageScreen } from '../screens/AccountManageScreen';
import { AdminScreen } from '../screens/AdminScreen';
import { AdminUserScreen } from '../screens/AdminUserScreen';
import { PaywallScreen } from '../screens/PaywallScreen';
import { PaymentMethodsScreen } from '../screens/PaymentMethodsScreen';
import { TutoringScreen } from '../screens/TutoringScreen';
import { LanguageScreen } from '../screens/LanguageScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Plain pages (lists, forms, settings) go back with a right swipe that starts
 * anywhere, not just at the screen's edge. Pages with their own sideways
 * drags (the score, the 3D clarinet, sliders) keep the edge-only swipe so
 * the two don't fight. iOS only; Android has its system back gesture.
 */
const FULL_SWIPE = { fullScreenGestureEnabled: true } as const;
const navigationRef = createNavigationContainerRef<RootStackParamList>();

/** Development only: a script on the dev machine can drive the app (see dev/remote.ts). */
function useDevRemote() {
  useEffect(() => {
    if (!__DEV__) return;
    let stop: (() => void) | undefined;
    void import('../dev/remote').then((m) => {
      stop = m.startDevRemote(navigationRef);
    });
    return () => stop?.();
  }, []);
}

interface RootNavigatorProps {
  /** Returning users with a completed onboarding skip straight to Home. */
  initialRouteName: 'Welcome' | 'Home';
  initialLevel: ExperienceLevel;
}

export function RootNavigator({ initialRouteName, initialLevel }: RootNavigatorProps) {
  useDevRemote();
  return (
    <NavigationContainer
      ref={navigationRef}
      theme={{
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: colors.warmBg,
          card: colors.bgRaise,
          text: colors.textHi,
          border: colors.line,
          primary: colors.accent,
        },
      }}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName={initialRouteName}>
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="School" component={SchoolScreen} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="LevelCheck" component={LevelCheckScreen} />
        <Stack.Screen name="ClarinetSelect" component={ClarinetSelectScreen} />
        {/* The five study surfaces live in a tab bar behind the Home route. */}
        <Stack.Screen name="Home" component={MainTabs} initialParams={{ level: initialLevel }} />
        <Stack.Screen name="Syllabus" component={SyllabusScreen} options={FULL_SWIPE} />
        <Stack.Screen name="PlanSetup" component={PlanSetupScreen} options={FULL_SWIPE} />
        <Stack.Screen name="InstrumentCourse" component={InstrumentCourseScreen} />
        <Stack.Screen name="Assembly" component={AssemblyScreen} />
        <Stack.Screen name="Metronome" component={MetronomeScreen} />
        <Stack.Screen name="LongTone" component={LongToneScreen} />
        <Stack.Screen name="Tuner" component={TunerScreen} />
        <Stack.Screen name="WarmUp" component={WarmUpScreen} />
        <Stack.Screen name="SongDetail" component={SongDetailScreen} />
        <Stack.Screen name="ImportScore" component={ImportScoreScreen} />
        <Stack.Screen name="MyScore" component={MyScoreScreen} />
        <Stack.Screen name="Shop" component={ShopScreen} options={FULL_SWIPE} />
        <Stack.Screen name="Collection" component={CollectionScreen} />
        <Stack.Screen name="Piece" component={PieceScreen} />
        <Stack.Screen name="PracticeRoom" component={PracticeRoomScreen} />
        <Stack.Screen name="Account" component={AccountScreen} options={FULL_SWIPE} />
        <Stack.Screen name="Admin" component={AdminScreen} options={FULL_SWIPE} />
        <Stack.Screen name="AdminUser" component={AdminUserScreen} options={FULL_SWIPE} />
        <Stack.Screen name="Privacy" component={PrivacyScreen} options={FULL_SWIPE} />
        <Stack.Screen name="Support" component={SupportScreen} options={FULL_SWIPE} />
        <Stack.Screen name="Credits" component={CreditsScreen} options={FULL_SWIPE} />
        <Stack.Screen name="AccountManage" component={AccountManageScreen} options={FULL_SWIPE} />
        <Stack.Screen name="Guide" component={GuideScreen} options={FULL_SWIPE} />
        <Stack.Screen name="Paywall" component={PaywallScreen} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="PaymentMethods" component={PaymentMethodsScreen} options={FULL_SWIPE} />
        <Stack.Screen name="Tutoring" component={TutoringScreen} options={FULL_SWIPE} />
        <Stack.Screen name="Language" component={LanguageScreen} options={FULL_SWIPE} />
        <Stack.Screen
          name="Coach"
          component={CoachScreen}
          options={{ presentation: 'modal', animation: 'fade_from_bottom' }}
        />
        <Stack.Screen name="Practice" component={PracticeScreen} />
        <Stack.Screen name="FingerCalibration" component={FingerCalibrationScreen} />
        <Stack.Screen name="Result" component={ResultScreen} options={{ gestureEnabled: false }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
