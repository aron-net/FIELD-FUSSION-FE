import React from 'react';
import renderer, {act, type ReactTestRenderer} from 'react-test-renderer';

const mockKeychainState: {password: string | null} = {password: null};
const mockLogin = jest.fn();
const mockInitNetworkSyncListener = jest.fn(() => jest.fn());
const mockProcessSyncQueue = jest.fn().mockResolvedValue(true);

jest.doMock('react-native-keychain', () => ({
  getGenericPassword: jest.fn(async () =>
    mockKeychainState.password
      ? {username: 'ezyfarm', password: mockKeychainState.password}
      : false,
  ),
  setGenericPassword: jest.fn(async (username, password) => {
    mockKeychainState.password = password;
    return true;
  }),
  resetGenericPassword: jest.fn(async () => {
    mockKeychainState.password = null;
    return true;
  }),
}));

jest.doMock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.doMock('../../../auth/src/services/AuthApi', () => ({
  login: mockLogin,
}));

jest.doMock('../database/syncQueue', () => ({
  initNetworkSyncListener: mockInitNetworkSyncListener,
  processSyncQueue: mockProcessSyncQueue,
}));

jest.doMock('../navigation/TabsNavigator', () => {
  const ReactRuntime = require('react');
  const {Pressable, Text, View} = require('react-native');
  const {useAuth} = require('auth/src/contexts/AuthContext');
  const HomeScreen = require('../screens/HomeScreen').default;

  const TestTabsNavigator = () => {
    const {signOut} = useAuth();

    return ReactRuntime.createElement(
      View,
      {testID: 'authenticated-main-navigator'},
      ReactRuntime.createElement(HomeScreen),
      ReactRuntime.createElement(
        Pressable,
        {
          accessibilityRole: 'button',
          accessibilityLabel: 'Test sign out',
          onPress: signOut,
        },
        ReactRuntime.createElement(Text, null, 'Test sign out'),
      ),
    );
  };

  return {__esModule: true, default: TestTabsNavigator};
});

jest.doMock('../../../auth/src/services/NetworkService', () => ({
  __esModule: true,
  default: {shared: {isOnline: jest.fn().mockResolvedValue(true)}},
}));

jest.doMock('../services/WeatherStorageService', () => ({
  __esModule: true,
  default: {
    shared: {
      getWeather: jest.fn().mockResolvedValue(null),
      saveWeather: jest.fn().mockResolvedValue(undefined),
    },
  },
}));

jest.doMock('../services/aiApi', () => ({
  buildWeatherContext: jest.fn(),
  getDailyFarmAdvice: jest.fn().mockResolvedValue({advice: 'Mock advice'}),
  getSoilProfile: jest.fn().mockResolvedValue(null),
}));

jest.doMock('../services/farmApi', () => ({
  getFarms: jest.fn().mockResolvedValue([]),
}));

jest.doMock('../services/farmLocation', () => ({
  getFarmDeviceLocation: jest
    .fn()
    .mockResolvedValue({latitude: 0, longitude: 0}),
}));

jest.doMock('../services/productionApi', () => ({
  getActivities: jest.fn().mockResolvedValue([]),
  getCrops: jest.fn().mockResolvedValue([]),
  getHarvests: jest.fn().mockResolvedValue([]),
  getFarmName: jest.fn().mockResolvedValue('Mock Farm'),
}));

jest.doMock('../services/marketplaceApi', () => ({
  getMarketplaceProducts: jest.fn().mockResolvedValue([]),
}));

jest.doMock('../services/weatherApi', () => ({
  getWeather: jest.fn().mockResolvedValue({
    data: {current: {temperature: 24}, hourly: [], daily: []},
  }),
}));

const App = require('../App').default;

const session = {
  token: 'mock-access-token',
  user: {
    id: 'mock-farmer',
    firstName: 'Sample',
    lastName: 'Farmer',
    phoneNumber: '+256700000000',
    role: 'FARMER',
  },
};

const flushPromises = async () => {
  for (let index = 0; index < 12; index += 1) {
    await Promise.resolve();
  }
};

const mountApp = async () => {
  let tree: ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<App />);
    await flushPromises();
  });
  return tree!;
};

const submitLogin = async (tree: ReactTestRenderer) => {
  await act(async () => {
    tree.root
      .findByProps({accessibilityLabel: 'Phone number'})
      .props.onChangeText('700000001');
    tree.root
      .findByProps({accessibilityLabel: 'PIN'})
      .props.onChangeText('1234');
  });

  await act(async () => {
    await tree.root
      .findByProps({accessibilityLabel: 'Sign in'})
      .props.onPress();
    await flushPromises();
  });
};

const getRenderedText = (tree: ReactTestRenderer) =>
  tree.root
    .findAll(node => typeof node.props.children === 'string')
    .map(node => node.props.children)
    .join(' ');

describe('mocked authenticated app flow', () => {
  beforeEach(() => {
    mockKeychainState.password = null;
    mockLogin.mockReset();
    mockInitNetworkSyncListener.mockClear();
    mockProcessSyncQueue.mockClear();
  });

  it('stores a successful session, mounts authenticated navigation and Home, then signs out', async () => {
    mockLogin.mockResolvedValue(session);
    const tree = await mountApp();

    expect(tree.root.findByProps({accessibilityLabel: 'Sign in'})).toBeTruthy();

    await submitLogin(tree);

    expect(mockLogin).toHaveBeenCalledTimes(1);
    expect(mockKeychainState.password).not.toBeNull();
    expect(JSON.parse(mockKeychainState.password ?? 'null')).toEqual({
      token: session.token,
      user: session.user,
    });
    expect(mockInitNetworkSyncListener).toHaveBeenCalledTimes(1);
    expect(mockProcessSyncQueue).toHaveBeenCalledTimes(1);
    expect(
      tree.root.findByProps({testID: 'authenticated-main-navigator'}),
    ).toBeTruthy();
    expect(getRenderedText(tree)).toContain('Sample');
    expect(getRenderedText(tree)).not.toContain('Failed to load AuthProvider');

    await act(async () => {
      await tree.root
        .findByProps({accessibilityLabel: 'Test sign out'})
        .props.onPress();
      await flushPromises();
    });

    expect(mockKeychainState.password).toBeNull();
    expect(tree.root.findByProps({accessibilityLabel: 'Sign in'})).toBeTruthy();
    expect(
      tree.root.findAllByProps({testID: 'authenticated-main-navigator'}),
    ).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('keeps the sign-in screen mounted when mocked login fails', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    mockLogin.mockRejectedValue(new Error('Synthetic login rejected.'));
    const tree = await mountApp();

    await submitLogin(tree);

    expect(tree.root.findByProps({accessibilityLabel: 'Sign in'})).toBeTruthy();
    expect(
      tree.root.findAllByProps({testID: 'authenticated-main-navigator'}),
    ).toHaveLength(0);
    expect(getRenderedText(tree)).toContain('Synthetic login rejected.');
    expect(mockKeychainState.password).toBeNull();

    act(() => tree.unmount());
    consoleError.mockRestore();
  });
});
