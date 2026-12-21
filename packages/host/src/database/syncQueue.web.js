import LegacyAsyncStorage, {
  createAsyncStorage,
} from '@react-native-async-storage/async-storage';
import AuthService from 'auth/src/services/AuthService';
import {API_BASE_URL} from '../services/apiConfig';
import {
  FARM_RECORD_STATUS,
  MAX_SYNC_RETRIES,
  getFarmRecordRetryDelay,
  getFarmRecordStatusCounts,
  normalizeFarmRecordStatus,
} from './syncQueuePolicy';

const LEGACY_QUEUE_STORAGE_KEY = '@ezyfarm_offline_records_queue';
const ACCOUNT_QUEUE_STORAGE_PREFIX = '@ezyfarm_offline_records_queue:';
const DATABASE_NAME = 'ezyfarm-browser-farm-records';
const MAX_SYNC_BATCH_SIZE = 500;
const SYNC_STATUS_EVENT = 'ezyfarm:farm-record-sync';
const AUTH_CHANGE_EVENT = 'ezyfarm:auth-change';
const SYNC_FAILURE_MESSAGE =
  'The server did not confirm farm record synchronization. Retry when connected.';
const storage = createAsyncStorage(DATABASE_NAME);
let legacyMigrationComplete = false;
let migrationInProgress = null;
let queueWriteChain = Promise.resolve();
const syncInProgressByOwner = new Map();
const retryTimersByOwner = new Map();
let authGeneration = 0;

const accountQueueStorageKey = ownerId =>
  `${ACCOUNT_QUEUE_STORAGE_PREFIX}${encodeURIComponent(ownerId)}`;

const publishEvent = eventName => {
  if (
    typeof window !== 'undefined' &&
    typeof window.dispatchEvent === 'function' &&
    typeof Event === 'function'
  ) {
    window.dispatchEvent(new Event(eventName));
  }
};

const publishQueueChange = () => publishEvent(SYNC_STATUS_EVENT);

const getCurrentAuthContext = async () => {
  const storedAuth = await AuthService.shared.getStoredAuth();
  const user = storedAuth?.user;
  const token =
    typeof storedAuth?.token === 'string' && storedAuth.token
      ? storedAuth.token
      : null;
  const ownerId =
    user && typeof user === 'object'
      ? typeof user.id === 'string' && user.id.trim()
        ? user.id
        : typeof user._id === 'string' && user._id.trim()
          ? user._id
          : null
      : null;

  if (!ownerId || !token) {
    return null;
  }

  return {ownerId, token};
};

const requireCurrentAuthContext = async () => {
  const authContext = await getCurrentAuthContext();
  if (!authContext) {
    throw new Error('Sign in again to securely save and sync farm records.');
  }

  return authContext;
};

const isSameAuthContext = (left, right) =>
  left?.ownerId === right?.ownerId && left?.token === right?.token;

const ensureAuthContextIsCurrent = async expected => {
  const current = await getCurrentAuthContext();
  if (!isSameAuthContext(current, expected)) {
    throw new Error('The active account changed. Please retry the operation.');
  }
};

const withQueueWriteLock = operation => {
  const operationPromise = queueWriteChain.then(operation, operation);
  queueWriteChain = operationPromise.then(
    () => undefined,
    () => undefined,
  );
  return operationPromise;
};

const readStoredQueue = async ownerId => {
  const storedQueue = await storage.getItem(accountQueueStorageKey(ownerId));
  if (storedQueue === null) {
    return [];
  }

  let queue;
  try {
    queue = JSON.parse(storedQueue);
  } catch {
    throw new Error('Stored farm records queue is invalid.');
  }

  if (
    !Array.isArray(queue) ||
    queue.some(
      item =>
        !item ||
        typeof item !== 'object' ||
        item.ownerId !== ownerId ||
        typeof item.offlineId !== 'string',
    )
  ) {
    throw new Error('Stored farm records queue is invalid.');
  }

  return queue.map(record => ({
    ...record,
    status: normalizeFarmRecordStatus(record.status),
  }));
};

const isValidQueueRecord = record =>
  record &&
  typeof record === 'object' &&
  typeof record.ownerId === 'string' &&
  record.ownerId.length > 0 &&
  typeof record.offlineId === 'string' &&
  record.offlineId.length > 0 &&
  record.offlineId.length <= 200;

const sameRecordPayload = (left, right) =>
  left.ownerId === right.ownerId &&
  left.offlineId === right.offlineId &&
  left.cropType === right.cropType &&
  left.activity === right.activity &&
  left.quantity === right.quantity &&
  left.unit === right.unit &&
  left.timestamp === right.timestamp;

