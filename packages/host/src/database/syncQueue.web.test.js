const mockIndexedDb = new Map();
const mockLegacyStorage = new Map();
let mockIndexedDbFailure = null;
let mockAuthUser = {id: 'user-1'};
let mockAuthToken = 'test-token';
const mockWindowListeners = new Map();
const mockWindow = {
  addEventListener: jest.fn((eventName, listener) => {
    const listeners = mockWindowListeners.get(eventName) || new Set();
    listeners.add(listener);
    mockWindowListeners.set(eventName, listeners);
  }),
  removeEventListener: jest.fn((eventName, listener) => {
    mockWindowListeners.get(eventName)?.delete(listener);
  }),
  dispatchEvent: jest.fn(event => {
    for (const listener of mockWindowListeners.get(event.type) || []) {
      listener(event);
    }
    return true;
  }),
};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async key => mockLegacyStorage.get(key) ?? null),
    setItem: jest.fn(async (key, value) => mockLegacyStorage.set(key, value)),
    removeItem: jest.fn(async key => mockLegacyStorage.delete(key)),
  },
  createAsyncStorage: jest.fn(() => ({
    getItem: jest.fn(async key => {
      if (mockIndexedDbFailure) {
        throw mockIndexedDbFailure;
      }
      return mockIndexedDb.get(key) ?? null;
    }),
    setItem: jest.fn(async (key, value) => {
      if (mockIndexedDbFailure) {
        throw mockIndexedDbFailure;
      }
      mockIndexedDb.set(key, value);
    }),
    removeItem: jest.fn(async key => mockIndexedDb.delete(key)),
  })),
}));

jest.mock('auth/src/services/AuthService', () => ({
  __esModule: true,
  default: {
    shared: {
      getCredentials: jest.fn(async () => mockAuthToken),
      getUser: jest.fn(async () => mockAuthUser),
      getStoredAuth: jest.fn(async () =>
        mockAuthToken && mockAuthUser
          ? {token: mockAuthToken, user: mockAuthUser}
          : null,
      ),
    },
  },
}));

jest.mock('../services/apiConfig', () => ({
  API_BASE_URL: 'https://example.invalid/api',
}));

const makeRecord = (offlineId, ownerId, cropType = 'Maize') => ({
  offlineId,
  ownerId,
  cropType,
  activity: 'Harvest',
  quantity: 2,
  unit: 'kg',
  timestamp: '2026-10-21T09:00:00.000Z',
  status: 'PENDING',
});

const readOwnerQueue = ownerId =>
  JSON.parse(
    mockIndexedDb.get(
      `@ezyfarm_offline_records_queue:${encodeURIComponent(ownerId)}`,
    ) || '[]',
  );

const originalNavigator = Object.getOwnPropertyDescriptor(global, 'navigator');
let queue;

const setBrowserOnline = onLine => {
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    value: {onLine},
  });
};

