import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import AuthService from 'auth/src/services/AuthService';
import {API_BASE_URL} from '../services/apiConfig';
import {
  FARM_RECORD_STATUS,
  MAX_SYNC_RETRIES,
  getFarmRecordRetryDelay,
  getFarmRecordStatusCounts,
  normalizeFarmRecordStatus,
} from './syncQueuePolicy';

const QUEUE_STORAGE_KEY = '@ezyfarm_offline_records_queue';
const MAX_SYNC_BATCH_SIZE = 500;
let activeSync = null;
let authGeneration = 0;
let retryTimer = null;

const readQueue = async () => {
  const existingQueueRaw = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
  if (!existingQueueRaw) {
    return [];
  }

  const queue = JSON.parse(existingQueueRaw);
  if (!Array.isArray(queue)) {
    throw new Error('Stored farm records queue is invalid.');
  }

  return queue.map(record => ({
    ...record,
    status: normalizeFarmRecordStatus(record?.status),
  }));
};

const writeQueue = queue =>
  AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));

const updateQueueRecords = async (ownerId, offlineIds, update) => {
  const ids = new Set(offlineIds);
  const queue = await readQueue();
  const updatedQueue = queue.map(record =>
    record.ownerId === ownerId && ids.has(record.offlineId)
      ? update(record)
      : record,
  );
  await writeQueue(updatedQueue);
  return updatedQueue;
};

const scheduleRetry = retryAt => {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
  }
  retryTimer = setTimeout(
    () => {
      retryTimer = null;
      processSyncQueue().catch(error => {
        console.error('Farm record retry could not be started:', error);
      });
    },
    Math.max(0, retryAt - Date.now()),
  );
};

const scheduleNextRetry = queue => {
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
    scheduleRetry(nextRetryAt);
  } else if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
};

const getCurrentOwnerId = async () => {
  const user = await AuthService.shared.getUser();
  const ownerId =
    user && typeof user === 'object'
      ? typeof user.id === 'string' && user.id.trim()
        ? user.id
        : typeof user._id === 'string' && user._id.trim()
          ? user._id
          : null
      : null;
  if (!ownerId) {
    throw new Error('Sign in again to securely save and sync farm records.');
  }

  return ownerId;
};

const getCurrentAuthContext = async () => {
  const storedAuth = await AuthService.shared.getStoredAuth();
  const token =
    typeof storedAuth?.token === 'string' && storedAuth.token
      ? storedAuth.token
      : null;
  const user = storedAuth?.user;
  const ownerId =
    user && typeof user === 'object'
      ? typeof user.id === 'string' && user.id.trim()
        ? user.id
        : typeof user._id === 'string' && user._id.trim()
          ? user._id
          : null
      : null;

  return token && ownerId ? {token, ownerId} : null;
};

const isSameAuthContext = (left, right) =>
  left?.token === right?.token && left?.ownerId === right?.ownerId;

const isSyncContextCurrent = async (authContext, controller, generation) => {
  if (controller.signal.aborted || generation !== authGeneration) {
    return false;
  }

  const currentAuthContext = await getCurrentAuthContext();
  return (
    !controller.signal.aborted &&
    generation === authGeneration &&
    isSameAuthContext(currentAuthContext, authContext)
  );
};

export const getPendingFarmRecords = async () => {
  const ownerId = await getCurrentOwnerId();
  return (await readQueue()).filter(
    item =>
      (item.status === FARM_RECORD_STATUS.PENDING ||
        item.status === FARM_RECORD_STATUS.SYNCING) &&
      item.ownerId === ownerId,
  );
};

export const getFarmRecordSyncStatus = async () => {
  const authContext = await getCurrentAuthContext();
  if (!authContext) {
    return {
      authenticated: false,
      ...getFarmRecordStatusCounts([]),
      lastSyncedAt: null,
    };
  }

  const records = (await readQueue()).filter(
    item => item.ownerId === authContext.ownerId,
  );
  const latestAuthContext = await getCurrentAuthContext();
  if (!isSameAuthContext(latestAuthContext, authContext)) {
    return {
      authenticated: false,
      ...getFarmRecordStatusCounts([]),
      lastSyncedAt: null,
    };
  }
  return {
    authenticated: true,
    ...getFarmRecordStatusCounts(records),
    lastSyncedAt: null,
  };
};

