import AuthService from 'auth/src/services/AuthService';

const LEGACY_QUEUE_KEY = '@ezyfarm_offline_records_queue';
const testRunId =
  new URLSearchParams(window.location.search).get('run') ||
  window.crypto.randomUUID();
const ACCOUNT_A = `stage31-${testRunId}-account-a`;
const ACCOUNT_B = `stage31-${testRunId}-account-b`;
const ACCOUNT_C = `stage31-${testRunId}-account-c`;
const LEGACY_A_ID = `stage31-${testRunId}-legacy-a`;
const LEGACY_B_ID = `stage31-${testRunId}-legacy-b`;
const ORPHAN_ID = `stage31-${testRunId}-ownerless`;
const RECORD_A_ID = `stage31-${testRunId}-record-a`;
const RECORD_B_ID = `stage31-${testRunId}-record-b`;
const root = document.getElementById('root');

if (!root) {
  throw new Error('The browser storage test root is missing.');
}

const setOffline = offline => {
  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    value: !offline,
  });
};

const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};

const setAccount = async (accountId, token) => {
  await AuthService.shared.setCredentials(token);
  await AuthService.shared.setUser({id: accountId});
};

const record = (offlineId, ownerId, cropType) => ({
  offlineId,
  ownerId,
  cropType,
  activity: 'Harvest',
  quantity: 2,
  unit: 'kg',
  timestamp: '2026-12-01T10:00:00.000Z',
  status: 'pending',
});

const report = message => {
  root.textContent = message;
};

