import React from 'react';
import renderer, {
  act,
  type ReactTestInstance,
  type ReactTestRenderer,
} from 'react-test-renderer';

import CreateFarmScreen from './CreateFarmScreen';

jest.mock('super-app-showcase-sdk', () => {
  const ReactNative = jest.requireActual('react-native');
  return {
    ...jest.requireActual('super-app-showcase-sdk'),
    LocalizedText: ReactNative.Text,
    LocalizedTextInput: ReactNative.TextInput,
  };
});

jest.mock('../../services/farmLocation', () => ({
  getFarmDeviceLocation: jest.fn(),
}));

const boundary = [
  {latitude: 0.35, longitude: 32.58},
  {latitude: 0.35, longitude: 32.59},
  {latitude: 0.36, longitude: 32.59},
];

const renderedText = (node: ReactTestInstance): string =>
  node.children
    .map(child => (typeof child === 'string' ? child : renderedText(child)))
    .join('');

it('preserves the entered farm and boundary when retrying failed map tiles', async () => {
  const navigation = {goBack: jest.fn(), navigate: jest.fn()};
  const route = {key: 'create-farm-test', name: 'CreateFarm', params: {}};
  let tree: ReactTestRenderer;

  await act(async () => {
    tree = renderer.create(
      <CreateFarmScreen
        navigation={navigation as never}
        route={route as never}
      />,
    );
  });

  const farmNameInput = tree!.root.find(
    node =>
      node.props.accessibilityLabel === 'Farm name' &&
      typeof node.props.onChangeText === 'function',
  );
  act(() => farmNameInput.props.onChangeText('Synthetic farm'));

  let mapView = tree!.root.find(
    node =>
      typeof node.props.onMessage === 'function' &&
      typeof node.props.source?.html === 'string',
  );
  await act(async () => {
    mapView.props.onMessage({
      nativeEvent: {
        data: JSON.stringify({type: 'boundary', points: boundary}),
      },
    });
  });
  mapView = tree!.root.find(
    node =>
      typeof node.props.onMessage === 'function' &&
      typeof node.props.source?.html === 'string',
  );
  await act(async () => {
    mapView.props.onMessage({
      nativeEvent: {data: JSON.stringify({type: 'mapTilesUnavailable'})},
    });
  });

  const retryButton = tree!.root.find(
    node => node.props.accessibilityLabel === 'Retry map',
  );
  expect(retryButton.props.accessibilityRole).toBe('button');
  expect(retryButton.props.focusable).toBe(true);
  act(() => retryButton.props.onPress());

  const updatedFarmNameInput = tree!.root.find(
    node =>
      node.props.accessibilityLabel === 'Farm name' &&
      typeof node.props.onChangeText === 'function',
  );
  const updatedMapView = tree!.root.find(
    node =>
      typeof node.props.onMessage === 'function' &&
      typeof node.props.source?.html === 'string',
  );
  expect(updatedFarmNameInput.props.value).toBe('Synthetic farm');
  expect(renderedText(tree!.root)).toContain('3 boundary points marked');
  expect(updatedMapView.props.source.html).toContain('"lat":0.35');

  act(() => tree!.unmount());
});
