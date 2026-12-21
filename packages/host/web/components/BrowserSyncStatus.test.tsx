import React from 'react';
import renderer, {act, type ReactTestRenderer} from 'react-test-renderer';
import {Text} from 'react-native';

import {
  getFarmRecordSyncStatus,
  processSyncQueue,
  retryFailedFarmRecords,
} from '../../src/database/syncQueue.web';
import BrowserSyncStatus from './BrowserSyncStatus.web';

jest.mock('../../src/database/syncQueue.web', () => ({
  getFarmRecordSyncStatus: jest.fn(),
  processSyncQueue: jest.fn(),
  retryFailedFarmRecords: jest.fn(),
}));

jest.mock('../../src/theme', () => ({
  colors: {
    surface: '#fff',
    border: '#ddd',
    secondaryText: '#666',
    primary: '#000',
    error: '#f00',
  },
}));

const listeners = new Map<string, Set<() => void>>();
const browserWindow = {
  addEventListener: jest.fn((eventName: string, listener: () => void) => {
    const eventListeners = listeners.get(eventName) || new Set();
    eventListeners.add(listener);
    listeners.set(eventName, eventListeners);
  }),
  removeEventListener: jest.fn((eventName: string, listener: () => void) => {
    listeners.get(eventName)?.delete(listener);
  }),
};

const status = {
  authenticated: true,
  pendingCount: 3,
  syncingCount: 1,
  failedCount: 2,
  conflictCount: 4,
  syncedCount: 5,
  lastSyncedAt: null,
};

const originalWindow = Object.getOwnPropertyDescriptor(global, 'window');
const originalNavigator = Object.getOwnPropertyDescriptor(global, 'navigator');

describe('BrowserSyncStatus', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    listeners.clear();
    jest.mocked(getFarmRecordSyncStatus).mockResolvedValue(status);
    jest.mocked(processSyncQueue).mockResolvedValue(false);
    jest.mocked(retryFailedFarmRecords).mockResolvedValue(false);
    Object.defineProperty(global, 'window', {
      configurable: true,
      value: browserWindow,
    });
    Object.defineProperty(global, 'navigator', {
      configurable: true,
      value: {onLine: false},
    });
  });

  afterEach(() => {
    if (originalWindow) {
      Object.defineProperty(global, 'window', originalWindow);
    } else {
      Reflect.deleteProperty(global, 'window');
    }
    if (originalNavigator) {
      Object.defineProperty(global, 'navigator', originalNavigator);
    } else {
      Reflect.deleteProperty(global, 'navigator');
    }
  });

  it('shows all queue counts and retries failed records from the banner', async () => {
    let tree: ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<BrowserSyncStatus />);
      await Promise.resolve();
    });

    const displayedText = tree!.root
      .findAllByType(Text)
      .map(node => node.props.children)
      .join(' ');
    expect(displayedText).toContain('Offline');
    expect(displayedText).toContain('Pending: 3');
    expect(displayedText).toContain('Syncing: 1');
    expect(displayedText).toContain('Failed: 2');
    expect(displayedText).toContain('Conflicts: 4');

    const retryButton = tree!.root.findByProps({
      accessibilityLabel: 'Retry Failed',
    });
    expect(retryButton.props.disabled).toBe(true);

    Object.defineProperty(global, 'navigator', {
      configurable: true,
      value: {onLine: true},
    });
    await act(async () => {
      listeners.get('online')?.forEach(listener => listener());
      await Promise.resolve();
    });
    expect(retryButton.props.disabled).toBe(false);

    await act(async () => {
      await retryButton.props.onPress();
    });
    expect(retryFailedFarmRecords).toHaveBeenCalledTimes(1);
    expect(processSyncQueue).not.toHaveBeenCalled();

    act(() => tree!.unmount());
  });
});
