import React, {useEffect, useState} from 'react';

import {
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import MapView, {Marker, UrlTile} from 'react-native-maps';

import Geolocation from '@react-native-community/geolocation';

type LocationCoords = {
  latitude: number;
  longitude: number;
  accuracy?: number;
};

const FarmMapScreen = () => {
  const [location, setLocation] = useState<LocationCoords | null>(null);
  const [loading, setLoading] = useState(true);
  const [locationError, setLocationError] = useState<string | null>(null);

  const requestLocationPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') {
      return true;
    }

    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: 'Location Permission',
          message:
            'FIELD FUSSION needs your location to show where you are on the farm map.',
          buttonPositive: 'Allow',
          buttonNegative: 'Deny',
          buttonNeutral: 'Ask Me Later',
        },
      );

      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch (error) {
      console.error(
        '[FarmMapScreen] Location permission error:',
        error,
      );

      return false;
    }
  };

  useEffect(() => {
    const loadLocation = async () => {
      console.log('[FarmMapScreen] Requesting location permission...');

      const permissionGranted = await requestLocationPermission();

      if (!permissionGranted) {
        console.log('[FarmMapScreen] Location permission denied.');

        setLocationError(
          'Location permission is required to show your current location.',
        );

        setLoading(false);

        return;
      }

      console.log('[FarmMapScreen] Location permission granted.');
      console.log('[FarmMapScreen] Getting device location...');

      Geolocation.getCurrentPosition(
        position => {
          const coords = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
          };

          console.log('[FarmMapScreen] Current location:', coords);

          setLocation(coords);
          setLoading(false);
          setLocationError(null);
        },
        error => {
          console.error(
            '[FarmMapScreen] Location error:',
            error,
          );

          setLocationError(
            'Unable to get your current location.',
          );

          setLoading(false);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 10000,
        },
      );
    };

    loadLocation();
  }, []);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator
          size="large"
          color="#163D31"
        />

        <Text style={styles.loadingTitle}>
          Finding your location
        </Text>

        <Text style={styles.loadingText}>
          Please wait while FIELD FUSSION gets your GPS location.
        </Text>
      </View>
    );
  }

  if (locationError || !location) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorIcon}>📍</Text>

        <Text style={styles.errorTitle}>
          Location unavailable
        </Text>

        <Text style={styles.errorText}>
          {locationError ||
            'We could not determine your current location.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        initialRegion={{
          latitude: location.latitude,
          longitude: location.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        }}
        mapType="none"
        showsUserLocation={false}
        showsMyLocationButton={false}
        loadingEnabled>
        <UrlTile
          urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maximumZ={19}
          flipY={false}
        />

        <Marker
          coordinate={{
            latitude: location.latitude,
            longitude: location.longitude,
          }}
          title="Your location"
          description={`Accuracy: ${
            location.accuracy
              ? `${Math.round(location.accuracy)} m`
              : 'Unknown'
          }`}
        />
      </MapView>

      <View style={styles.locationCard}>
        <Text style={styles.locationTitle}>
          📍 Your current location
        </Text>

        <Text style={styles.coordinateText}>
          Latitude: {location.latitude.toFixed(6)}
        </Text>

        <Text style={styles.coordinateText}>
          Longitude: {location.longitude.toFixed(6)}
        </Text>

        {location.accuracy !== undefined && (
          <Text style={styles.accuracyText}>
            Accuracy: {Math.round(location.accuracy)} m
          </Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7F1',
  },

  map: {
    flex: 1,
  },

  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    backgroundColor: '#F5F7F1',
  },

  loadingTitle: {
    marginTop: 16,
    fontSize: 20,
    fontWeight: '700',
    color: '#163D31',
  },

  loadingText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    color: '#6B766F',
  },

  errorIcon: {
    fontSize: 42,
    marginBottom: 12,
  },

  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#163D31',
  },

  errorText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    color: '#6B766F',
  },

  locationCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 20,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    elevation: 5,
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },

  locationTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#163D31',
    marginBottom: 8,
  },

  coordinateText: {
    fontSize: 13,
    color: '#6B766F',
    marginTop: 3,
  },

  accuracyText: {
    marginTop: 6,
    fontSize: 12,
    color: '#2D8A51',
    fontWeight: '600',
  },
});

export default FarmMapScreen;