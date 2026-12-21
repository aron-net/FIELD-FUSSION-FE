import Geolocation, {
  type GeolocationError,
} from '@react-native-community/geolocation';

import type {FarmCenter} from './farmApi';

export const getFarmDeviceLocation = (): Promise<FarmCenter> =>
  new Promise((resolve, reject) => {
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
      {enableHighAccuracy: true, timeout: 15000, maximumAge: 30000},
    );
  });