/** Save a farm activity locally before attempting to synchronize it. */
export const saveToOfflineQueue = async webviewPayload => {
  try {
    const cropType =
      typeof webviewPayload.crop === 'string' ? webviewPayload.crop.trim() : '';
    const activity =
      typeof webviewPayload.activity === 'string'
        ? webviewPayload.activity.trim()
        : '';
    const quantity = Number(webviewPayload.weight);
    if (
      !cropType ||
      cropType.length > 100 ||
      !activity ||
      activity.length > 100 ||
      !Number.isFinite(quantity) ||
      quantity < 0
    ) {
      throw new Error(
        'Farm records require a crop, activity, and valid weight.',
      );
    }

    const ownerId = await getCurrentOwnerId();
    const offlineId =
      typeof webviewPayload.offlineId === 'string' &&
      webviewPayload.offlineId.trim()
        ? webviewPayload.offlineId.trim()
        : `ezy_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    if (offlineId.length > 200) {
      throw new Error(
        'Farm record identifiers must be 200 characters or fewer.',
      );
    }

    const newRecord = {
      offlineId,
      ownerId,
      cropType,
      activity,
      quantity,
      unit: 'kg',
      timestamp: new Date().toISOString(),
      status: 'pending',
    };
    if (webviewPayload.timestamp !== undefined) {
      if (
        typeof webviewPayload.timestamp !== 'string' ||
        !Number.isFinite(Date.parse(webviewPayload.timestamp))
      ) {
        throw new Error('Farm record timestamp is invalid.');
      }
      newRecord.timestamp = webviewPayload.timestamp;
    }

    const currentQueue = await readQueue();
    const existingIndex = currentQueue.findIndex(
      record => record.ownerId === ownerId && record.offlineId === offlineId,
    );
    if (existingIndex >= 0) {
      const existing = currentQueue[existingIndex];
      const matchesPayload =
        existing.cropType === cropType &&
        existing.activity === activity &&
        existing.quantity === quantity &&
        existing.unit === 'kg' &&
        (webviewPayload.timestamp === undefined ||
          existing.timestamp === newRecord.timestamp);
      if (!matchesPayload) {
        currentQueue[existingIndex] = {
          ...existing,
          status: FARM_RECORD_STATUS.CONFLICT,
          conflictPayload: newRecord,
          lastError:
            'This farm record identifier is already used for different activity data.',
        };
        await writeQueue(currentQueue);
        throw new Error(currentQueue[existingIndex].lastError);
      }
    } else {
      currentQueue.push({
        ...newRecord,
        status: FARM_RECORD_STATUS.PENDING,
        attemptCount: 0,
      });
      await writeQueue(currentQueue);
    }

    void processSyncQueue().catch(error => {
      console.error('Farm record synchronization could not be started:', error);
    });

    return true;
  } catch (error) {
    console.error(
      'Sync Queue Engine: Error writing row data to disk storage memory:',
      error,
    );
    throw error;
  }
};

/** Upload authenticated pending records in batches accepted by the backend. */
export const processSyncQueue = async () => {
  if (activeSync) {
    return activeSync.promise;
  }

  const entry = {
    controller: new AbortController(),
    generation: authGeneration,
    promise: null,
  };
  const syncPromise = syncPendingRecords(
    entry.controller,
    entry.generation,
  ).finally(() => {
    if (activeSync === entry) {
      activeSync = null;
    }
  });
  entry.promise = syncPromise;
  activeSync = entry;
  return syncPromise;
};

const syncPendingRecords = async (controller, generation) => {
  try {
    const netState = await NetInfo.fetch();
    if (!netState.isConnected || netState.isInternetReachable === false) {
      return false;
    }

    const authContext = await getCurrentAuthContext();
    if (!authContext) {
      console.warn('Farm record sync skipped: sign in to sync saved records.');
      return false;
    }
    const {ownerId, token} = authContext;

    while (true) {
      if (!(await isSyncContextCurrent(authContext, controller, generation))) {
        return false;
      }

      const currentQueue = await readQueue();
      const ownerQueue = currentQueue.filter(item => item.ownerId === ownerId);
      const now = Date.now();
      const pendingRecords = ownerQueue
        .filter(
          item =>
            item.status === FARM_RECORD_STATUS.PENDING &&
            (!Number.isFinite(item.nextRetryAt) || item.nextRetryAt <= now),
        )
        .slice(0, MAX_SYNC_BATCH_SIZE);
      if (pendingRecords.length === 0) {
        scheduleNextRetry(ownerQueue);
        const hasUnresolvedRecords = ownerQueue.some(item =>
          [
            FARM_RECORD_STATUS.PENDING,
            FARM_RECORD_STATUS.SYNCING,
            FARM_RECORD_STATUS.FAILED,
            FARM_RECORD_STATUS.CONFLICT,
          ].includes(item.status),
        );
        return (
          !hasUnresolvedRecords &&
          isSyncContextCurrent(authContext, controller, generation)
        );
      }
      if (!(await isSyncContextCurrent(authContext, controller, generation))) {
        return false;
      }

      const pendingIds = new Set(
        pendingRecords.map(record => record.offlineId),
      );
      const syncingQueue = currentQueue.map(record =>
        record.ownerId === ownerId && pendingIds.has(record.offlineId)
          ? {
              ...record,
              status: FARM_RECORD_STATUS.SYNCING,
              syncingAt: now,
              nextRetryAt: null,
            }
          : record,
      );
      await writeQueue(syncingQueue);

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
            records: pendingRecords.map(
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
          await updateQueueRecords(ownerId, [...pendingIds], record => ({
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
          throw new Error(
            typeof result?.message === 'string'
              ? result.message
              : `Farm record sync failed with status ${response.status}.`,
          );
        }
      } catch (error) {
        if (controller.signal.aborted || generation !== authGeneration) {
          await updateQueueRecords(ownerId, [...pendingIds], record => ({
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
          [...pendingIds],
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
                error instanceof Error
                  ? error.message
                  : 'Farm record sync failed.',
              nextRetryAt: terminal
                ? null
                : Date.now() + getFarmRecordRetryDelay(attemptCount),
              syncingAt: null,
            };
          },
        );
        scheduleNextRetry(failedQueue.filter(item => item.ownerId === ownerId));
        console.error('Farm record sync failed; records remain queued:', error);
        return false;
      }

      if (!(await isSyncContextCurrent(authContext, controller, generation))) {
        await updateQueueRecords(ownerId, [...pendingIds], record => ({
          ...record,
          status: FARM_RECORD_STATUS.PENDING,
          syncingAt: null,
          nextRetryAt: null,
        }));
        return false;
      }

      const latestQueue = await readQueue();
      const remainingQueue = latestQueue.filter(
        item =>
          !(
            item.status === FARM_RECORD_STATUS.SYNCING &&
            item.ownerId === ownerId &&
            pendingIds.has(item.offlineId)
          ),
      );
      await writeQueue(remainingQueue);
    }
  } catch (error) {
    if (controller.signal.aborted || generation !== authGeneration) {
      return false;
    }
    console.error('Farm record sync failed; records remain queued:', error);
    return false;
  }
};

export const retryFailedFarmRecords = async () => {
  const ownerId = await getCurrentOwnerId();
  const queue = await readQueue();
  let retryCount = 0;
  const updatedQueue = queue.map(record => {
    if (
      record.ownerId !== ownerId ||
      record.status !== FARM_RECORD_STATUS.FAILED
    ) {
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
  if (retryCount === 0) {
    return false;
  }
  await writeQueue(updatedQueue);
  return processSyncQueue();
};

const handleAuthChange = () => {
  authGeneration += 1;
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (activeSync) {
    activeSync.controller.abort();
    activeSync = null;
  }
};

AuthService.shared.subscribeToAuthChanges(handleAuthChange);

/** Retry pending uploads when network connectivity is restored. */
export const initNetworkSyncListener = () => {
  return NetInfo.addEventListener(state => {
    if (state.isConnected && state.isInternetReachable) {
      return processSyncQueue().catch(error => {
        console.error('Farm record sync could not be started:', error);
      });
    }
    return undefined;
  });
};
