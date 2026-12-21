import React from 'react';
import renderer, {act, type ReactTestRenderer} from 'react-test-renderer';

import WeatherScreen from './WeatherScreen';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    popToTop: jest.fn(),
    getParent: () => ({navigate: jest.fn()}),
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, right: 0, bottom: 0, left: 0}),
}));

jest.mock('super-app-showcase-sdk', () => {
  const {Text} = jest.requireActual('react-native');
  return {
    ...jest.requireActual('super-app-showcase-sdk'),
    LocalizedText: Text,
  };
});

jest.mock('auth/src/services/NetworkService', () => ({
  __esModule: true,
  default: {shared: {isOnline: jest.fn().mockResolvedValue(true)}},
}));

jest.mock('../services/WeatherStorageService', () => ({
  __esModule: true,
  default: {
    shared: {
      getWeather: jest.fn().mockResolvedValue(null),
      saveWeather: jest.fn().mockResolvedValue(undefined),
    },
  },
}));

jest.mock('../services/farmLocation', () => ({
  getFarmDeviceLocation: jest
    .fn()
    .mockRejectedValue(new Error('Location permission was denied.')),
}));

jest.mock('../services/weatherApi', () => ({
  getWeather: jest.fn(),
}));

const flushPromises = async () => {
  for (let index = 0; index < 8; index += 1) {
    await Promise.resolve();
  }
};

describe('WeatherScreen browser fallback accessibility', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('exposes fallback actions as labelled, focusable buttons', async () => {
    let tree: ReactTestRenderer;
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    await act(async () => {
      tree = renderer.create(<WeatherScreen />);
      await flushPromises();
    });

    const actionLabels = [
      'Open location settings',
      'Try again',
      'Go back',
    ];
    const actions = tree!.root.findAll(
      node =>
        actionLabels.includes(node.props.accessibilityLabel) &&
        node.props.accessibilityRole === 'button' &&
        node.props.focusable === true &&
        typeof node.props.onPress === 'function',
    );

    expect(
      new Set(actions.map(action => action.props.accessibilityLabel)),
    ).toEqual(new Set(actionLabels));

    act(() => tree!.unmount());
  });
});
