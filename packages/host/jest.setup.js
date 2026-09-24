import 'react-native-gesture-handler/jestSetup';

// react-native-reanimated v4 has no bundled jest mock and its real entry point
// loads react-native-worklets, which throws outside a native runtime. Mock the
// handful of APIs the shared SDK's useFlashAnimation actually uses.
jest.mock('react-native-reanimated', () => ({
  useSharedValue: initial => ({value: initial}),
  useAnimatedStyle: factory => factory(),
  interpolateColor: (_value, _input, output) => output[0],
  withTiming: toValue => toValue,
  withSequence: (...steps) => steps[steps.length - 1],
}));

jest.mock('@bottom-tabs/react-navigation', () => {
  const React = require('react');
  const {View} = require('react-native');
  const createNativeBottomTabNavigator = () => ({
    Navigator: ({children}) => React.createElement(View, null, children),
    Screen: ({component: Component}) => React.createElement(Component),
  });
  return {createNativeBottomTabNavigator};
});

jest.mock('react-native-bootsplash', () => {
  return {
    hide: jest.fn().mockResolvedValue(),
    isVisible: jest.fn().mockResolvedValue(false),
    useHideAnimation: jest.fn().mockReturnValue({
      container: {},
      logo: {source: 0},
      brand: {source: 0},
    }),
  };
});

jest.mock('react-native-webview', () => {
  const React = require('react');
  const {View} = require('react-native');

  return {
    WebView: props => React.createElement(View, props),
  };
});

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn().mockResolvedValue({
    isConnected: false,
    isInternetReachable: false,
  }),
  addEventListener: jest.fn(() => jest.fn()),
}));

jest.mock('@callstack/repack/client', () => ({
  Federated: {
    importModule: jest.fn((container, module) => {
      if (container === 'auth') {
        const authMock = require('../auth/mocks/federated');
        return Promise.resolve(authMock.default(module));
      }
      throw new Error('jest.setup.js: unknown container: ' + container);
    }),
  },
}));
