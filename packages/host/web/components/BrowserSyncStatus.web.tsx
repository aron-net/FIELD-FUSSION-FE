import React, {useCallback, useEffect, useRef, useState} from 'react';

import {Pressable, StyleSheet, Text, View} from 'react-native';

import {
  getFarmRecordSyncStatus,
  processSyncQueue,
  retryFailedFarmRecords,
} from '../../src/database/syncQueue.web';
import {colors} from '../../src/theme';

type SyncStatus = {
  authenticated: boolean;
  pendingCount: number;
  syncingCount: number;
  failedCount: number;
  conflictCount: number;
  syncedCount: number;
  lastSyncedAt: string | null;
};

type BrowserWindow = {
  addEventListener: (eventName: string, listener: () => void) => void;
  removeEventListener: (eventName: string, listener: () => void) => void;
};

const isBrowserOnline = () => {
  const browserGlobal = globalThis as typeof globalThis & {
    navigator?: {onLine?: boolean};
  };
  return browserGlobal.navigator?.onLine !== false;
};

const getBrowserWindow = () => {
  const browserGlobal = globalThis as typeof globalThis & {
    window?: BrowserWindow;
  };
  return browserGlobal.window;
};

const emptyStatus: SyncStatus = {
  authenticated: false,
  pendingCount: 0,
  syncingCount: 0,
  failedCount: 0,
  conflictCount: 0,
  syncedCount: 0,
  lastSyncedAt: null,
};

const BrowserSyncStatus = () => {
  const [isOnline, setIsOnline] = useState(isBrowserOnline);
  const [status, setStatus] = useState(emptyStatus);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const refreshRequest = useRef(0);

  const refreshStatus = useCallback(async () => {
    const requestId = ++refreshRequest.current;
    try {
      const nextStatus = await getFarmRecordSyncStatus();
      if (requestId !== refreshRequest.current) {
        return;
      }
      setStatus(nextStatus);
      setStorageUnavailable(false);
    } catch {
      if (requestId !== refreshRequest.current) {
        return;
      }
      setStatus(current => ({...current, authenticated: true}));
      setStorageUnavailable(true);
    }
  }, []);

  useEffect(() => {
    const browserWindow = getBrowserWindow();
    if (!browserWindow) {
      return undefined;
    }

    const updateNetworkStatus = () => setIsOnline(isBrowserOnline());
    const refresh = () => {
      refreshStatus().catch(error => {
        console.error('Unable to refresh browser farm sync status.', error);
      });
    };
    const handleAuthChange = () => {
      refreshRequest.current += 1;
      setStatus(emptyStatus);
      setStorageUnavailable(false);
      refresh();
    };

    updateNetworkStatus();
    refresh();
    browserWindow.addEventListener('online', updateNetworkStatus);
    browserWindow.addEventListener('offline', updateNetworkStatus);
    browserWindow.addEventListener('ezyfarm:auth-change', handleAuthChange);
    browserWindow.addEventListener('ezyfarm:farm-record-sync', refresh);

    return () => {
      browserWindow.removeEventListener('online', updateNetworkStatus);
      browserWindow.removeEventListener('offline', updateNetworkStatus);
      browserWindow.removeEventListener(
        'ezyfarm:auth-change',
        handleAuthChange,
      );
      browserWindow.removeEventListener('ezyfarm:farm-record-sync', refresh);
      refreshRequest.current += 1;
    };
  }, [refreshStatus]);

  const handleRetry = async () => {
    setSyncing(true);
    setRetryError(null);
    try {
      if (status.failedCount > 0) {
        await retryFailedFarmRecords();
      } else {
        await processSyncQueue();
      }
      await refreshStatus();
    } catch (error) {
      console.error('Unable to retry farm record synchronization.', error);
      setRetryError('Unable to retry farm record synchronization.');
    } finally {
      setSyncing(false);
    }
  };

  const networkLabel = isOnline ? 'Online' : 'Offline';
  const waitingCount = status.pendingCount + status.syncingCount;
  let queueLabel = 'Sign in to see farm sync status';

  if (status.authenticated && storageUnavailable) {
    queueLabel = 'Farm record storage is unavailable';
  } else if (status.authenticated) {
    queueLabel = `Pending: ${status.pendingCount} · Syncing: ${status.syncingCount} · Failed: ${status.failedCount} · Conflicts: ${status.conflictCount}`;
    if (status.lastSyncedAt) {
      queueLabel += ` · Last sync: ${new Date(status.lastSyncedAt).toLocaleString()}`;
    } else if (waitingCount === 0 && status.failedCount === 0) {
      queueLabel += ' · No farm records waiting';
    }
  }

  return (
    <View accessibilityLiveRegion="polite" style={styles.bar}>
      <Text
        style={styles.statusText}
        accessibilityLabel={`${networkLabel}. ${queueLabel}. Server reachability is not verified.`}>
        {networkLabel} · {queueLabel}
      </Text>
      {status.authenticated && (waitingCount > 0 || status.failedCount > 0) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            status.failedCount > 0 ? 'Retry Failed' : 'Sync Now'
          }
          disabled={!isOnline || syncing}
          onPress={handleRetry}
          style={styles.retryButton}>
          <Text
            style={!isOnline || syncing ? styles.disabledRetry : styles.retry}>
            {syncing
              ? 'Syncing…'
              : status.failedCount > 0
                ? 'Retry Failed'
                : 'Sync Now'}
          </Text>
        </Pressable>
      ) : null}
      {retryError ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {retryError}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statusText: {
    color: colors.secondaryText,
    flexShrink: 1,
    fontSize: 12,
  },
  retryButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  retry: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  disabledRetry: {
    color: colors.secondaryText,
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    color: colors.error,
    flexBasis: '100%',
    fontSize: 12,
  },
});

export default BrowserSyncStatus;