describe('browser offline farm record sync', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllTimers();
    mockIndexedDb.clear();
    mockLegacyStorage.clear();
    mockIndexedDbFailure = null;
    mockAuthUser = {id: 'user-1'};
    mockAuthToken = 'test-token';
    global.fetch = jest.fn();
    mockWindowListeners.clear();
    mockWindow.addEventListener.mockClear();
    mockWindow.removeEventListener.mockClear();
    mockWindow.dispatchEvent.mockClear();
    global.window = mockWindow;
    setBrowserOnline(false);
    queue = require('./syncQueue.web');
  });

  afterAll(() => {
    delete global.window;
    if (originalNavigator) {
      Object.defineProperty(global, 'navigator', originalNavigator);
    } else {
      delete global.navigator;
    }
  });

  it('migrates only owner-identified legacy records into account partitions', async () => {
    mockLegacyStorage.set(
      '@ezyfarm_offline_records_queue',
      JSON.stringify([
        makeRecord('a-record', 'user-1'),
        makeRecord('b-record', 'user-2', 'Beans'),
      ]),
    );

    await expect(queue.getPendingFarmRecords()).resolves.toMatchObject([
      {offlineId: 'a-record', ownerId: 'user-1'},
    ]);

    mockAuthUser = {id: 'user-2'};
    await expect(queue.getPendingFarmRecords()).resolves.toMatchObject([
      {offlineId: 'b-record', ownerId: 'user-2'},
    ]);
    expect(mockLegacyStorage.has('@ezyfarm_offline_records_queue')).toBe(false);
  });

  it('does not expose legacy records that have no verified account owner', async () => {
    const ownerlessRecord = {
      offlineId: 'ownerless-record',
      cropType: 'Maize',
      activity: 'Harvest',
      quantity: 2,
      unit: 'kg',
      status: 'pending',
    };
    mockLegacyStorage.set(
      '@ezyfarm_offline_records_queue',
      JSON.stringify([ownerlessRecord]),
    );

    await expect(queue.getPendingFarmRecords()).resolves.toEqual([]);
    expect(
      JSON.parse(mockLegacyStorage.get('@ezyfarm_offline_records_queue')),
    ).toEqual([ownerlessRecord]);
  });

  it('isolates records across account switches and hides them after logout', async () => {
    await queue.saveToOfflineQueue({
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'user-one-record',
    });

    mockAuthUser = {id: 'user-2'};
    mockAuthToken = 'user-two-token';
    await expect(queue.getPendingFarmRecords()).resolves.toEqual([]);

    mockAuthUser = null;
    mockAuthToken = null;
    mockWindow.dispatchEvent({type: 'ezyfarm:auth-change'});
    await expect(queue.getPendingFarmRecords()).rejects.toThrow(
      'Sign in again to securely save and sync farm records.',
    );
    await expect(queue.getFarmRecordSyncStatus()).resolves.toMatchObject({
      authenticated: false,
      pendingCount: 0,
    });

    mockAuthUser = {id: 'user-1'};
    mockAuthToken = 'test-token';
    await expect(queue.getPendingFarmRecords()).resolves.toMatchObject([
      {offlineId: 'user-one-record', ownerId: 'user-1'},
    ]);
  });

  it('clears only the currently authenticated account queue', async () => {
    await queue.saveToOfflineQueue({
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'user-one-record',
    });
    mockAuthUser = {id: 'user-2'};
    mockAuthToken = 'user-two-token';
    await queue.saveToOfflineQueue({
      crop: 'Beans',
      activity: 'Planting',
      weight: '3',
      offlineId: 'user-two-record',
    });

    mockAuthUser = {id: 'user-1'};
    mockAuthToken = 'test-token';
    await queue.clearFarmRecordsForCurrentAccount();
    await expect(queue.getPendingFarmRecords()).resolves.toEqual([]);

    mockAuthUser = {id: 'user-2'};
    mockAuthToken = 'user-two-token';
    await expect(queue.getPendingFarmRecords()).resolves.toMatchObject([
      {offlineId: 'user-two-record', ownerId: 'user-2'},
    ]);
  });

  it('surfaces IndexedDB storage failures without claiming a record was saved', async () => {
    mockIndexedDbFailure = new Error('IndexedDB unavailable');

    await expect(
      queue.saveToOfflineQueue({
        crop: 'Maize',
        activity: 'Planting',
        weight: '1',
      }),
    ).rejects.toThrow('IndexedDB unavailable');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('persists valid records while offline and rejects invalid input', async () => {
    await expect(
      queue.saveToOfflineQueue({
        crop: 'Maize',
        activity: 'Planting',
        weight: '1.5',
      }),
    ).resolves.toBe(true);

    expect(global.fetch).not.toHaveBeenCalled();
    await expect(queue.getPendingFarmRecords()).resolves.toMatchObject([
      {
        cropType: 'Maize',
        activity: 'Planting',
        quantity: 1.5,
        ownerId: 'user-1',
        status: 'PENDING',
      },
    ]);
    expect(JSON.stringify([...mockIndexedDb.values()])).not.toContain(
      mockAuthToken,
    );
    await expect(
      queue.saveToOfflineQueue({
        crop: '',
        activity: 'Harvest',
        weight: 'not-a-number',
      }),
    ).rejects.toThrow(
      'Farm records require a crop, activity, and valid weight.',
    );
  });

  it('marks duplicate offline IDs with mismatched payloads as conflicts', async () => {
    const record = {
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'stable-offline-id',
    };
    await queue.saveToOfflineQueue(record);
    await queue.saveToOfflineQueue(record);

    await expect(queue.getPendingFarmRecords()).resolves.toHaveLength(1);
    await expect(
      queue.saveToOfflineQueue({...record, crop: 'Beans'}),
    ).rejects.toThrow('already used for different activity data');
    await expect(queue.getFarmRecordSyncStatus()).resolves.toMatchObject({
      pendingCount: 0,
      conflictCount: 1,
    });
    expect(readOwnerQueue('user-1')[0]).toMatchObject({
      offlineId: 'stable-offline-id',
      status: 'CONFLICT',
      conflictPayload: {cropType: 'Beans'},
    });
  });

  it('keeps records queued after a lost response and retries the same ID on schedule', async () => {
    const receivedIds = [];
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    global.fetch
      .mockImplementationOnce(async (_url, options) => {
        receivedIds.push(
          ...JSON.parse(options.body).records.map(record => record.offlineId),
        );
        throw new Error('response lost after server received request');
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({success: true}),
      });

    await queue.saveToOfflineQueue({
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'retry-stable-id',
    });
    setBrowserOnline(true);

    await expect(queue.processSyncQueue()).resolves.toBe(false);
    await expect(queue.getFarmRecordSyncStatus()).resolves.toMatchObject({
      pendingCount: 1,
      failedCount: 0,
      syncedCount: 0,
    });

    expect(readOwnerQueue('user-1')[0]).toMatchObject({
      status: 'PENDING',
      attemptCount: 1,
      nextRetryAt: Date.now() + 2000,
    });
    await jest.advanceTimersByTimeAsync(2000);
    for (let index = 0; index < 8; index += 1) {
      await Promise.resolve();
    }

    await expect(queue.getFarmRecordSyncStatus()).resolves.toMatchObject({
      pendingCount: 0,
      failedCount: 0,
      syncedCount: 1,
    });
    expect(
      JSON.parse(global.fetch.mock.calls[0][1].body).records[0].offlineId,
    ).toBe('retry-stable-id');
    expect(
      JSON.parse(global.fetch.mock.calls[1][1].body).records[0].offlineId,
    ).toBe('retry-stable-id');
    expect(receivedIds).toEqual(['retry-stable-id']);
    expect(global.fetch.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer test-token',
    );
    expect(global.fetch.mock.calls[1][1].headers.Authorization).toBe(
      'Bearer test-token',
    );
    randomSpy.mockRestore();
  });

  it('uses exponential jittered backoff and permits manual retry after five failures', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    await queue.saveToOfflineQueue({
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'retry-limit-id',
    });
    global.fetch.mockRejectedValue(new Error('Synthetic network failure.'));
    setBrowserOnline(true);

    await expect(queue.processSyncQueue()).resolves.toBe(false);
    expect(readOwnerQueue('user-1')[0]).toMatchObject({
      status: 'PENDING',
      attemptCount: 1,
      nextRetryAt: Date.now() + 2000,
    });

    for (const delay of [2000, 4000, 8000, 16000]) {
      await jest.advanceTimersByTimeAsync(delay);
      for (let index = 0; index < 8; index += 1) {
        await Promise.resolve();
      }
    }

    expect(global.fetch).toHaveBeenCalledTimes(5);
    expect(readOwnerQueue('user-1')[0]).toMatchObject({
      offlineId: 'retry-limit-id',
      status: 'FAILED',
      attemptCount: 5,
      nextRetryAt: null,
    });
    await expect(queue.getFarmRecordSyncStatus()).resolves.toMatchObject({
      pendingCount: 0,
      failedCount: 1,
      conflictCount: 0,
    });

    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({success: true}),
    });
    await expect(queue.retryFailedFarmRecords()).resolves.toBe(true);
    expect(
      global.fetch.mock.calls.map(call =>
        JSON.parse(call[1].body).records.map(record => record.offlineId),
      ),
    ).toEqual(Array(6).fill(['retry-limit-id']));
    expect(readOwnerQueue('user-1')[0]).toMatchObject({
      offlineId: 'retry-limit-id',
      status: 'SYNCED',
    });

    randomSpy.mockRestore();
    consoleError.mockRestore();
  });

  it('flushes browser farm records when the online event fires', async () => {
    await queue.saveToOfflineQueue({
      crop: 'Beans',
      activity: 'Planting',
      weight: '1',
      offlineId: 'online-event-record',
    });
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({success: true}),
    });
    setBrowserOnline(true);
    const unsubscribe = queue.initNetworkSyncListener();
    const onlineListener = [...mockWindowListeners.get('online')].at(-1);

    await onlineListener();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(
      JSON.parse(global.fetch.mock.calls[0][1].body).records[0].offlineId,
    ).toBe('online-event-record');
    expect(readOwnerQueue('user-1')[0].status).toBe('SYNCED');
    unsubscribe();
  });

  it('sends only the active account queue with that account token', async () => {
    await queue.saveToOfflineQueue({
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'account-one-pending',
    });
    mockAuthUser = {id: 'user-2'};
    mockAuthToken = 'user-two-token';
    await queue.saveToOfflineQueue({
      crop: 'Beans',
      activity: 'Planting',
      weight: '3',
      offlineId: 'account-two-pending',
    });
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({success: true}),
    });
    setBrowserOnline(true);

    await expect(queue.processSyncQueue()).resolves.toBe(true);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer user-two-token',
    );
    expect(
      JSON.parse(global.fetch.mock.calls[0][1].body).records.map(
        record => record.offlineId,
      ),
    ).toEqual(['account-two-pending']);

    mockAuthUser = {id: 'user-1'};
    mockAuthToken = 'test-token';
    await expect(queue.getPendingFarmRecords()).resolves.toMatchObject([
      {offlineId: 'account-one-pending', ownerId: 'user-1'},
    ]);
  });

  it('aborts in-flight synchronization when authentication is removed', async () => {
    await queue.saveToOfflineQueue({
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'logout-pending',
    });
    setBrowserOnline(true);
    let requestSignal;
    let signalRequestStarted;
    const requestStarted = new Promise(resolve => {
      signalRequestStarted = resolve;
    });
    global.fetch.mockImplementation(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          requestSignal = options.signal;
          options.signal.addEventListener(
            'abort',
            () => reject(new Error('request aborted')),
            {once: true},
          );
          signalRequestStarted();
        }),
    );

    const syncPromise = queue.processSyncQueue();
    await requestStarted;
    mockAuthUser = null;
    mockAuthToken = null;
    mockWindow.dispatchEvent({type: 'ezyfarm:auth-change'});

    expect(requestSignal.aborted).toBe(true);
    await expect(syncPromise).resolves.toBe(false);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    await expect(queue.getFarmRecordSyncStatus()).resolves.toMatchObject({
      authenticated: false,
      pendingCount: 0,
    });
  });

  it('sends only one concurrent request for the same account queue', async () => {
    await queue.saveToOfflineQueue({
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'concurrent-record',
    });
    setBrowserOnline(true);
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({success: true}),
    });

    await expect(
      Promise.all([queue.processSyncQueue(), queue.processSyncQueue()]),
    ).resolves.toEqual([true, true]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('retains the queue across a browser module reload', async () => {
    await queue.saveToOfflineQueue({
      crop: 'Beans',
      activity: 'Planting',
      weight: '3',
      offlineId: 'persistent-record',
    });

    jest.resetModules();
    queue = require('./syncQueue.web');

    await expect(queue.getPendingFarmRecords()).resolves.toMatchObject([
      {offlineId: 'persistent-record', ownerId: 'user-1'},
    ]);
  });
});
