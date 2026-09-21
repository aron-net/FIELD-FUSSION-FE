import React from 'react';

import { Platform } from 'react-native';

import { createNativeBottomTabNavigator } from '@bottom-tabs/react-navigation';

import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { MaterialDesignIcons as Icon } from '@react-native-vector-icons/material-design-icons/static';

import type { AppleIcon } from 'react-native-bottom-tabs';

import AccountScreen from 'auth/src/screens/AccountScreen';

import FarmLogsScreen from '../screens/FarmLogsScreen';

import HomeScreen from '../screens/HomeScreen';

import { colors } from '../theme';

type MaterialDesignIconName =
  React.ComponentProps<typeof Icon>['name'];

const tabIcon =
  (
    sfSymbol: AppleIcon['sfSymbol'],
    materialIconName: MaterialDesignIconName,
  ) =>
    ({ focused }: { focused: boolean }) =>
      Platform.OS === 'ios'
        ? { sfSymbol }
        : Icon.getImageSourceSync(
          materialIconName,
          24,
          focused
            ? colors.primary
            : colors.secondary,
        );

const AccountStack =
  createNativeStackNavigator();

const AccountStackScreen = () => (
  <AccountStack.Navigator
    screenOptions={{
      headerStyle: {
        backgroundColor: colors.background,
      },
      headerTintColor: colors.onBackground,
      headerTitleStyle: {
        color: colors.onBackground,
      },
      contentStyle: {
        backgroundColor: colors.background,
      },
    }}>
    <AccountStack.Screen
      name="AccountMain"
      component={AccountScreen}
      options={{ title: 'Account' }}
    />
  </AccountStack.Navigator>
);

export type TabsParamList = {
  Home: undefined;
  FarmLogs: undefined;
  Account: undefined;
};

const Tabs =
  createNativeBottomTabNavigator<TabsParamList>();

const TabsNavigator = () => {
  return (
    <Tabs.Navigator
      translucent={false}
      tabBarStyle={{
        backgroundColor: colors.surface,
      }}
      tabBarActiveTintColor={colors.primary}
      tabBarInactiveTintColor={colors.secondary}
      screenOptions={{
        sceneStyle: {
          backgroundColor: colors.background,
        },
      }}>
      <Tabs.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: 'Home',
          tabBarIcon: tabIcon(
            'house.fill',
            'home',
          ),
        }}
      />
      <Tabs.Screen
        name="FarmLogs"
        component={FarmLogsScreen}
        options={{
          title: 'My Farm',
          tabBarIcon: tabIcon(
            'text.justify.left',
            'format-list-bulleted',
          ),
        }}
      />

      <Tabs.Screen
        name="Account"
        component={AccountStackScreen}
        options={{
          title: 'Profile',
          tabBarIcon: tabIcon(
            'person.crop.circle',
            'account-circle',
          ),
        }}
      />
    </Tabs.Navigator>
  );
};

export default TabsNavigator;
