import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { HomeScreen } from '../screens/HomeScreen';
import { PlanScreen } from '../screens/PlanScreen';
import { BankScreen } from '../screens/BankScreen';
import { LibraryScreen } from '../screens/LibraryScreen';
import { AnalyticsScreen } from '../screens/AnalyticsScreen';
import { GlassTabBar } from './GlassTabBar';
import { SwipeBackLayout } from './TabBack';

const Tab = createBottomTabNavigator();

export function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName="HomeTab"
      // Back (the pill, a swipe, Android's back gesture) returns to the tab you came from.
      backBehavior="history"
      screenLayout={({ navigation, children }) => <SwipeBackLayout navigation={navigation}>{children}</SwipeBackLayout>}
      tabBar={(props) => <GlassTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {/* Home in the middle of the dock: Drills · Plan · Home · Songs · Stats. */}
      <Tab.Screen name="Bank" component={BankScreen} />
      <Tab.Screen name="Plan" component={PlanScreen} />
      <Tab.Screen name="HomeTab" component={HomeScreen} />
      <Tab.Screen name="Library" component={LibraryScreen} />
      <Tab.Screen name="Analytics" component={AnalyticsScreen} />
    </Tab.Navigator>
  );
}
