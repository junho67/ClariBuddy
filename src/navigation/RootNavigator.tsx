import React from 'react';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { ExperienceLevel, RootStackParamList } from './types';
import { colors } from '../theme/theme';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { LevelCheckScreen } from '../screens/LevelCheckScreen';
import { ClarinetSelectScreen } from '../screens/ClarinetSelectScreen';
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
import { PracticeScreen } from '../screens/PracticeScreen';
import { ResultScreen } from '../screens/ResultScreen';
import { FingerCalibrationScreen } from '../screens/FingerCalibrationScreen';
import { PieceScreen } from '../screens/PieceScreen';
import { PracticeRoomScreen } from '../screens/PracticeRoomScreen';
import { ImportScoreScreen } from '../screens/ImportScoreScreen';
import { MyScoreScreen } from '../screens/MyScoreScreen';
import { ShopScreen } from '../screens/ShopScreen';
import { CollectionScreen } from '../screens/CollectionScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

interface RootNavigatorProps {
  /** Returning users with a completed onboarding skip straight to Home. */
  initialRouteName: 'Onboarding' | 'Home';
  initialLevel: ExperienceLevel;
}

export function RootNavigator({ initialRouteName, initialLevel }: RootNavigatorProps) {
  return (
    <NavigationContainer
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
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="LevelCheck" component={LevelCheckScreen} />
        <Stack.Screen name="ClarinetSelect" component={ClarinetSelectScreen} />
        {/* The five study surfaces live in a tab bar behind the Home route. */}
        <Stack.Screen name="Home" component={MainTabs} initialParams={{ level: initialLevel }} />
        <Stack.Screen name="Syllabus" component={SyllabusScreen} />
        <Stack.Screen name="PlanSetup" component={PlanSetupScreen} />
        <Stack.Screen name="InstrumentCourse" component={InstrumentCourseScreen} />
        <Stack.Screen name="Assembly" component={AssemblyScreen} />
        <Stack.Screen name="Metronome" component={MetronomeScreen} />
        <Stack.Screen name="LongTone" component={LongToneScreen} />
        <Stack.Screen name="SongDetail" component={SongDetailScreen} />
        <Stack.Screen name="ImportScore" component={ImportScoreScreen} />
        <Stack.Screen name="MyScore" component={MyScoreScreen} />
        <Stack.Screen name="Shop" component={ShopScreen} />
        <Stack.Screen name="Collection" component={CollectionScreen} />
        <Stack.Screen name="Piece" component={PieceScreen} />
        <Stack.Screen name="PracticeRoom" component={PracticeRoomScreen} />
        <Stack.Screen name="Guide" component={GuideScreen} />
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
