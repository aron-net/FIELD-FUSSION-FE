import {runInNewContext} from 'node:vm';

import {mapTileAvailabilityMonitorScript} from './mapTileAvailabilityMonitor';

type Listener = () => void;
type TileLayer = {
  emit: (event: string) => void;
  on: (event: string, listener: Listener) => TileLayer;
};

const createMonitor = () => {
  const messages: string[] = [];
  const listeners = new Map<string, Listener[]>();
  const layer: TileLayer = {
    emit: event => {
      listeners.get(event)?.forEach(listener => listener());
    },
    on: (event, listener) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
      return layer;
    },
  };
  const window = {
    ReactNativeWebView: {
      postMessage: (message: string) => {
        messages.push(JSON.parse(message).type);
      },
    },
    monitorMapTileAvailability: undefined as
      ((tileLayer: TileLayer) => {select: () => void}) | undefined,
  };

  runInNewContext(mapTileAvailabilityMonitorScript, {
    window,
    setTimeout,
    clearTimeout,
  });
  window.monitorMapTileAvailability?.(layer).select();

  return {layer, messages};
};

describe('map tile availability monitor', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('reports unavailable after all initial tile requests fail', () => {
    const {layer, messages} = createMonitor();
    layer.emit('loading');
    for (let index = 0; index < 3; index += 1) {
      layer.emit('tileloadstart');
      layer.emit('tileerror');
    }

    jest.advanceTimersByTime(12000);

    expect(messages).toEqual(['mapTilesUnavailable']);
  });

  it('does not report unavailable for a single delayed tile', () => {
    const {layer, messages} = createMonitor();
    layer.emit('loading');
    layer.emit('tileloadstart');
    layer.emit('tileerror');
    layer.emit('tileloadstart');

    jest.advanceTimersByTime(12000);

    expect(messages).toEqual([]);
  });

  it('reports available when tiles recover after a failure', () => {
    const {layer, messages} = createMonitor();
    layer.emit('loading');
    for (let index = 0; index < 3; index += 1) {
      layer.emit('tileloadstart');
      layer.emit('tileerror');
    }
    jest.advanceTimersByTime(12000);

    layer.emit('loading');
    layer.emit('tileloadstart');
    layer.emit('tileload');

    expect(messages).toEqual(['mapTilesUnavailable', 'mapTilesAvailable']);
  });
});
