import React, {useState} from 'react';

import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {LocalizedText as Text, useAppLanguage} from 'super-app-showcase-sdk';

import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {
  createNativeBottomTabNavigator,
  type BottomTabBarProps,
} from '@bottom-tabs/react-navigation';

import {createNativeStackNavigator} from '@react-navigation/native-stack';
import type {NavigatorScreenParams} from '@react-navigation/native';

import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons/static';

import AccountScreen from 'auth/src/screens/AccountScreen';

import CreateFarmScreen from '../screens/farms/CreateFarmScreen';

import FarmMapScreen from '../screens/farms/FarmMapScreen';

import AssistantScreen from '../screens/AssistantScreen';

import FarmLogsScreen from '../screens/FarmLogsScreen';

import HomeScreen from '../screens/HomeScreen';

import MarketplaceScreen from '../screens/MarketplaceScreen';

import WeatherScreen from '../screens/WeatherScreen';

import type {AiContext} from '../services/aiApi';

import RecordsNavigator from './RecordsNavigator';
import type {RecordsStackParamList} from './RecordsNavigator';

import {colors} from '../theme';

type MaterialDesignIconName = React.ComponentProps<typeof Icon>['name'];

type QuickAction = {
  title: string;
  description: string;
  icon: MaterialDesignIconName;
  onPress: () => void;
};

/*
 * TAB ICONS
 */
const tabIconName = (routeName: string): MaterialDesignIconName => {
  switch (routeName) {
    case 'Home':
      return 'home';

    case 'Farm':
      return 'map-marker';

    case 'Marketplace':
      return 'storefront';

    case 'Activities':
      return 'clipboard-text-clock-outline';

    case 'Account':
      return 'account-circle';

    default:
      return 'home';
  }
};

/*
 * CUSTOM TAB BAR
 */
