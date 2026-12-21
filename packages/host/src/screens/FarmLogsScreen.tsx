import React, {useCallback, useState} from 'react';

import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
} from 'super-app-showcase-sdk';

import {
  getPendingFarmRecords,
  processSyncQueue,
  saveToOfflineQueue,
} from '../database/syncQueue';
import {colors} from '../theme';
import {useFocusEffect} from '@react-navigation/native';

const FarmLogsScreen = () => {
  const [crop, setCrop] = useState('');
  const [activity, setActivity] = useState('');
  const [weight, setWeight] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState('');

  const refreshPendingCount = useCallback(async () => {
    try {
      const records = await getPendingFarmRecords();
      setPendingCount(records.length);
    } catch (error) {
      console.error('FarmLogsScreen: Unable to read offline records', error);
      setMessage(
        error instanceof Error
          ? error.message
          : 'Saved farm records could not be loaded.',
      );
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshPendingCount();
    }, [refreshPendingCount]),
  );

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      await saveToOfflineQueue({crop, activity, weight});
      setCrop('');
      setActivity('');
      setWeight('');
      setMessage('Farm activity saved on this device.');
      await refreshPendingCount();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Farm activity could not be saved.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setMessage('');
    try {
      const synced = await processSyncQueue();
      await refreshPendingCount();
      setMessage(
        synced
          ? 'Farm records are synchronized.'
          : 'Records remain saved on this device. Check your connection and sign-in, then try again.',
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          Platform.OS === 'web' && styles.webContent,
        ]}
        keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Farm activity log</Text>
        <Text style={styles.subtitle}>
          Record activities offline. Saved entries sync securely when you are
          online and signed in.
        </Text>

        <View style={styles.card}>
          <Text style={styles.fieldLabel}>Crop</Text>
          <TextInput
            value={crop}
            onChangeText={setCrop}
            placeholder="e.g. Maize"
            placeholderTextColor={colors.secondaryText}
            style={styles.input}
            maxLength={100}
            accessibilityLabel="Crop"
          />

          <Text style={styles.fieldLabel}>Activity</Text>
          <TextInput
            value={activity}
            onChangeText={setActivity}
            placeholder="e.g. Planting or harvest"
            placeholderTextColor={colors.secondaryText}
            style={styles.input}
            maxLength={100}
            accessibilityLabel="Activity"
          />

          <Text style={styles.fieldLabel}>Quantity (kg)</Text>
          <TextInput
            value={weight}
            onChangeText={setWeight}
            placeholder="0"
            placeholderTextColor={colors.secondaryText}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Quantity in kilograms"
          />

          <Pressable
            style={[styles.primaryButton, saving && styles.disabledButton]}
            onPress={handleSave}
            disabled={saving}
            accessibilityRole="button">
            {saving ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.primaryButtonText}>Save activity</Text>
            )}
          </Pressable>
        </View>

        <View style={styles.syncCard}>
          <View>
            <Text style={styles.pendingLabel}>Waiting to sync</Text>
            <Text style={styles.pendingCount}>{pendingCount}</Text>
          </View>
          <Pressable
            style={[styles.syncButton, syncing && styles.disabledButton]}
            onPress={handleSync}
            disabled={syncing}
            accessibilityRole="button">
            {syncing ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.primaryButtonText}>Sync now</Text>
            )}
          </Pressable>
        </View>
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 22,
    gap: 18,
  },
  webContent: {
    alignSelf: 'center',
    maxWidth: 760,
    width: '100%',
  },
  title: {
    color: colors.onBackground,
    fontSize: 26,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.secondaryText,
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    elevation: 2,
    shadowColor: colors.shadow,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 7,
  },
  fieldLabel: {
    color: colors.onSurface,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    color: colors.onSurface,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 10,
    justifyContent: 'center',
    marginTop: 20,
    minHeight: 48,
  },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  syncCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 18,
    elevation: 1,
    shadowColor: colors.shadow,
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 5,
  },
  pendingLabel: {
    color: colors.secondaryText,
    fontSize: 14,
  },
  pendingCount: {
    color: colors.onSurface,
    fontSize: 26,
    fontWeight: '700',
    marginTop: 4,
  },
  syncButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 10,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 112,
    paddingHorizontal: 16,
  },
  disabledButton: {
    opacity: 0.65,
  },
  message: {
    color: colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
  },
});

export default FarmLogsScreen;
