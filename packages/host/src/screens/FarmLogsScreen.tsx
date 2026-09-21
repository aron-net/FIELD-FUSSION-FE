import React, { useEffect } from 'react';
import { StyleSheet, SafeAreaView, Alert, View, Text } from 'react-native';
import { WebView } from 'react-native-webview';
import { saveToOfflineQueue, initNetworkSyncListener } from '../database/syncQueue';
import { colors } from '../theme';

export default function FarmLogsScreen() {

    // Initialize the automated background queue synchronization listener when screen mounts
    useEffect(() => {
        initNetworkSyncListener();
    }, []);

    // Catches and processes stringified JSON data incoming from the local WebView browser form
    const onMessageReceived = async (event: any) => {
        try {
            const targetData = JSON.parse(event.nativeEvent.data);

            if (targetData.action === 'SAVE_FARM_RECORD') {
                // Pass the structural payload block right into our AsyncStorage engine array
                const wasSaved = await saveToOfflineQueue(targetData);

                if (wasSaved) {
                    Alert.alert(
                        "Record Saved",
                        `Successfully wrote record for ${targetData.crop} to device storage.\n\n0 KB data used! It will sync automatically when your mobile network connection returns.`
                    );
                } else {
                    Alert.alert("Storage Error", "Could not commit record to local disk memory.");
                }
            }
        } catch (err) {
            console.error("Native Bridge Pipeline Error: ", err);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerText}>EzyFarm Field Logs</Text>
            </View>
            <WebView
                // Points natively to the data-free internal Android package asset workspace directory
                source={{ uri: 'file:///android_asset/mini-apps/farm-logs/index.html' }}
                originWhitelist={['*']}
                allowFileAccess={true}
                allowUniversalAccessFromFileURLs={true}
                domStorageEnabled={true}
                onMessage={onMessageReceived}
                cacheMode="LOAD_CACHE_ELSE_NETWORK"
                style={styles.webview}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#1b4d3e' // Primary Brand Green
    },
    header: {
        padding: 16,
        backgroundColor: '#1b4d3e',
        alignItems: 'center'
    },
    headerText: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: 'bold'
    },
    webview: {
        flex: 1,
        backgroundColor: colors.background || '#f9f9f9'
    }
});