const CustomTabBar = ({state, navigation}: BottomTabBarProps) => {
  const {t} = useAppLanguage();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const isDesktopWeb = Platform.OS === 'web' && width >= 1024;
  const tabBarInsetStyles = {
    paddingBottom: Math.max(insets.bottom, isDesktopWeb ? 16 : 8),
    paddingTop: isDesktopWeb ? Math.max(insets.top, 20) : 8,
    paddingLeft: isDesktopWeb ? Math.max(insets.left, 12) : 8,
  };
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const activeTab = state.routes[state.index ?? 0];
  const nestedState = activeTab?.state;
  const nestedRoute = nestedState?.routes?.[nestedState.index ?? 0];

  if (nestedRoute?.name === 'Assistant') {
    return null;
  }

  const quickActions: QuickAction[] = [
    {
      title: 'Add a farm',
      description: 'Create or update your farm profile',
      icon: 'map-marker-plus-outline',
      onPress: () => {
        setQuickActionsOpen(false);
        navigation.navigate('Farm', {
          screen: 'CreateFarm',
          params: {},
        });
      },
    },
    {
      title: 'Log farm activity',
      description: 'Save a farm task and sync it later',
      icon: 'clipboard-edit-outline',
      onPress: () => {
        setQuickActionsOpen(false);
        navigation.navigate('Activities', {screen: 'ActivityLog'});
      },
    },
    {
      title: 'Record crops or harvest',
      description: 'Save crop and harvest records to your farm account',
      icon: 'sprout',
      onPress: () => {
        setQuickActionsOpen(false);
        navigation.navigate('Activities', {screen: 'RecordsHome'});
      },
    },
    {
      title: 'Browse the market',
      description: 'Explore produce, inputs and equipment',
      icon: 'storefront-outline',
      onPress: () => {
        setQuickActionsOpen(false);
        navigation.navigate('Marketplace');
      },
    },
  ];

  return (
    <>
      <View
        style={[
          styles.tabBar,
          isDesktopWeb && styles.desktopTabBar,
          tabBarInsetStyles,
        ]}>
        {isDesktopWeb ? (
          <View style={styles.desktopBrand}>
            <Text style={styles.desktopBrandName}>EzyFarm</Text>
            <Text style={styles.desktopBrandSubtitle}>Farm workspace</Text>
          </View>
        ) : null}
        {state.routes.map((route: any, index: number) => {
          const isFocused = state.index === index;

          const label =
            route.name === 'Home'
              ? 'Home'
              : route.name === 'Farm'
                ? 'My Farms'
                : route.name === 'Marketplace'
                  ? 'Market'
                  : route.name === 'Activities'
                    ? 'Activities'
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

          const tabItem = (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{selected: isFocused}}
              onPress={onPress}
              style={[
                styles.tabItem,
                isFocused && styles.tabItemActive,
                isDesktopWeb && styles.desktopTabItem,
              ]}>
              <View
                style={[
                  styles.tabIconWrap,
                  isFocused && styles.tabIconWrapActive,
                  isDesktopWeb && styles.desktopTabIconWrap,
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
                  isDesktopWeb && styles.desktopTabLabel,
                ]}>
                {t(label)}
              </Text>
            </Pressable>
          );

          return route.name === 'Farm' ? (
            <React.Fragment key={route.key}>
              {tabItem}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open farm quick actions"
                accessibilityState={{expanded: quickActionsOpen}}
                onPress={() => setQuickActionsOpen(true)}
                style={[
                  styles.quickActionTab,
                  isDesktopWeb && styles.desktopQuickActionTab,
                ]}>
                <View
                  style={[
                    styles.quickActionButton,
                    isDesktopWeb && styles.desktopQuickActionButton,
                  ]}>
                  <Icon name="plus" size={27} color={colors.onPrimary} />
                </View>
                {isDesktopWeb ? (
                  <Text style={styles.desktopQuickActionLabel}>
                    Quick actions
                  </Text>
                ) : null}
              </Pressable>
            </React.Fragment>
          ) : (
            tabItem
          );
        })}
      </View>
      <Modal
        animationType="slide"
        transparent
        visible={quickActionsOpen}
        onRequestClose={() => setQuickActionsOpen(false)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close quick actions"
          onPress={() => setQuickActionsOpen(false)}
          style={[
            styles.modalBackdrop,
            isDesktopWeb && styles.desktopModalBackdrop,
          ]}>
          <Pressable
            onPress={event => event.stopPropagation()}
            style={[
              styles.quickActionsSheet,
              isDesktopWeb && styles.desktopQuickActionsSheet,
              {paddingBottom: Math.max(insets.bottom, 20)},
            ]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeading}>
              <View>
                <Text style={styles.sheetTitle}>Quick actions</Text>
                <Text style={styles.sheetSubtitle}>
                  What would you like to do?
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close quick actions"
                onPress={() => setQuickActionsOpen(false)}
                style={styles.closeButton}>
                <Icon name="close" size={22} color={colors.onSurface} />
              </Pressable>
            </View>
            {quickActions.map(action => (
              <Pressable
                key={action.title}
                accessibilityRole="button"
                onPress={action.onPress}
                style={({pressed}) => [
                  styles.quickActionRow,
                  pressed && styles.quickActionRowPressed,
                ]}>
                <View style={styles.quickActionIcon}>
                  <Icon name={action.icon} size={23} color={colors.primary} />
                </View>
                <View style={styles.quickActionCopy}>
                  <Text style={styles.quickActionTitle}>{action.title}</Text>
                  <Text style={styles.quickActionDescription}>
                    {action.description}
                  </Text>
                </View>
                <Icon
                  name="chevron-right"
                  size={21}
                  color={colors.secondaryText}
                />
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

const renderCustomTabBar = (props: BottomTabBarProps) => (
  <CustomTabBar {...props} />
);

/*
 * HOME STACK
 *
 * Home
 * ├── HomeMain
 * └── Weather
 * └── FarmLogs
 */
export type HomeStackParamList = {
  HomeMain: undefined;
  Weather: undefined;
  FarmLogs: undefined;
  Assistant: {context: AiContext};
};

const HomeStack = createNativeStackNavigator<HomeStackParamList>();

const HomeStackScreen = () => {
  const {t} = useAppLanguage();
  return (
    <HomeStack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}>
      <HomeStack.Screen name="HomeMain" component={HomeScreen} />

      <HomeStack.Screen name="Weather" component={WeatherScreen} />

      <HomeStack.Screen
        name="FarmLogs"
        component={FarmLogsScreen}
        options={{headerShown: true, title: t('Farm activity log')}}
      />

      <HomeStack.Screen name="Assistant" component={AssistantScreen} />
    </HomeStack.Navigator>
  );
};

/*
 * FARM STACK
 *
 * My Farm
 * ├── FarmMap
 * └── CreateFarm
 */
export type FarmStackParamList = {
  FarmMap: undefined;
  CreateFarm: {
    farmId?: string;
    apiWarning?: string;
  };
};

const FarmStack = createNativeStackNavigator<FarmStackParamList>();

const FarmStackScreen = () => (
  <FarmStack.Navigator
    screenOptions={{
      headerShown: false,
      contentStyle: {
        backgroundColor: colors.background,
      },
    }}>
    <FarmStack.Screen name="FarmMap" component={FarmMapScreen} />

    <FarmStack.Screen name="CreateFarm" component={CreateFarmScreen} />
  </FarmStack.Navigator>
);

/*
 * ACCOUNT STACK
 */
type AccountStackParamList = {
  AccountMain: undefined;
};
const AccountStack = createNativeStackNavigator<AccountStackParamList>();

const AccountStackScreen = () => {
  const {t} = useAppLanguage();
  return (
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
          title: t('Account'),
        }}
      />
    </AccountStack.Navigator>
  );
};

/*
 * BOTTOM TABS
 */
export type TabsParamList = {
  Home: NavigatorScreenParams<HomeStackParamList>;
  Farm: NavigatorScreenParams<FarmStackParamList>;
  Marketplace: undefined;
  Activities: NavigatorScreenParams<RecordsStackParamList>;
  Account: NavigatorScreenParams<AccountStackParamList>;
};

const Tabs = createNativeBottomTabNavigator<TabsParamList>();

const TabsNavigator = () => {
  const {t} = useAppLanguage();
  const {width} = useWindowDimensions();
  const isDesktopWeb = Platform.OS === 'web' && width >= 1024;
  const screenOptions = {
    ...(isDesktopWeb ? {tabBarPosition: 'left' as const} : {}),
    sceneStyle: {
      backgroundColor: colors.background,
    },
  };

  return (
    <Tabs.Navigator tabBar={renderCustomTabBar} screenOptions={screenOptions}>
      {/* HOME */}
      <Tabs.Screen
        name="Home"
        component={HomeStackScreen}
        options={{
          title: t('Home'),
        }}
      />

      {/* FARM */}
      <Tabs.Screen
        name="Farm"
        component={FarmStackScreen}
        options={{
          title: t('My Farms'),
        }}
      />

      <Tabs.Screen
        name="Marketplace"
        component={MarketplaceScreen}
        options={{
          title: t('Market'),
        }}
      />

      <Tabs.Screen
        name="Activities"
        component={RecordsNavigator}
        options={{
          title: t('Activities'),
        }}
      />

      {/* ACCOUNT */}
      <Tabs.Screen
        name="Account"
        component={AccountStackScreen}
        options={{
          title: t('Profile'),
        }}
      />
    </Tabs.Navigator>
  );
};

export default TabsNavigator;

/*
 * STYLES
 */
const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: colors.navigationBackground,
    width: '100%',
    paddingHorizontal: 8,
    paddingTop: 8,
    borderRadius: 0,
    minHeight: 76,
    overflow: 'hidden',
  },
  desktopTabBar: {
    alignItems: 'stretch',
    borderRightColor: colors.border,
    borderRightWidth: StyleSheet.hairlineWidth,
    flexDirection: 'column',
    height: '100%',
    justifyContent: 'flex-start',
    overflow: 'visible',
    paddingHorizontal: 12,
    width: 248,
  },
  desktopBrand: {
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 16,
    paddingBottom: 16,
    paddingHorizontal: 10,
  },
  desktopBrandName: {
    color: colors.navigationActive,
    fontSize: 20,
    fontWeight: '800',
  },
  desktopBrandSubtitle: {
    color: colors.navigationInactive,
    fontSize: 12,
    marginTop: 3,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 58,
  },
  desktopTabItem: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 0,
    flexDirection: 'row',
    justifyContent: 'flex-start',
    minHeight: 52,
    paddingHorizontal: 8,
    width: '100%',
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
    backgroundColor: colors.primarySoft,
  },
  desktopTabIconWrap: {
    height: 36,
    marginBottom: 0,
    marginRight: 10,
    width: 36,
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
  desktopTabLabel: {
    flex: 1,
    textAlign: 'left',
  },
  quickActionTab: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 58,
  },
  desktopQuickActionTab: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginTop: 8,
    minHeight: 52,
    paddingHorizontal: 8,
    width: '100%',
  },
  quickActionButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderColor: colors.background,
    borderRadius: 28,
    borderWidth: 4,
    height: 56,
    justifyContent: 'center',
    marginTop: -23,
    width: 56,
  },
  desktopQuickActionButton: {
    borderWidth: 0,
    height: 36,
    marginTop: 0,
    width: 36,
  },
  desktopQuickActionLabel: {
    color: colors.navigationInactive,
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 10,
  },
  modalBackdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.42)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  desktopModalBackdrop: {
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  quickActionsSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  desktopQuickActionsSheet: {
    alignSelf: 'center',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    maxWidth: 560,
    width: '100%',
  },
  sheetHandle: {
    alignSelf: 'center',
    backgroundColor: colors.border,
    borderRadius: 3,
    height: 5,
    marginBottom: 18,
    width: 42,
  },
  sheetHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: {
    color: colors.onSurface,
    fontSize: 20,
    fontWeight: '700',
  },
  sheetSubtitle: {
    color: colors.secondaryText,
    fontSize: 14,
    marginTop: 3,
  },
  closeButton: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  quickActionRow: {
    alignItems: 'center',
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    minHeight: 70,
    paddingVertical: 10,
  },
  quickActionRowPressed: {
    opacity: 0.65,
  },
  quickActionIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 14,
    height: 46,
    justifyContent: 'center',
    marginRight: 13,
    width: 46,
  },
  quickActionCopy: {
    flex: 1,
  },
  quickActionTitle: {
    color: colors.onSurface,
    fontSize: 15,
    fontWeight: '700',
  },
  quickActionDescription: {
    color: colors.secondaryText,
    fontSize: 12,
    marginTop: 3,
  },
});
