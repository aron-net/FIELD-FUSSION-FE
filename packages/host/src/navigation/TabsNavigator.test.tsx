import React from 'react';
import renderer, {act, type ReactTestRenderer} from 'react-test-renderer';
import {SafeAreaProvider} from 'react-native-safe-area-context';

jest.doMock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    getCurrentPosition: jest.fn(),
    requestAuthorization: jest.fn(),
  },
}));

jest.doMock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.doMock('@bottom-tabs/react-navigation', () => {
  const ReactRuntime = require('react');
  const {View} = require('react-native');
  const {SafeAreaInsetsContext} = require('react-native-safe-area-context');

  const routes = [
    {key: 'home', name: 'Home'},
    {key: 'farm', name: 'Farm'},
    {key: 'marketplace', name: 'Marketplace'},
    {key: 'activities', name: 'Activities'},
    {key: 'account', name: 'Account'},
  ];
  type TabBarProps = {
    state: {index: number; routes: typeof routes};
    navigation: {
      emit: () => {defaultPrevented: boolean};
      navigate: jest.Mock;
    };
    descriptors: Record<string, never>;
  };
  type NavigatorProps = {
    children?: React.ReactNode;
    tabBar?: (props: TabBarProps) => React.ReactNode;
  };

  return {
    createNativeBottomTabNavigator: () => ({
      Navigator: ({children, tabBar}: NavigatorProps) =>
        ReactRuntime.createElement(SafeAreaInsetsContext.Consumer, null, () =>
          ReactRuntime.createElement(
            View,
            null,
            tabBar?.({
              state: {index: 0, routes},
              navigation: {
                emit: () => ({defaultPrevented: false}),
                navigate: jest.fn(),
              },
              descriptors: {},
            }),
            children,
          ),
        ),
      Screen: () => null,
    }),
    useBottomTabBarHeight: () => 0,
  };
});

const LanguageProvider = require('../providers/LanguageProvider').default;
const TabsNavigator = require('./TabsNavigator').default;

it('renders the custom tab bar callback as a component with valid hooks', async () => {
  let tree: ReactTestRenderer;

  await act(async () => {
    tree = renderer.create(
      <SafeAreaProvider
        initialMetrics={{
          frame: {x: 0, y: 0, width: 400, height: 800},
          insets: {top: 0, right: 0, bottom: 0, left: 0},
        }}>
        <LanguageProvider>
          <TabsNavigator />
        </LanguageProvider>
      </SafeAreaProvider>,
    );
    await Promise.resolve();
  });

  expect(
    tree!.root.findAll(node => node.props.children === 'Home'),
  ).not.toHaveLength(0);
  expect(
    tree!.root.findAll(node => node.props.children === 'Profile'),
  ).not.toHaveLength(0);
  act(() => tree!.unmount());
});
