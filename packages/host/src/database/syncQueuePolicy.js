export const FARM_RECORD_STATUS = Object.freeze({
  PENDING: 'PENDING',
  SYNCING: 'SYNCING',
  FAILED: 'FAILED',
  CONFLICT: 'CONFLICT',
  SYNCED: 'SYNCED',
});

export const MAX_SYNC_RETRIES = 5;

const BASE_RETRY_DELAY_MS = 2000;
const MAX_RETRY_DELAY_MS = 5 * 60 * 1000;

export const normalizeFarmRecordStatus = status => {
  const normalized = String(status || '').toUpperCase();
  return Object.values(FARM_RECORD_STATUS).includes(normalized)
    ? normalized
    : FARM_RECORD_STATUS.PENDING;
};

export const getFarmRecordRetryDelay = (retryCount, random = Math.random) => {
  const exponentialDelay = Math.min(
    BASE_RETRY_DELAY_MS * 2 ** Math.max(0, retryCount - 1),
    MAX_RETRY_DELAY_MS,
  );
  const jitteredDelay = exponentialDelay * (0.5 + random());
  return Math.min(Math.round(jitteredDelay), MAX_RETRY_DELAY_MS);
};

export const getFarmRecordStatusCounts = records => ({
  pendingCount: records.filter(
    record => record.status === FARM_RECORD_STATUS.PENDING,
  ).length,
  syncingCount: records.filter(
    record => record.status === FARM_RECORD_STATUS.SYNCING,
  ).length,
  failedCount: records.filter(
    record => record.status === FARM_RECORD_STATUS.FAILED,
  ).length,
  conflictCount: records.filter(
    record => record.status === FARM_RECORD_STATUS.CONFLICT,
  ).length,
  syncedCount: records.filter(
    record => record.status === FARM_RECORD_STATUS.SYNCED,
  ).length,
});