const statusPriority = status =>
  status === FARM_RECORD_STATUS.SYNCED
    ? 5
    : status === FARM_RECORD_STATUS.CONFLICT
      ? 4
      : status === FARM_RECORD_STATUS.FAILED
        ? 3
        : status === FARM_RECORD_STATUS.SYNCING
          ? 2
          : 1;

const mergeQueueRecords = (existing, incoming) => {
  const records = new Map(existing.map(record => [record.offlineId, record]));

  for (const record of incoming) {
    const previous = records.get(record.offlineId);
    if (!previous) {
      records.set(record.offlineId, record);
      continue;
    }

    if (!sameRecordPayload(previous, record)) {
      throw new Error(
        'Farm records with the same identifier contain conflicting data.',
      );
    }

    const preferred =
      statusPriority(record.status) > statusPriority(previous.status)
        ? record
        : previous;
    records.set(record.offlineId, {
      ...previous,
      ...preferred,
      attemptCount: Math.max(
        Number(previous.attemptCount) || 0,
        Number(record.attemptCount) || 0,
      ),
    });
  }

  return [...records.values()];
};

const migrateLegacyQueue = async () => {
  if (legacyMigrationComplete) {
    return;
  }
  if (migrationInProgress) {
    return migrationInProgress;
  }

  migrationInProgress = (async () => {
    const legacyQueueRaw = await LegacyAsyncStorage.getItem(
      LEGACY_QUEUE_STORAGE_KEY,
    );
    if (legacyQueueRaw === null) {
      legacyMigrationComplete = true;
      return;
    }

    let legacyQueue;
    try {
      legacyQueue = JSON.parse(legacyQueueRaw);
    } catch {
      throw new Error('Existing farm records could not be migrated safely.');
    }
    if (!Array.isArray(legacyQueue)) {
      throw new Error('Existing farm records could not be migrated safely.');
    }

    const recordsByOwner = new Map();
    const unassignedRecords = [];
    for (const record of legacyQueue) {
      if (!isValidQueueRecord(record)) {
        unassignedRecords.push(record);
        continue;
      }

      const ownerRecords = recordsByOwner.get(record.ownerId) || [];
      ownerRecords.push({
        ...record,
        status: normalizeFarmRecordStatus(record.status),
      });
      recordsByOwner.set(record.ownerId, ownerRecords);
    }

    await withQueueWriteLock(async () => {
      for (const [ownerId, ownerRecords] of recordsByOwner) {
        const existing = await readStoredQueue(ownerId);
        const merged = mergeQueueRecords(existing, ownerRecords);
        await storage.setItem(
          accountQueueStorageKey(ownerId),
          JSON.stringify(merged),
        );
      }

      if (unassignedRecords.length > 0) {
        await LegacyAsyncStorage.setItem(
          LEGACY_QUEUE_STORAGE_KEY,
          JSON.stringify(unassignedRecords),
        );
        console.warn(
          'Unassigned legacy farm records were retained and not shown to any account.',
        );
      } else {
        await LegacyAsyncStorage.removeItem(LEGACY_QUEUE_STORAGE_KEY);
      }
    });

    legacyMigrationComplete = true;
    publishQueueChange();
  })().finally(() => {
    migrationInProgress = null;
  });

  return migrationInProgress;
};

const readQueue = async ownerId => {
  await migrateLegacyQueue();
  return readStoredQueue(ownerId);
};

const getPendingAndFailedRecords = queue =>
  queue.filter(
    record =>
      record.status === FARM_RECORD_STATUS.PENDING ||
      record.status === FARM_RECORD_STATUS.SYNCING,
  );

const isBrowserOffline = () =>
  typeof navigator !== 'undefined' && navigator.onLine === false;

const scheduleRetry = (ownerId, retryAt) => {
  const existingTimer = retryTimersByOwner.get(ownerId);
  if (existingTimer !== undefined) {
    clearTimeout(existingTimer);
  }
  const timer = setTimeout(
    () => {
      retryTimersByOwner.delete(ownerId);
      processSyncQueue().catch(error => {
        console.error('Farm record retry could not be started.', error);
      });
    },
    Math.max(0, retryAt - Date.now()),
  );
  retryTimersByOwner.set(ownerId, timer);
};

