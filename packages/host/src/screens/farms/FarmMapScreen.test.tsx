import React from 'react';
import renderer, {
  act,
  type ReactTestInstance,
  type ReactTestRenderer,
} from 'react-test-renderer';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import FarmMapScreen from './FarmMapScreen';

jest.mock('@react-navigation/native', () => {
  const ReactRuntime = require('react');
  const navigation = {
    replace: jest.fn(),
    getParent: () => ({navigate: jest.fn()}),
  };
  return {
    useFocusEffect: (callback: () => void | (() => void)) =>
      ReactRuntime.useEffect(callback, [callback]),
    useNavigation: () => navigation,
  };
});

jest.mock('../../services/farmApi', () => ({
  getFarms: jest.fn().mockResolvedValue([
    {
      _id: 'farm-first',
      name: 'First farm',
      center: {latitude: 0.35, longitude: 32.58},
      boundary: [],
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      _id: 'farm-second',
      name: 'Second farm',
      center: {latitude: 0.36, longitude: 32.59},
      boundary: [],
      isActive: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ]),
  deleteFarm: jest.fn(),
  parseFarmCoordinates: jest.fn(),
  searchFarmPlaces: jest.fn(),
}));

jest.mock('../../services/farmLocation', () => ({
  getFarmDeviceLocation: jest.fn(),
}));

const renderedText = (node: ReactTestInstance): string =>
  node.children
    .map(child => (typeof child === 'string' ? child : renderedText(child)))
    .join('');

const flushPromises = async () => {
  for (let index = 0; index < 8; index += 1) {
    await Promise.resolve();
  }
};

it('keeps the selected farm through tile retry and reports tile recovery', async () => {
  let tree: ReactTestRenderer;

  await act(async () => {
    tree = renderer.create(
      <SafeAreaProvider
        initialMetrics={{
          frame: {x: 0, y: 0, width: 390, height: 844},
          insets: {top: 0, right: 0, bottom: 0, left: 0},
        }}>
        <FarmMapScreen />
      </SafeAreaProvider>,
    );
    await flushPromises();
  });

  const secondFarmChip = tree!.root.find(
    node =>
      node.props.accessibilityState?.selected === false &&
      typeof node.props.onPress === 'function' &&
      renderedText(node).includes('Second farm'),
  );
  act(() => secondFarmChip.props.onPress());

  let mapView = tree!.root.find(
    node =>
      typeof node.props.onMessage === 'function' &&
      typeof node.props.source?.html === 'string',
  );
  act(() =>
    mapView.props.onMessage({
      nativeEvent: {data: JSON.stringify({type: 'mapTilesUnavailable'})},
    }),
  );

  const retryButton = tree!.root.find(
    node => node.props.accessibilityLabel === 'Retry map tiles',
  );
  expect(retryButton.props.accessibilityRole).toBe('button');
  expect(retryButton.props.focusable).toBe(true);
  act(() => retryButton.props.onPress());

  const selectedFarmChip = tree!.root.find(
    node =>
      node.props.accessibilityState?.selected === true &&
      renderedText(node).includes('Second farm'),
  );
  expect(renderedText(selectedFarmChip)).toContain('Second farm');

  mapView = tree!.root.find(
    node =>
      typeof node.props.onMessage === 'function' &&
      typeof node.props.source?.html === 'string',
  );
  expect(mapView.props.source.html).toContain('Second farm');
  act(() =>
    mapView.props.onMessage({
      nativeEvent: {data: JSON.stringify({type: 'mapTilesAvailable'})},
    }),
  );
  expect(renderedText(tree!.root)).not.toContain(
    'Map tiles are unavailable. Check your connection and retry.',
  );

  act(() => tree!.unmount());
});
