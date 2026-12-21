import {PermissionsAndroid, Platform} from 'react-native';
import Geolocation, {
  type GeolocationError,
} from '@react-native-community/geolocation';

import type {FarmCenter} from './farmApi';

const getPosition = (enableHighAccuracy = true) =>
  new Promise<FarmCenter>((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      (error: GeolocationError) =>
        reject(
          new Error(
            error.code === 1
              ? 'Location permission was denied.'
              : 'Could not get your current location.',
          ),
        ),
      {enableHighAccuracy, timeout: 15000, maximumAge: 30000},
    );
  });

export const getFarmDeviceLocation = async (): Promise<FarmCenter> => {
  if (Platform.OS === 'android') {
    const permissions = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ]);
    const fineGranted =
      permissions[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
      PermissionsAndroid.RESULTS.GRANTED;
    const coarseGranted =
      permissions[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
      PermissionsAndroid.RESULTS.GRANTED;
    if (!fineGranted && !coarseGranted) {
      throw new Error('Location permission was denied.');
    }
    try {
      return await getPosition(fineGranted);
    } catch (error) {
      if (error instanceof Error && error.message.includes('permission')) {
        throw error;
      }
      return getPosition(false);
    }
  }

  if (Platform.OS === 'ios') {
    await new Promise<void>((resolve, reject) => {
      Geolocation.requestAuthorization(resolve, (error: GeolocationError) =>
        reject(
          new Error(
            error.code === 1
              ? 'Location permission was denied.'
              : 'Unable to request location permission.',
          ),
        ),
      );
    });
  }

  try {
    return await getPosition();
  } catch (error) {
    if (error instanceof Error && error.message.includes('permission')) {
      throw error;
    }
    return getPosition(false);
  }
};