const scheduleNextRetry = (ownerId, queue) => {
  const nextRetryAt = queue
    .filter(
      record =>
        record.status === FARM_RECORD_STATUS.PENDING &&
        Number.isFinite(record.nextRetryAt),
    )
    .reduce(
      (earliest, record) => Math.min(earliest, record.nextRetryAt),
      Number.POSITIVE_INFINITY,
    );
  if (Number.isFinite(nextRetryAt)) {
    scheduleRetry(ownerId, nextRetryAt);
    return;
  }
  const existingTimer = retryTimersByOwner.get(ownerId);
  if (existingTimer !== undefined) {
    clearTimeout(existingTimer);
    retryTimersByOwner.delete(ownerId);
  }
};

const updateQueueRecords = async (ownerId, offlineIds, update) =>
  withQueueWriteLock(async () => {
    const ids = new Set(offlineIds);
    const currentQueue = await readStoredQueue(ownerId);
    const nextQueue = currentQueue.map(record =>
      ids.has(record.offlineId) ? update(record) : record,
    );
    await storage.setItem(
      accountQueueStorageKey(ownerId),
      JSON.stringify(nextQueue),
    );
    publishQueueChange();
    return nextQueue;
  });

export const getPendingFarmRecords = async () => {
  const authContext = await requireCurrentAuthContext();
  const queue = await readQueue(authContext.ownerId);
  await ensureAuthContextIsCurrent(authContext);
  return queue.filter(
    record =>
      record.status === FARM_RECORD_STATUS.PENDING ||
      record.status === FARM_RECORD_STATUS.SYNCING,
  );
};

export const getFarmRecordSyncStatus = async () => {
  let authContext;
  try {
    authContext = await getCurrentAuthContext();
  } catch {
    authContext = null;
  }

  if (!authContext) {
    return {
      authenticated: false,
      ...getFarmRecordStatusCounts([]),
      lastSyncedAt: null,
    };
  }

  const queue = await readQueue(authContext.ownerId);
  const latestAuthContext = await getCurrentAuthContext();
  if (!isSameAuthContext(latestAuthContext, authContext)) {
    return {
      authenticated: false,
      ...getFarmRecordStatusCounts([]),
      lastSyncedAt: null,
    };
  }
  const syncedRecords = queue.filter(
    record => record.status === FARM_RECORD_STATUS.SYNCED,
  );
  const lastSyncedAt = syncedRecords.reduce((latest, record) => {
    const syncedAt = record.syncedAt;
    return typeof syncedAt === 'string' &&
      (!latest || Date.parse(syncedAt) > Date.parse(latest))
      ? syncedAt
      : latest;
  }, null);

  return {
    authenticated: true,
    ...getFarmRecordStatusCounts(queue),
    lastSyncedAt,
  };
};

