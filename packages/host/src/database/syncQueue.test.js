let mockAuthUser = {id: 'user-1'};
let mockAuthToken = 'test-token';
let mockAuthChangeListener;

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
  },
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
      subscribeToAuthChanges: jest.fn(listener => {
        mockAuthChangeListener = listener;
        return jest.fn();
      }),
    },
  },
}));

const AsyncStorage =
  require('@react-native-async-storage/async-storage').default;
const NetInfo = require('@react-native-community/netinfo');
const {
  getFarmRecordSyncStatus,
  initNetworkSyncListener,
  processSyncQueue,
  retryFailedFarmRecords,
  saveToOfflineQueue,
} = require('./syncQueue');

const fetchMock = jest.fn();
let storedQueue;
let networkListener;

const flushMicrotasks = async () => {
  for (let index = 0; index < 8; index += 1) {
    await Promise.resolve();
  }
};

describe('offline farm record sync', () => {
  beforeEach(() => {
    jest.clearAllTimers();
    fetchMock.mockReset();
    global.fetch = fetchMock;
    storedQueue = null;
    networkListener = null;
    mockAuthUser = {id: 'user-1'};
    mockAuthToken = 'test-token';
    AsyncStorage.getItem.mockImplementation(async () => storedQueue);
    AsyncStorage.setItem.mockImplementation(async (_key, value) => {
      storedQueue = value;
    });
    NetInfo.fetch.mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
    NetInfo.addEventListener.mockImplementation(listener => {
      networkListener = listener;
      return jest.fn();
    });
  });

  it('stores valid records locally and rejects invalid payloads', async () => {
    NetInfo.fetch.mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });
    await expect(
      saveToOfflineQueue({
        crop: 'Maize',
        activity: 'Harvest',
        weight: '2.5',
      }),
    ).resolves.toBe(true);
    expect(JSON.parse(storedQueue)[0]).toMatchObject({
      cropType: 'Maize',
      activity: 'Harvest',
      quantity: 2.5,
      ownerId: 'user-1',
      status: 'PENDING',
    });

    await expect(
      saveToOfflineQueue({
        crop: '',
        activity: 'Harvest',
        weight: 'not-a-number',
      }),
    ).rejects.toThrow(
      'Farm records require a crop, activity, and valid weight.',
    );
  });

  it('sends the authenticated sync request and removes only successful records', async () => {
    storedQueue = JSON.stringify([
      {
        offlineId: 'record-1',
        ownerId: 'user-1',
        cropType: 'Maize',
        activity: 'Harvest',
        quantity: 2.5,
        unit: 'kg',
        timestamp: '2026-10-21T09:00:00.000Z',
        status: 'pending',
      },
    ]);
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({success: true, data: {count: 1}}),
    });

    await processSyncQueue();

    expect(fetchMock.mock.calls[0][0]).toContain('/farm-records/sync');
    expect(fetchMock.mock.calls[0][1].headers).toEqual(
      expect.objectContaining({
        Authorization: expect.stringMatching(/^Bearer /),
        'Content-Type': 'application/json',
      }),
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).records).toHaveLength(1);
    expect(
      JSON.parse(fetchMock.mock.calls[0][1].body).records[0].offlineId,
    ).toBe('record-1');
    expect(JSON.parse(storedQueue)).toEqual([]);
  });

  it('flushes queued records when network connectivity is restored', async () => {
    NetInfo.fetch.mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });
    await saveToOfflineQueue({
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'reconnect-record',
    });
    await flushMicrotasks();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({success: true}),
    });
    NetInfo.fetch.mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
    const unsubscribe = initNetworkSyncListener();

    await networkListener({
      isConnected: true,
      isInternetReachable: true,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(storedQueue)).toEqual([]);
    unsubscribe();
  });

  it('backs off exponentially, stops after five attempts, and allows manual retry', async () => {
    const record = {
      offlineId: 'retry-limit-record',
      ownerId: 'user-1',
      cropType: 'Maize',
      activity: 'Harvest',
      quantity: 1,
      unit: 'kg',
      timestamp: '2026-10-21T09:00:00.000Z',
      status: 'PENDING',
      attemptCount: 0,
    };
    storedQueue = JSON.stringify([record]);
    fetchMock.mockRejectedValue(new Error('Synthetic network failure.'));
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    const consoleError = jest.spyOn(console, 'error').mockImplementation();

    await expect(processSyncQueue()).resolves.toBe(false);
    let queuedRecord = JSON.parse(storedQueue)[0];
    expect(queuedRecord).toMatchObject({
      status: 'PENDING',
      attemptCount: 1,
      nextRetryAt: Date.now() + 2000,
    });

    for (const delay of [2000, 4000, 8000, 16000]) {
      await jest.advanceTimersByTimeAsync(delay);
      await flushMicrotasks();
    }

    queuedRecord = JSON.parse(storedQueue)[0];
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(queuedRecord).toMatchObject({
      offlineId: record.offlineId,
      status: 'FAILED',
      attemptCount: 5,
      nextRetryAt: null,
    });
    await expect(getFarmRecordSyncStatus()).resolves.toMatchObject({
      pendingCount: 0,
      failedCount: 1,
      conflictCount: 0,
    });

    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({success: true}),
    });
    await expect(retryFailedFarmRecords()).resolves.toBe(true);
    expect(
      fetchMock.mock.calls.map(call =>
        JSON.parse(call[1].body).records.map(item => item.offlineId),
      ),
    ).toEqual(Array(6).fill([record.offlineId]));
    expect(JSON.parse(storedQueue)).toEqual([]);

    randomSpy.mockRestore();
    consoleError.mockRestore();
  });

  it('marks a reused offline ID with a different payload as a conflict', async () => {
    NetInfo.fetch.mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    const record = {
      crop: 'Maize',
      activity: 'Harvest',
      weight: '2',
      offlineId: 'conflicting-record',
    };
    await saveToOfflineQueue(record);

    await expect(
      saveToOfflineQueue({...record, crop: 'Beans'}),
    ).rejects.toThrow('already used for different activity data');

    expect(JSON.parse(storedQueue)[0]).toMatchObject({
      offlineId: 'conflicting-record',
      status: 'CONFLICT',
      conflictPayload: {cropType: 'Beans'},
    });
    await expect(getFarmRecordSyncStatus()).resolves.toMatchObject({
      conflictCount: 1,
      pendingCount: 0,
    });
    consoleError.mockRestore();
  });

  it('keeps records queued for a different signed-in user', async () => {
    const otherUsersRecord = {
      offlineId: 'private-record',
      ownerId: 'user-2',
      cropType: 'Beans',
      activity: 'Planting',
      quantity: 1,
      unit: 'kg',
      timestamp: '2026-10-21T09:00:00.000Z',
      status: 'pending',
    };
    storedQueue = JSON.stringify([otherUsersRecord]);

    await processSyncQueue();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.parse(storedQueue)).toEqual([otherUsersRecord]);
  });

  it('aborts an in-progress request on logout and retains pending records', async () => {
    const record = {
      offlineId: 'logout-record',
      ownerId: 'user-1',
      cropType: 'Maize',
      activity: 'Harvest',
      quantity: 1,
      unit: 'kg',
      timestamp: '2026-10-21T09:00:00.000Z',
      status: 'pending',
    };
    storedQueue = JSON.stringify([record]);

    let requestSignal;
    let signalRequestStarted;
    const requestStarted = new Promise(resolve => {
      signalRequestStarted = resolve;
    });
    fetchMock.mockImplementation(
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

    const syncPromise = processSyncQueue();
    await requestStarted;
    mockAuthUser = null;
    mockAuthToken = null;
    mockAuthChangeListener();

    expect(requestSignal.aborted).toBe(true);
    await expect(syncPromise).resolves.toBe(false);
    expect(JSON.parse(storedQueue)).toEqual([
      expect.objectContaining({
        ...record,
        status: 'PENDING',
        syncingAt: null,
        nextRetryAt: null,
      }),
    ]);
  });

  it('keeps account queues separate when switching accounts during sync', async () => {
    const accountARecord = {
      offlineId: 'account-a-record',
      ownerId: 'user-a',
      cropType: 'Maize',
      activity: 'Harvest',
      quantity: 1,
      unit: 'kg',
      timestamp: '2026-10-21T09:00:00.000Z',
      status: 'pending',
    };
    const accountBRecord = {
      ...accountARecord,
      offlineId: 'account-b-record',
      ownerId: 'user-b',
    };
    storedQueue = JSON.stringify([accountARecord, accountBRecord]);
    mockAuthUser = {id: 'user-a'};
    mockAuthToken = 'token-a';

    let signalRequestStarted;
    const requestStarted = new Promise(resolve => {
      signalRequestStarted = resolve;
    });
    fetchMock
      .mockImplementationOnce(
        (_url, options) =>
          new Promise((_resolve, reject) => {
            options.signal.addEventListener(
              'abort',
              () => reject(new Error('request aborted')),
              {once: true},
            );
            signalRequestStarted();
          }),
      )
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({success: true, data: {count: 1}}),
      });

    const accountASync = processSyncQueue();
    await requestStarted;
    mockAuthUser = {id: 'user-b'};
    mockAuthToken = 'token-b';
    mockAuthChangeListener();

    await expect(accountASync).resolves.toBe(false);
    expect(JSON.parse(storedQueue)).toEqual([
      expect.objectContaining({...accountARecord, status: 'PENDING'}),
      expect.objectContaining({...accountBRecord, status: 'PENDING'}),
    ]);

    await expect(processSyncQueue()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer token-a',
    );
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(
      'Bearer token-b',
    );
    expect(
      JSON.parse(fetchMock.mock.calls[1][1].body).records.map(
        record => record.offlineId,
      ),
    ).toEqual(['account-b-record']);
    expect(JSON.parse(storedQueue)).toEqual([
      expect.objectContaining({
        ...accountARecord,
        status: 'PENDING',
        syncingAt: null,
        nextRetryAt: null,
      }),
    ]);
  });

  it('splits batches at the backend limit and retains records after rejection', async () => {
    const records = Array.from({length: 501}, (_, index) => ({
      offlineId: `record-${index}`,
      ownerId: 'user-1',
      cropType: 'Maize',
      activity: 'Harvest',
      quantity: 1,
      unit: 'kg',
      timestamp: '2026-10-21T09:00:00.000Z',
      status: 'pending',
    }));
    storedQueue = JSON.stringify(records);
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({success: true, data: {count: 500}}),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({success: false, message: 'Try again later.'}),
      });

    await processSyncQueue();

    expect(JSON.parse(fetchMock.mock.calls[0][1].body).records).toHaveLength(
      500,
    );
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).records).toHaveLength(1);
    expect(JSON.parse(storedQueue)).toHaveLength(1);
    expect(JSON.parse(storedQueue)[0]).toMatchObject({
      offlineId: 'record-500',
      status: 'PENDING',
      attemptCount: 1,
      nextRetryAt: expect.any(Number),
    });
  });
});