const runWritePhase = async queue => {
  const ownerlessRecord = {
    offlineId: ORPHAN_ID,
    cropType: 'Maize',
    activity: 'Harvest',
    quantity: 2,
    unit: 'kg',
    status: 'pending',
  };
  window.localStorage.setItem(
    LEGACY_QUEUE_KEY,
    JSON.stringify([
      record(LEGACY_A_ID, ACCOUNT_A, 'Maize'),
      record(LEGACY_B_ID, ACCOUNT_B, 'Beans'),
      ownerlessRecord,
    ]),
  );
  await setAccount(ACCOUNT_A, 'stage31-memory-token-a');

  const accountARecords = await queue.getPendingFarmRecords();
  assert(
    accountARecords.some(item => item.offlineId === LEGACY_A_ID),
    'Owner-identified legacy data was not migrated.',
  );
  assert(
    !accountARecords.some(item => item.offlineId === ORPHAN_ID),
    'An ownerless legacy record was exposed.',
  );

  await queue.saveToOfflineQueue({
    crop: 'Maize',
    activity: 'Planting',
    weight: '1.5',
    offlineId: RECORD_A_ID,
  });
  assert(
    window.localStorage.getItem(LEGACY_QUEUE_KEY) !== null,
    'The unassigned legacy record was not preserved.',
  );

  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}?phase=verify&run=${encodeURIComponent(testRunId)}`,
  );
  window.location.reload();
};

const runVerifyPhase = async queue => {
  const checks = [];
  const check = (condition, name) => {
    assert(condition, name);
    checks.push(name);
  };

  setOffline(true);
  const restoredAuth = await AuthService.shared.getStoredAuth();
  check(
    restoredAuth?.token === 'stage31-memory-token-a' &&
      restoredAuth.user?.id === ACCOUNT_A,
    'The tab session and profile are restored after reload.',
  );
  check(
    window.localStorage.getItem('@ezyfarm/keychain/ezyfarm.auth') === null,
    'Authentication was not persisted in localStorage.',
  );
  const storedSession = window.sessionStorage.getItem(
    '@ezyfarm/keychain/ezyfarm.auth',
  );
  check(
    storedSession !== null &&
      JSON.parse(storedSession).token === 'stage31-memory-token-a',
    'Authentication is scoped to the current tab session.',
  );

  const aBefore = await queue.getPendingFarmRecords();
  check(
    aBefore.some(item => item.offlineId === LEGACY_A_ID) &&
      aBefore.some(item => item.offlineId === RECORD_A_ID) &&
      !aBefore.some(item => item.offlineId === LEGACY_B_ID) &&
      !aBefore.some(item => item.offlineId === ORPHAN_ID),
    'Account A sees only its owner-scoped records after reload.',
  );

  await AuthService.shared.removeCredentials();
  check(
    window.sessionStorage.getItem('@ezyfarm/keychain/ezyfarm.auth') === null,
    'Logout clears the persisted tab session.',
  );
  await setAccount(ACCOUNT_B, 'stage31-memory-token-b');
  const bLegacy = await queue.getPendingFarmRecords();
  check(
    bLegacy.some(item => item.offlineId === LEGACY_B_ID) &&
      !bLegacy.some(item => item.offlineId === LEGACY_A_ID) &&
      !bLegacy.some(item => item.offlineId === ORPHAN_ID),
    'Account B cannot read Account A or ownerless legacy records.',
  );
  await queue.saveToOfflineQueue({
    crop: 'Beans',
    activity: 'Planting',
    weight: '3',
    offlineId: RECORD_B_ID,
  });

  const receivedRequests = [];
  window.fetch = async (url, options) => {
    const request = {
      url: String(url),
      authorization: options.headers.Authorization,
      ids: JSON.parse(options.body).records.map(item => item.offlineId),
    };
    receivedRequests.push(request);
    if (receivedRequests.length === 1) {
      throw new Error('Simulated response loss after request receipt.');
    }
    return {ok: true, json: async () => ({success: true})};
  };
  setOffline(false);
  check(
    (await queue.processSyncQueue()) === false,
    'An unconfirmed response does not mark records synchronized.',
  );
  const retryRecords = await queue.getPendingFarmRecords();
  const retryAt = Math.max(
    ...retryRecords.map(
      retryRecord => Number(retryRecord.nextRetryAt) || Date.now(),
    ),
  );
  await new Promise(resolve =>
    window.setTimeout(resolve, Math.max(0, retryAt - Date.now()) + 50),
  );
  check(
    (await queue.processSyncQueue()) === true,
    'The same records can be retried after their backoff delay.',
  );
  check(
    receivedRequests.length >= 2 &&
      receivedRequests[0].url.endsWith('/farm-records/sync') &&
      receivedRequests.every(
        request => request.authorization === 'Bearer stage31-memory-token-b',
      ) &&
      JSON.stringify([...receivedRequests[0].ids].sort()) ===
        JSON.stringify(
          receivedRequests
            .slice(1)
            .flatMap(request => request.ids)
            .sort(),
        ) &&
      !receivedRequests.some(
        request =>
          request.ids.includes(LEGACY_A_ID) ||
          request.ids.includes(RECORD_A_ID),
      ),
    'Retries reuse Account B offline IDs with B credentials only.',
  );

  await AuthService.shared.removeCredentials();
  let logoutRejected = false;
  try {
    await queue.getPendingFarmRecords();
  } catch {
    logoutRejected = true;
  }
  check(logoutRejected, 'Logout hides the previously active account queue.');

  await setAccount(ACCOUNT_A, 'stage31-memory-token-a');
  check(
    (await queue.getPendingFarmRecords()).length === 2,
    'Account B synchronization did not remove Account A pending records.',
  );
  await queue.clearFarmRecordsForCurrentAccount();
  check(
    (await queue.getPendingFarmRecords()).length === 0,
    'Account A can clear only its own queue.',
  );

  await AuthService.shared.removeCredentials();
  await setAccount(ACCOUNT_B, 'stage31-memory-token-b');
  const bStatus = await queue.getFarmRecordSyncStatus();
  check(
    bStatus.syncedCount === 2,
    'Clearing Account A did not affect Account B synchronized records.',
  );
  await queue.clearFarmRecordsForCurrentAccount();

  await AuthService.shared.removeCredentials();
  window.localStorage.removeItem(LEGACY_QUEUE_KEY);

  await setAccount(ACCOUNT_C, `stage31-memory-token-${ACCOUNT_C}`);
  const originalPut = window.IDBObjectStore.prototype.put;
  let writeRejected = false;
  try {
    window.IDBObjectStore.prototype.put = function () {
      throw new window.DOMException(
        'Injected browser storage failure.',
        'QuotaExceededError',
      );
    };
    try {
      await queue.saveToOfflineQueue({
        crop: 'Test crop',
        activity: 'Test activity',
        weight: '1',
        offlineId: `${testRunId}-failed-write`,
      });
    } catch {
      writeRejected = true;
    }
  } finally {
    window.IDBObjectStore.prototype.put = originalPut;
  }
  check(
    writeRejected,
    'An IndexedDB write failure is surfaced, not reported as saved.',
  );
  check(
    (await queue.getPendingFarmRecords()).length === 0,
    'A failed IndexedDB write did not create a pending record.',
  );
  await queue.clearFarmRecordsForCurrentAccount();
  await AuthService.shared.removeCredentials();

  report(
    `PASS: ${checks.length} real-browser IndexedDB checks\n${checks.join('\n')}`,
  );
};

const run = async () => {
  setOffline(true);
  const queue = await import('../../src/database/syncQueue.web.js');
  const phase = new URLSearchParams(window.location.search).get('phase');
  if (phase === 'verify') {
    await runVerifyPhase(queue);
  } else {
    await runWritePhase(queue);
  }
};

run().catch(error => {
  report(
    `FAIL: ${error instanceof Error ? error.message : 'Browser storage test failed.'}`,
  );
});
