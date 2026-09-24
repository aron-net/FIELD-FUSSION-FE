import React from 'react';

import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {createNativeBottomTabNavigator} from '@bottom-tabs/react-navigation';

import {createNativeStackNavigator} from '@react-navigation/native-stack';

import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons/static';

import type {AppleIcon} from 'react-native-bottom-tabs';

import AccountScreen from 'auth/src/screens/AccountScreen';

import FarmMapScreen from '../screens/farms/FarmMapScreen';

import HomeScreen from '../screens/HomeScreen';

import WeatherScreen from '../screens/WeatherScreen';

import {colors} from '../theme';

type MaterialDesignIconName = React.ComponentProps<typeof Icon>['name'];

const tabIconName = (routeName: string): MaterialDesignIconName => {
  switch (routeName) {
    case 'Home':
      return 'home';
    case 'FarmMap':
      return 'map-marker';
    case 'Account':
      return 'account-circle';
    default:
      return 'home';
  }
};

const CustomTabBar = ({state, navigation}: any) => {
  return (
    <View style={styles.tabBar}>
      {state.routes.map((route: any, index: number) => {
        const isFocused = state.index === index;
        const label = route.name === 'Home'
          ? 'Home'
          : route.name === 'FarmMap'
            ? 'My Farm'
            : 'Profile';

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            onPress={onPress}
            style={[
              styles.tabItem,
              isFocused && styles.tabItemActive,
            ]}>
            <View style={[
              styles.tabIconWrap,
              isFocused && styles.tabIconWrapActive,
            ]}>
              <Icon
                name={tabIconName(route.name)}
                size={24}
                color={
                  isFocused
                    ? colors.navigationBackground
                    : colors.navigationInactive
                }
              />
            </View>
            <Text
              style={[
                styles.tabLabel,
                isFocused && styles.tabLabelActive,
              ]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

/*
 * HOME STACK
 *
 * Home tab
 * ├── HomeMain
 * └── Weather
 */
export type HomeStackParamList = {
  HomeMain: undefined;
  Weather: undefined;
};

const HomeStack =
  createNativeStackNavigator<HomeStackParamList>();

const HomeStackScreen = () => (
  <HomeStack.Navigator
    screenOptions={{
      headerShown: false,
      contentStyle: {
        backgroundColor: colors.background,
      },
    }}>
    <HomeStack.Screen
      name="HomeMain"
      component={HomeScreen}
    />

    <HomeStack.Screen
      name="Weather"
      component={WeatherScreen}
    />
  </HomeStack.Navigator>
);

/*
 * ACCOUNT STACK
 */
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
      options={{
        title: 'Account',
      }}
    />
  </AccountStack.Navigator>
);

/*
 * BOTTOM TABS
 */
export type TabsParamList = {
  Home: undefined;
  FarmMap: undefined;
  Account: undefined;
};

const Tabs = createNativeBottomTabNavigator<TabsParamList>();

const TabsNavigator = () => {
  return (
    <Tabs.Navigator
      tabBar={CustomTabBar}
      screenOptions={{
        sceneStyle: {
          backgroundColor: colors.background,
        },
      }}>

      {/* HOME */}
      <Tabs.Screen
        name="Home"
        component={HomeStackScreen}
        options={{
          title: 'Home',
        }}
      />

      {/* FARM MAP */}
      <Tabs.Screen
        name="FarmMap"
        component={FarmMapScreen}
        options={{
          title: 'My Farm',
        }}
      />

      {/* ACCOUNT */}
      <Tabs.Screen
        name="Account"
        component={AccountStackScreen}
        options={{
          title: 'Profile',
        }}
      />

    </Tabs.Navigator>
  );
};

export default TabsNavigator;

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.navigationBackground,
    width: '92%',
    alignSelf: 'center',
    marginBottom: 12,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    borderRadius: 26,
    minHeight: 82,
    overflow: 'hidden',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 58,
  },
  tabItemActive: {
    transform: [{translateY: 0}],
  },
  tabIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    marginBottom: 4,
  },
  tabIconWrapActive: {
    backgroundColor: '#D9D1F9',
  },
  tabLabel: {
    color: colors.navigationInactive,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  tabLabelActive: {
    color: colors.navigationActive,
  },
});