/** Save a browser farm activity to account-scoped IndexedDB before syncing. */
export const saveToOfflineQueue = async webviewPayload => {
  const payload =
    webviewPayload && typeof webviewPayload === 'object' ? webviewPayload : {};
  const cropType = typeof payload.crop === 'string' ? payload.crop.trim() : '';
  const activity =
    typeof payload.activity === 'string' ? payload.activity.trim() : '';
  const quantity = Number(payload.weight);

  if (
    !cropType ||
    cropType.length > 100 ||
    !activity ||
    activity.length > 100 ||
    !Number.isFinite(quantity) ||
    quantity < 0
  ) {
    throw new Error('Farm records require a crop, activity, and valid weight.');
  }

  const authContext = await requireCurrentAuthContext();
  const {ownerId} = authContext;
  const offlineId =
    typeof payload.offlineId === 'string' && payload.offlineId.trim()
      ? payload.offlineId.trim()
      : typeof globalThis.crypto !== 'undefined' &&
          typeof globalThis.crypto.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `ezy_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  if (offlineId.length > 200) {
    throw new Error('Farm record identifiers must be 200 characters or fewer.');
  }

  let timestamp = new Date().toISOString();
  if (payload.timestamp !== undefined) {
    if (
      typeof payload.timestamp !== 'string' ||
      !Number.isFinite(Date.parse(payload.timestamp))
    ) {
      throw new Error('Farm record timestamp is invalid.');
    }
    timestamp = payload.timestamp;
  }

  await migrateLegacyQueue();
  let duplicateConflict = false;
  await withQueueWriteLock(async () => {
    await ensureAuthContextIsCurrent(authContext);
    const currentQueue = await readStoredQueue(ownerId);
    const existingIndex = currentQueue.findIndex(
      record => record.offlineId === offlineId,
    );
    if (existingIndex >= 0) {
      const existing = currentQueue[existingIndex];
      const duplicateMatches =
        existing.cropType === cropType &&
        existing.activity === activity &&
        existing.quantity === quantity &&
        existing.unit === 'kg' &&
        (payload.timestamp === undefined || existing.timestamp === timestamp);
      if (!duplicateMatches) {
        currentQueue[existingIndex] = {
          ...existing,
          status: FARM_RECORD_STATUS.CONFLICT,
          conflictPayload: {
            offlineId,
            ownerId,
            cropType,
            activity,
            quantity,
            unit: 'kg',
            timestamp,
          },
          lastError:
            'This farm record identifier is already used for different activity data.',
        };
        await storage.setItem(
          accountQueueStorageKey(ownerId),
          JSON.stringify(currentQueue),
        );
        publishQueueChange();
        duplicateConflict = true;
      }
      return;
    }

    currentQueue.push({
      offlineId,
      ownerId,
      cropType,
      activity,
      quantity,
      unit: 'kg',
      timestamp,
      status: FARM_RECORD_STATUS.PENDING,
      attemptCount: 0,
    });
    await storage.setItem(
      accountQueueStorageKey(ownerId),
      JSON.stringify(currentQueue),
    );
    publishQueueChange();
  });

  if (duplicateConflict) {
    throw new Error(
      'This farm record identifier is already used for different activity data.',
    );
  }

  if (!isBrowserOffline()) {
    processSyncQueue().catch(error => {
      console.error('Farm record synchronization could not be started.', error);
    });
  }
  return true;
};

export const clearFarmRecordsForCurrentAccount = async () => {
  const authContext = await requireCurrentAuthContext();
  await migrateLegacyQueue();

  await withQueueWriteLock(async () => {
    await ensureAuthContextIsCurrent(authContext);
    await storage.removeItem(accountQueueStorageKey(authContext.ownerId));
    publishQueueChange();
  });
};

const syncPendingRecords = async (authContext, controller, generation) => {
  const {ownerId, token} = authContext;
  if (isBrowserOffline()) {
    return false;
  }

  try {
    while (true) {
      if (
        controller.signal.aborted ||
        generation !== authGeneration ||
        !isSameAuthContext(await getCurrentAuthContext(), authContext)
      ) {
        return false;
      }

      const queue = await readQueue(ownerId);
      const now = Date.now();
      const records = getPendingAndFailedRecords(queue)
        .filter(
          record =>
            record.status === FARM_RECORD_STATUS.PENDING &&
            (!Number.isFinite(record.nextRetryAt) || record.nextRetryAt <= now),
        )
        .slice(0, MAX_SYNC_BATCH_SIZE);
      if (records.length === 0) {
        scheduleNextRetry(ownerId, queue);
        const hasUnresolvedRecords = queue.some(record =>
          [
            FARM_RECORD_STATUS.PENDING,
            FARM_RECORD_STATUS.SYNCING,
            FARM_RECORD_STATUS.FAILED,
            FARM_RECORD_STATUS.CONFLICT,
          ].includes(record.status),
        );
        return !hasUnresolvedRecords;
      }

      const offlineIds = records.map(record => record.offlineId);
      await updateQueueRecords(ownerId, offlineIds, record => ({
        ...record,
        status: FARM_RECORD_STATUS.SYNCING,
        syncingAt: now,
        nextRetryAt: null,
      }));

      let response;
      let result;
      try {
        response = await fetch(`${API_BASE_URL}/farm-records/sync`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            records: records.map(
              ({offlineId, cropType, activity, quantity, unit, timestamp}) => ({
                offlineId,
                cropType,
                activity,
                quantity,
                unit,
                timestamp,
              }),
            ),
          }),
          signal: controller.signal,
        });
        if (response.status === 409) {
          let conflictMessage = 'The server reported a farm record conflict.';
          try {
            const conflictResult = await response.json();
            if (typeof conflictResult?.message === 'string') {
              conflictMessage = conflictResult.message;
            }
          } catch {
            // A 409 remains a conflict even when its response body is invalid.
          }
          await updateQueueRecords(ownerId, offlineIds, record => ({
            ...record,
            status: FARM_RECORD_STATUS.CONFLICT,
            conflictPayload: null,
            lastError: conflictMessage,
            lastAttemptAt: new Date().toISOString(),
            syncingAt: null,
          }));
          return false;
        }

        result = await response.json();
        if (!response.ok || result?.success !== true) {
          throw new Error('The server did not confirm farm record sync.');
        }
      } catch (error) {
        if (controller.signal.aborted || generation !== authGeneration) {
          await updateQueueRecords(ownerId, offlineIds, record => ({
            ...record,
            status: FARM_RECORD_STATUS.PENDING,
            syncingAt: null,
            nextRetryAt: null,
          }));
          return false;
        }
        const attemptedAt = new Date().toISOString();
        const failedQueue = await updateQueueRecords(
          ownerId,
          offlineIds,
          record => {
            const attemptCount = (Number(record.attemptCount) || 0) + 1;
            const terminal = attemptCount >= MAX_SYNC_RETRIES;
            return {
              ...record,
              status: terminal
                ? FARM_RECORD_STATUS.FAILED
                : FARM_RECORD_STATUS.PENDING,
              attemptCount,
              lastAttemptAt: attemptedAt,
              lastError:
                error instanceof Error ? error.message : SYNC_FAILURE_MESSAGE,
              nextRetryAt: terminal
                ? null
                : Date.now() + getFarmRecordRetryDelay(attemptCount),
              syncingAt: null,
            };
          },
        );
        scheduleNextRetry(ownerId, failedQueue);
        console.error(
          'Farm record synchronization failed; records remain saved for retry.',
        );
        return false;
      }

      if (
        controller.signal.aborted ||
        generation !== authGeneration ||
        !isSameAuthContext(await getCurrentAuthContext(), authContext)
      ) {
        await updateQueueRecords(ownerId, offlineIds, record => ({
          ...record,
          status: FARM_RECORD_STATUS.PENDING,
          syncingAt: null,
          nextRetryAt: null,
        }));
        return false;
      }

      const syncedAt = new Date().toISOString();
      await updateQueueRecords(ownerId, offlineIds, record => ({
        ...record,
        status: FARM_RECORD_STATUS.SYNCED,
        lastAttemptAt: syncedAt,
        syncedAt,
        lastError: null,
        nextRetryAt: null,
        syncingAt: null,
      }));
    }
  } catch {
    console.error(
      'Farm record synchronization could not access browser storage.',
    );
    return false;
  }
};

/** Upload due pending records using the existing authenticated contract. */
export const processSyncQueue = async () => {
  let authContext;
  try {
    authContext = await getCurrentAuthContext();
  } catch {
    return false;
  }

  if (!authContext || isBrowserOffline()) {
    return false;
  }

  const {ownerId} = authContext;
  const existingSync = syncInProgressByOwner.get(ownerId);
  if (existingSync) {
    return existingSync.promise;
  }

  const entry = {
    controller: new AbortController(),
    promise: null,
  };
  const syncPromise = syncPendingRecords(
    authContext,
    entry.controller,
    authGeneration,
  ).finally(() => {
    if (syncInProgressByOwner.get(ownerId) === entry) {
      syncInProgressByOwner.delete(ownerId);
    }
  });
  entry.promise = syncPromise;
  syncInProgressByOwner.set(ownerId, entry);
  return syncPromise;
};

export const retryFailedFarmRecords = async () => {
  const authContext = await requireCurrentAuthContext();
  await migrateLegacyQueue();
  let retryCount = 0;
  await withQueueWriteLock(async () => {
    await ensureAuthContextIsCurrent(authContext);
    const queue = await readStoredQueue(authContext.ownerId);
    const retryQueue = queue.map(record => {
      if (record.status !== FARM_RECORD_STATUS.FAILED) {
        return record;
      }
      retryCount += 1;
      return {
        ...record,
        status: FARM_RECORD_STATUS.PENDING,
        attemptCount: 0,
        nextRetryAt: null,
        lastError: null,
      };
    });
    if (retryCount > 0) {
      await storage.setItem(
        accountQueueStorageKey(authContext.ownerId),
        JSON.stringify(retryQueue),
      );
      publishQueueChange();
    }
  });
  if (retryCount === 0) {
    return false;
  }
  return processSyncQueue();
};

const handleAuthChange = () => {
  authGeneration += 1;
  for (const entry of syncInProgressByOwner.values()) {
    entry.controller.abort();
  }
  syncInProgressByOwner.clear();
  for (const timer of retryTimersByOwner.values()) {
    clearTimeout(timer);
  }
  retryTimersByOwner.clear();
};

if (typeof window !== 'undefined') {
  window.addEventListener(AUTH_CHANGE_EVENT, handleAuthChange);
}

/** Retry queue processing when the browser reports a network transition. */
export const initNetworkSyncListener = () => {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleOnline = () => {
    return processSyncQueue().catch(error => {
      console.error('Farm record synchronization could not be started.', error);
    });
  };
  window.addEventListener('online', handleOnline);
  return () => window.removeEventListener('online', handleOnline);
};
