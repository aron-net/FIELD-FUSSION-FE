import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';

const QUEUE_STORAGE_KEY = '@ezyfarm_offline_records_queue';

// 💡 10.0.2.2 maps directly to your local computer's localhost port from the Android Emulator.
// When deploying to a real physical smartphone testing in Uganda, swap this for your live hosting URL (e.g., Render, AWS, or local IP).
const BACKEND_API_URL = 'http://10.0.2';

/**
 * 1. Commits incoming WebView payloads directly to the phone's local storage array.
 * Uses 0 KB of internet data.
 */
export const saveToOfflineQueue = async (webviewPayload) => {
    try {
        // Read current local disk data array vault
        const existingQueueRaw = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
        const currentQueue = existingQueueRaw ? JSON.parse(existingQueueRaw) : [];

        // Transform raw bridge format into standard transactional DB schema format
        const newRecord = {
            offlineId: webviewPayload.offlineId || `ezy_${Math.random().toString(36).substring(2, 11)}`,
            cropType: webviewPayload.crop,
            activity: webviewPayload.activity,
            quantity: parseFloat(webviewPayload.weight) || 0,
            unit: 'kg',
            timestamp: webviewPayload.timestamp || new Date().toISOString(),
            status: 'pending'
        };

        // Save payload to local phone memory stack
        currentQueue.push(newRecord);
        await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(currentQueue));

        console.log('Sync Queue Engine: Committed record locally onto disk:', newRecord);

        // Run an automated proactive connection probe to upload instantly if data bundle is active
        processSyncQueue();

        return true;
    } catch (error) {
        console.error('Sync Queue Engine: Error writing row data to disk storage memory:', error);
        return false;
    }
};

/**
 * 2. Scans for unsynced files and uploads a single batch data package when connection returns.
 */
export const processSyncQueue = async () => {
    try {
        // Check local cell network status (MTN / Airtel mobile networks)
        const netState = await NetInfo.fetch();
        if (!netState.isConnected || !netState.isInternetReachable) {
            console.log('Sync Queue Engine: Handset is currently offline. Storing entries locally.');
            return;
        }

        // Pull local pending storage registry data lines
        const existingQueueRaw = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
        if (!existingQueueRaw) return;

        const currentQueue = JSON.parse(existingQueueRaw);
        const pendingRecords = currentQueue.filter(item => item.status === 'pending');

        if (pendingRecords.length === 0) {
            console.log('Sync Queue Engine: Local records log up to date. Processing skipped.');
            return;
        }

        console.log(`Sync Queue Engine: Mobile network active! Syncing batch matrix of ${pendingRecords.length} records.`);

        // Transmit highly packed JSON payload out to our Cloud API backend environment
        const response = await fetch(BACKEND_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ records: pendingRecords })
        });

        const result = await response.json();

        if (response.ok && result.success) {
            console.log('Sync Queue Engine: Database upload integrated successfully. Purging local device index.');

            // Filter out all rows that have been safely saved inside our MongoDB cloud database instance
            const optimizedQueue = currentQueue.filter(item => item.status !== 'pending');
            await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(optimizedQueue));
        } else {
            console.warn('Sync Queue Engine: Backend integration server rejected target dataset update:', result.message);
        }
    } catch (err) {
        console.error('Sync Queue Engine: Transmission pipeline system error instance:', err);
    }
};

/**
 * 3. Network Lifecycle Background Listener.
 * Fires instantly the moment a user walks back into internet coverage.
 */
export const initNetworkSyncListener = () => {
    NetInfo.addEventListener(state => {
        if (state.isConnected && state.isInternetReachable) {
            console.log('Sync Queue Engine: Network connection restored. Processing sync pipeline queues...');
            processSyncQueue();
        }
    });
};
