const reactNativePreset = require('@react-native/jest-preset');

module.exports = {
  preset: '@react-native/jest-preset',
  fakeTimers: {
    enableGlobally: true,
  },
  moduleNameMapper: {
    ...reactNativePreset.moduleNameMapper,
    '^react-native-reanimated$':
      '<rootDir>/src/__mocks__/react-native-reanimated.js',
  },
  setupFiles: ['./jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(?:.pnpm/)?((jest-)?react-native|@react-native(-community)?|react-navigation|@react-navigation|react-native-svg))',
  ],
};
