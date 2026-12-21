import React, {useEffect, useMemo, useRef, useState} from 'react';

import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  View,
} from 'react-native';
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
} from 'super-app-showcase-sdk';

import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {WebView, type WebViewMessageEvent} from 'react-native-webview';

import type {FarmStackParamList} from '../../navigation/TabsNavigator';
import {
  createFarm,
  getFarm,
  parseFarmCoordinates,
  searchFarmPlaces,
  updateFarm,
  type FarmCenter,
  type Farm,
  type FarmPlace,
} from '../../services/farmApi';
import {colors} from '../../theme';
import {
  calculateApproximateArea,
  calculateFarmCenter,
  getFarmBoundaryBounds,
  isFarmBoundaryWithinUganda,
  isValidFarmBoundary,
  isWithinUganda,
  UGANDA_BORDER,
  UGANDA_MAP_BOUNDS,
} from '../../services/farmGeometry';
import {getFarmDeviceLocation} from '../../services/farmLocation';
import {mapTileAvailabilityMonitorScript} from './mapTileAvailabilityMonitor';

type Props = NativeStackScreenProps<FarmStackParamList, 'CreateFarm'>;

type BoundarySelection = {
  type: 'boundary';
  points: FarmCenter[];
};

type FarmSizeUnit = 'acres' | 'hectares';
const mapTilesUnavailableMessage =
  'Map tiles are unavailable. Check your connection and retry.';
const isFarmCenter = (value: unknown): value is FarmCenter =>
  typeof value === 'object' &&
  value !== null &&
  'latitude' in value &&
  typeof value.latitude === 'number' &&
  Number.isFinite(value.latitude) &&
  value.latitude >= -90 &&
  value.latitude <= 90 &&
  'longitude' in value &&
  typeof value.longitude === 'number' &&
  Number.isFinite(value.longitude) &&
  value.longitude >= -180 &&
  value.longitude <= 180;

const isBoundarySelection = (value: unknown): value is BoundarySelection =>
  typeof value === 'object' &&
  value !== null &&
  'type' in value &&
  value.type === 'boundary' &&
  'points' in value &&
  Array.isArray(value.points) &&
  value.points.every(isFarmCenter);

const CreateFarmScreen = ({navigation, route}: Props) => {
  const [name, setName] = useState('');
  const [placeSearch, setPlaceSearch] = useState('');
  const [address, setAddress] = useState('');
  const [sizeUnit, setSizeUnit] = useState<FarmSizeUnit>('acres');
  const [points, setPoints] = useState<FarmCenter[]>([]);
  const [initialFarm, setInitialFarm] = useState<Farm | null>(null);
  const [loadingFarm, setLoadingFarm] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapAttempt, setMapAttempt] = useState(0);
  const [mapError, setMapError] = useState<string | null>(null);
  const [placeSearchMessage, setPlaceSearchMessage] = useState<string | null>(
    null,
  );
  const [placeResults, setPlaceResults] = useState<FarmPlace[]>([]);
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const mapRef = useRef<WebView<{}>>(null);
  const lastPlaceSearchRef = useRef(0);
  const editingFarmId = route.params?.farmId;

  useEffect(() => {
    if (!editingFarmId) {
      return;
    }

    let active = true;
    setLoadingFarm(true);
    getFarm(editingFarmId)
      .then(farm => {
        if (!active) {
          return;
        }
        const savedPoints = getBoundaryPoints(farm);
        setInitialFarm(farm);
        setName(farm.name);
        setAddress(farm.address ?? '');
        setPoints(savedPoints);
        if (farm.area?.unit === 'hectares') {
          setSizeUnit('hectares');
        }
        setMapLoaded(false);
        setMapAttempt(attempt => attempt + 1);
      })
      .catch(loadError => {
        console.error('[CreateFarmScreen] Farm loading error:', loadError);
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load this farm for editing.',
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoadingFarm(false);
        }
      });

    return () => {
      active = false;
    };
  }, [editingFarmId]);

  const center = useMemo(() => {
    if (!isValidFarmBoundary(points)) {
      return null;
    }

    return calculateFarmCenter(points);
  }, [points]);

  const onMapMessage = (event: WebViewMessageEvent) => {
    try {
      const selection: unknown = JSON.parse(event.nativeEvent.data);

      if (
        typeof selection === 'object' &&
        selection !== null &&
        'type' in selection &&
        selection.type === 'mapReady'
      ) {
        setMapLoaded(true);
        setMapError(null);
        mapRef.current?.injectJavaScript(
          'window.resizeFarmBoundaryMap(); true;',
        );
        return;
      }

      if (
        typeof selection === 'object' &&
        selection !== null &&
        'type' in selection &&
        selection.type === 'mapError'
      ) {
        setMapError('The map could not load. Check your internet and retry.');
        return;
      }

      if (
        typeof selection === 'object' &&
        selection !== null &&
        'type' in selection &&
        selection.type === 'mapTilesUnavailable'
      ) {
        setMapError(mapTilesUnavailableMessage);
        return;
      }

      if (
        typeof selection === 'object' &&
        selection !== null &&
        'type' in selection &&
        selection.type === 'mapTilesAvailable'
      ) {
        setMapError(current =>
          current === mapTilesUnavailableMessage ? null : current,
        );
        return;
      }

      if (
        typeof selection === 'object' &&
        selection !== null &&
        'type' in selection &&
        selection.type === 'placeFound' &&
        'name' in selection &&
        typeof selection.name === 'string' &&
        'latitude' in selection &&
        typeof selection.latitude === 'number' &&
        'longitude' in selection &&
        typeof selection.longitude === 'number'
      ) {
        setSearchingPlace(false);
        setPlaceSearchMessage(`Map moved to ${selection.name}.`);
        return;
      }

      if (
        typeof selection === 'object' &&
        selection !== null &&
        'type' in selection &&
        selection.type === 'placeSearchError' &&
        'message' in selection &&
        typeof selection.message === 'string'
      ) {
        setSearchingPlace(false);
        setPlaceSearchMessage(selection.message);
        return;
      }

      if (!isBoundarySelection(selection)) {
        throw new Error('The map sent invalid boundary coordinates.');
      }
      if (
        selection.points.length > 0 &&
        !isFarmBoundaryWithinUganda(selection.points)
      ) {
        setPlaceSearchMessage(
          'That point is outside Uganda. Choose a field corner inside Uganda.',
        );
        return;
      }

      setPoints(selection.points);
      setError(null);
      setPlaceSearchMessage(null);
    } catch (selectionError) {
      console.error('[CreateFarmScreen] Map selection error:', selectionError);
      setError(
        selectionError instanceof Error
          ? selectionError.message
          : 'Unable to read the map selection. Please try again.',
      );
    }
  };

  const moveToPlace = (place: FarmPlace) => {
    if (!isWithinUganda(place)) {
      setPlaceSearchMessage('Choose a location within Uganda.');
      setPlaceResults([]);
      return;
    }
    mapRef.current?.injectJavaScript(
      `window.setSearchPlace(${JSON.stringify(place)}); true;`,
    );
    setPlaceResults([]);
  };

  const handlePlaceSearch = () => {
    if (searchingPlace) {
      return;
    }

    const query = placeSearch.trim() || address.trim();
    if (!query) {
      setPlaceSearchMessage('Enter a place name or latitude, longitude.');
      return;
    }

    const now = Date.now();
    if (now - lastPlaceSearchRef.current < 1000) {
      setPlaceSearchMessage('Please wait a moment before searching again.');
      return;
    }

    if (!mapLoaded || !mapRef.current) {
      setPlaceSearchMessage('Wait for the map to finish loading.');
      return;
    }

    lastPlaceSearchRef.current = now;
    setSearchingPlace(true);
    setPlaceSearchMessage(null);
    try {
      const coordinates = parseFarmCoordinates(placeSearch);
      if (coordinates) {
        setSearchingPlace(false);
        moveToPlace(coordinates);
        setPlaceSearchMessage('Map moved to the entered coordinates.');
        return;
      }
    } catch (coordinateError) {
      setSearchingPlace(false);
      setPlaceSearchMessage(
        coordinateError instanceof Error
          ? coordinateError.message
          : 'Enter valid latitude, longitude coordinates.',
      );
      return;
    }

    searchFarmPlaces(query)
      .then(places => {
        if (places.length === 0) {
          setPlaceSearchMessage(
            'No matching places found. Try a nearby town or landmark.',
          );
          setPlaceResults([]);
          return;
        }
        if (places.length === 1) {
          moveToPlace(places[0]);
          setPlaceSearchMessage(`Map moved to ${places[0].name}.`);
        } else {
          setPlaceResults(places);
          setPlaceSearchMessage('Choose the correct matching place.');
        }
      })
      .catch(searchError => {
        setPlaceSearchMessage(
          searchError instanceof Error
            ? searchError.message
            : 'Unable to search for that place.',
        );
      })
      .finally(() => {
        setSearchingPlace(false);
      });
  };

  const handleCurrentLocation = () => {
    if (locating) {
      return;
    }
    if (!mapLoaded || !mapRef.current) {
      setPlaceSearchMessage('Wait for the map to finish loading.');
      return;
    }

    setLocating(true);
    getFarmDeviceLocation()
      .then(position => {
        if (!isWithinUganda(position)) {
          setPlaceSearchMessage(
            'Your current location is outside Uganda. Search for the farm location in Uganda instead.',
          );
          return;
        }
        const place = {
          name: 'Your current location',
          latitude: position.latitude,
          longitude: position.longitude,
        };
        moveToPlace(place);
        setPlaceSearchMessage(
          `Map centered on your location (${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}).`,
        );
      })
      .catch(locationError => {
        if (
          locationError instanceof Error &&
          locationError.message === 'Location permission was denied.'
        ) {
          Alert.alert(
            'Location permission is off',
            'Allow location access in your phone settings to center the map on your current position. You can still search for a place in Uganda.',
            [
              {text: 'Cancel', style: 'cancel'},
              {
                text: 'Open settings',
                onPress: () => {
                  Linking.openSettings().catch(settingsError => {
                    console.error(
                      '[CreateFarmScreen] Unable to open location settings:',
                      settingsError,
                    );
                    setPlaceSearchMessage(
                      'Open your phone settings and allow location access for this app.',
                    );
                  });
                },
              },
            ],
          );
          return;
        }
        setPlaceSearchMessage(
          'Could not get your location. Check that Location Services are on, or search for a place.',
        );
      })
      .finally(() => {
        setLocating(false);
      });
  };

  const handleSave = async () => {
    if (savingRef.current) {
      return;
    }

    if (name.trim().length < 2 || name.trim().length > 100) {
      setError('Enter a farm name between 2 and 100 characters.');
      return;
    }

    if (!isValidFarmBoundary(points)) {
      setError(
        'Add at least three distinct points that enclose a valid boundary. Adjust the points and try again.',
      );
      return;
    }
    if (!isFarmBoundaryWithinUganda(points)) {
      setError('Farm boundaries must stay within Uganda.');
      return;
    }

    setSaving(true);
    savingRef.current = true;
    setError(null);

    try {
      const farm = editingFarmId
        ? await updateFarm(editingFarmId, {
            name: name.trim(),
            center: calculateFarmCenter(points),
            boundary: toPolygonBoundary(points),
            address: address.trim(),
          })
        : await createFarm({
            name: name.trim(),
            boundary: points,
            center: calculateFarmCenter(points),
            address,
          });
      const returnedArea = farm.area
        ? ` The recorded area is ${farm.area.value.toFixed(2)} ${farm.area.unit} (from the farm service).`
        : '';
      Alert.alert(
        editingFarmId ? 'Farm updated' : 'Farm created',
        `${farm.name || name.trim()} was ${editingFarmId ? 'updated' : 'saved'} successfully.${returnedArea}`,
        [
          {
            text: 'View farms',
            onPress: () => navigation.replace('FarmMap'),
          },
        ],
      );
    } catch (saveError) {
      console.error('[CreateFarmScreen] Farm creation error:', saveError);
      const message =
        saveError instanceof Error
          ? saveError.message
          : 'Unable to create your farm. Please try again.';
      setError(
        /duplicate|already exists|farm name.*taken/i.test(message)
          ? 'A farm with this name already exists. Choose a different name.'
          : /farmer profile|farmer.*not found|profile.*not found/i.test(message)
            ? 'Your farmer profile has not been set up yet. Complete your farmer profile, then try creating this farm again.'
            : message,
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}
          style={styles.backButton}>
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>
            {editingFarmId ? 'Edit your farm' : 'Create your farm'}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.searchRow,
          Platform.OS === 'web' && styles.webControlWidth,
        ]}>
        <TextInput
          accessibilityLabel="Find a place or enter coordinates"
          value={placeSearch}
          onChangeText={value => {
            setPlaceSearch(value);
            setPlaceSearchMessage(null);
            setPlaceResults([]);
          }}
          onSubmitEditing={handlePlaceSearch}
          placeholder="Place or coordinates (e.g. Lira or 2.2499, 32.8998)"
          placeholderTextColor={COLORS.secondaryText}
          returnKeyType="search"
          style={styles.placeSearchInput}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search map"
          disabled={searchingPlace || !mapLoaded}
          onPress={handlePlaceSearch}
          style={[
            styles.searchButton,
            (searchingPlace || !mapLoaded) && styles.saveButtonDisabled,
          ]}>
          {searchingPlace ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.searchButtonText}>Find</Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="My location"
          onPress={handleCurrentLocation}
          disabled={locating || !mapLoaded}
          style={[styles.searchButton, styles.locationButton]}>
          {locating ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.searchButtonText}>My location</Text>
          )}
        </Pressable>
      </View>
      <Text
        style={[
          styles.mapInstruction,
          Platform.OS === 'web' && styles.webControlWidth,
        ]}>
        Tap each field corner on the map to outline your farm. Drag a marker to
        adjust it.
      </Text>
      {placeResults.length > 0 && (
        <View
          style={[
            styles.placeResults,
            Platform.OS === 'web' && styles.webPlaceResults,
          ]}>
          {placeResults.map((place, index) => (
            <Pressable
              accessibilityRole="button"
              key={`${place.latitude},${place.longitude}`}
              onPress={() => {
                moveToPlace(place);
                setPlaceSearchMessage(`Map moved to ${place.name}.`);
              }}
              style={[
                styles.placeResult,
                index === placeResults.length - 1 && styles.lastPlaceResult,
              ]}>
              <Text numberOfLines={2} style={styles.placeResultText}>
                {place.name}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {placeSearchMessage && (
        <Text
          style={[
            styles.searchMessage,
            Platform.OS === 'web' && styles.webControlWidth,
          ]}>
          {placeSearchMessage}
        </Text>
      )}

      <View style={styles.mapContainer}>
        <WebView<{}>
          ref={mapRef}
          key={mapAttempt}
          originWhitelist={['*']}
          source={{html: createBoundaryMapHtml(points)}}
          nestedScrollEnabled
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          onMessage={onMapMessage}
          onError={event => {
            console.error(
              '[CreateFarmScreen] Map WebView error:',
              event.nativeEvent.description,
            );
            setMapError(
              'The map could not load. Check your internet and retry.',
            );
          }}
          javaScriptEnabled
          style={styles.map}
        />
        {!mapLoaded && !mapError && (
          <View style={styles.mapLoading}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.mapLoadingText}>Loading map…</Text>
          </View>
        )}
        {mapError && (
          <View style={styles.mapError}>
            <Text style={styles.mapErrorText}>{mapError}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry map"
              focusable
              onPress={() => {
                setMapError(null);
                setMapLoaded(false);
                setMapAttempt(attempt => attempt + 1);
              }}
              style={styles.retryButton}>
              <Text style={styles.retryButtonText}>Retry map</Text>
            </Pressable>
          </View>
        )}
      </View>

      <ScrollView
        style={styles.footerScroll}
        contentContainerStyle={[
          styles.footer,
          Platform.OS === 'web' && styles.webFooter,
        ]}
        keyboardShouldPersistTaps="handled">
        {!editingFarmId && route.params?.apiWarning && (
          <Text style={styles.apiWarning}>{route.params.apiWarning}</Text>
        )}
        <TextInput
          accessibilityLabel="Farm name"
          value={name}
          onChangeText={value => {
            setName(value);
            setError(null);
          }}
          placeholder="Farm name (required)"
          placeholderTextColor={COLORS.secondaryText}
          maxLength={100}
          autoCapitalize="words"
          style={styles.nameInput}
        />
        <TextInput
          accessibilityLabel="Farm address or village (optional)"
          value={address}
          onChangeText={setAddress}
          placeholder="Farm address or village (optional)"
          placeholderTextColor={COLORS.secondaryText}
          maxLength={500}
          style={styles.locationInput}
        />
        <Text style={styles.sectionLabel}>Farm boundary</Text>
        <Text style={styles.areaHint}>
          Mark at least three field corners on the map. Your area estimate
          updates as you outline the farm.
        </Text>
        <Text style={styles.pointCount}>
          {loadingFarm
            ? 'Loading saved farm boundary…'
            : points.length < 3
              ? `Boundary points · ${points.length} / at least 3`
              : `${points.length} boundary points marked`}
        </Text>
        {points.length > 0 && (
          <Text style={styles.coordinates}>
            Latest point: {points[points.length - 1].latitude.toFixed(5)},{' '}
            {points[points.length - 1].longitude.toFixed(5)}
          </Text>
        )}
        {isValidFarmBoundary(points) && (
          <Text style={styles.areaEstimate}>
            Approximate area:{' '}
            {calculateApproximateArea(points, sizeUnit).toFixed(2)} {sizeUnit}
          </Text>
        )}
        {points.length >= 3 && !isValidFarmBoundary(points) && (
          <Text style={styles.error}>
            Boundary must have distinct points and must not cross itself.
          </Text>
        )}
        <Text style={styles.surveyNotice}>
          The on-screen area is an estimate, not an official land survey or
          proof of ownership.
        </Text>
        <View style={styles.sizeUnitRow}>
          <Text style={styles.sizeUnitLabel}>Area unit</Text>
          {(['acres', 'hectares'] as const).map(unit => (
            <Pressable
              key={unit}
              accessibilityRole="radio"
              accessibilityState={{selected: sizeUnit === unit}}
              onPress={() => {
                setSizeUnit(unit);
              }}
              style={[
                styles.sizeUnitButton,
                sizeUnit === unit && styles.sizeUnitButtonSelected,
              ]}>
              <Text
                style={[
                  styles.sizeUnitButtonText,
                  sizeUnit === unit && styles.sizeUnitButtonTextSelected,
                ]}>
                {unit}
              </Text>
            </Pressable>
          ))}
        </View>
        {center && (
          <Text style={styles.coordinates}>
            Center: {center.latitude.toFixed(5)}, {center.longitude.toFixed(5)}
          </Text>
        )}
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable
          accessibilityRole="button"
          disabled={saving || loadingFarm || (!!editingFarmId && !initialFarm)}
          onPress={handleSave}
          style={[
            styles.saveButton,
            (saving || loadingFarm) && styles.saveButtonDisabled,
          ]}>
          {saving || loadingFarm ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>
              {editingFarmId ? 'Save changes' : 'Save farm'}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const getBoundaryPoints = (farm: Farm): FarmCenter[] => {
  if (Array.isArray(farm.boundary)) {
    return farm.boundary.filter(
      point =>
        Number.isFinite(point.latitude) &&
        Number.isFinite(point.longitude) &&
        isWithinUganda(point),
    );
  }
  if (farm.boundary?.type === 'Polygon') {
    return farm.boundary.coordinates[0]
      .slice(0, -1)
      .flatMap(position =>
        position.length >= 2
          ? [{latitude: position[1], longitude: position[0]}]
          : [],
      )
      .filter(point => isWithinUganda(point));
  }
  return [];
};

const toPolygonBoundary = (points: FarmCenter[]) => {
  const ring = points.map(({latitude, longitude}) => [longitude, latitude]);
  ring.push([...ring[0]]);
  return {
    type: 'Polygon' as const,
    coordinates: [ring],
  };
};

const createBoundaryMapHtml = (initialPoints: FarmCenter[] = []) => {
  const initialBounds = getFarmBoundaryBounds(initialPoints);
  return `
  <!doctype html>
  <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css"
        onerror="showMapError()"
      />
      <style>
        html, body, #map { height: 100%; margin: 0; }
        #map { background: #dfe8df; }
        .map-hint {
          position: absolute; z-index: 1000; top: 12px; left: 12px;
          right: 12px; padding: 9px 12px; border-radius: 12px;
          background: #ffffffed; color: #39453e; font: 13px sans-serif;
          box-shadow: 0 2px 10px #0002;
          text-align: center; pointer-events: none;
        }
        .farm-vertex-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          border: 2px solid #ffffff;
          border-radius: 50%;
          background: #2D8A51;
          box-shadow: 0 1px 5px #0006;
          color: #ffffff;
          font: 700 12px sans-serif;
          touch-action: none;
        }
        .leaflet-control-attribution {
          max-width: 72%; white-space: normal; font-size: 10px;
        }
        #map-error {
          display: none; position: absolute; z-index: 1100; inset: 0;
          align-items: center; justify-content: center; padding: 24px;
          background: #f5f7f1; color: #17231d; text-align: center;
          font: 15px sans-serif;
        }
      </style>
    </head>
    <body>
      <div id="map"></div>
      <div id="map-error" role="alert"></div>
      <div id="map-hint" class="map-hint">Tap a field corner to add it to your boundary.</div>
      <script>
        function showMapError() {
          const message = 'The map could not load. Check your internet connection and try again.';
          const error = document.getElementById('map-error');
          error.textContent = message;
          error.style.display = 'flex';
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'mapError',
              message
            }));
          }
        }
      </script>
      <script
        src="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"
        onerror="showMapError()"></script>
      <script>
        if (!window.L) {
          showMapError();
        } else {
        const ugandaBounds = ${JSON.stringify([
          [UGANDA_MAP_BOUNDS.south, UGANDA_MAP_BOUNDS.west],
          [UGANDA_MAP_BOUNDS.north, UGANDA_MAP_BOUNDS.east],
        ])};
        const ugandaBorder = ${JSON.stringify(
          UGANDA_BORDER.map(({latitude, longitude}) => [latitude, longitude]),
        )};
        const initialBounds = ${JSON.stringify(initialBounds)};
        const map = L.map('map', {
          maxBounds: ugandaBounds,
          maxBoundsViscosity: 1,
          minZoom: 6,
          maxZoom: 18,
          zoomSnap: 0.5,
          zoomDelta: 0.5,
          zoomControl: false
        });
        if (initialBounds) {
          map.fitBounds(initialBounds, {
            padding: [36, 36],
            maxZoom: 17
          });
        } else {
          map.setView([1.3733, 32.2903], 7);
        }
        L.control.zoom({position: 'bottomright'}).addTo(map);
        window.resizeFarmBoundaryMap = function() {
          window.requestAnimationFrame(function() {
            map.invalidateSize({pan: false});
          });
        };
        if (window.ResizeObserver) {
          new ResizeObserver(window.resizeFarmBoundaryMap).observe(
            document.getElementById('map')
          );
        }
        const points = ${JSON.stringify(
          initialPoints.map(({latitude, longitude}) => ({
            lat: latitude,
            lng: longitude,
          })),
        )}.map(point => L.latLng(point.lat, point.lng));
        const drawings = L.layerGroup().addTo(map);
        const searchMarker = L.layerGroup().addTo(map);
        const mapHint = document.getElementById('map-hint');
        const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
          maxZoom: 19,
          attribution: 'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community'
        });
        ${mapTileAvailabilityMonitorScript}
        window.monitorMapTileAvailability(satelliteLayer).select();
        satelliteLayer.addTo(map);
        const maskOuterRing = [
          [${UGANDA_MAP_BOUNDS.south - 10}, ${UGANDA_MAP_BOUNDS.west - 10}],
          [${UGANDA_MAP_BOUNDS.north + 10}, ${UGANDA_MAP_BOUNDS.west - 10}],
          [${UGANDA_MAP_BOUNDS.north + 10}, ${UGANDA_MAP_BOUNDS.east + 10}],
          [${UGANDA_MAP_BOUNDS.south - 10}, ${UGANDA_MAP_BOUNDS.east + 10}],
          [${UGANDA_MAP_BOUNDS.south - 10}, ${UGANDA_MAP_BOUNDS.west - 10}]
        ];
        map.createPane('countryMaskPane');
        map.getPane('countryMaskPane').style.zIndex = 250;
        L.polygon([maskOuterRing, ugandaBorder], {
          pane: 'countryMaskPane',
          stroke: false,
          fillColor: '#E5E9E5',
          fillOpacity: 1,
          fillRule: 'evenodd',
          interactive: false
        }).addTo(map);
        function publishPoints() {
          const selection = {
            type: 'boundary',
            points: points.map(point => ({
              latitude: point.lat,
              longitude: point.lng
            }))
          };
          window.ReactNativeWebView.postMessage(JSON.stringify(selection));
        }

        window.setSearchPlace = function(place) {
          const latitude = Number(place.latitude);
          const longitude = Number(place.longitude);
          if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
              latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'placeSearchError',
              message: 'The selected place has invalid coordinates.'
            }));
            return;
          }
          map.setView([latitude, longitude], 16, {animate: true});
          searchMarker.clearLayers();
          L.marker([latitude, longitude])
            .bindPopup(place.name)
            .addTo(searchMarker)
            .openPopup();
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'placeFound',
            name: place.name,
            latitude,
            longitude
          }));
        };

        function redraw() {
          drawings.clearLayers();
          points.forEach((point, index) => {
            const vertex = L.marker(point, {
              draggable: true,
              icon: L.divIcon({
                className: 'farm-vertex-icon',
                html: String(index + 1),
                iconSize: [26, 26],
                iconAnchor: [13, 13]
              })
            }).addTo(drawings);
            vertex.on('dragend', event => {
              const movedPoint = event.target.getLatLng();
              if (!pointIsInUganda(movedPoint)) {
                event.target.setLatLng(point);
                mapHint.textContent = 'Boundary points must stay inside Uganda.';
                return;
              }
              points[index] = movedPoint;
              redraw();
            });
          });
          if (points.length === 2) {
            L.polyline(points, {color: '#2D8A51', weight: 3}).addTo(drawings);
          } else if (points.length >= 3) {
            L.polygon(points, {
              color: '#2D8A51',
              fillColor: '#2D8A51',
              fillOpacity: 0.25,
              weight: 3
            }).addTo(drawings);
          }
          publishPoints();
        }

        function pointIsInUganda(point) {
          let inside = false;
          for (
            let current = 0, previous = ugandaBorder.length - 1;
            current < ugandaBorder.length;
            previous = current, current += 1
          ) {
            const currentPoint = ugandaBorder[current];
            const previousPoint = ugandaBorder[previous];
            const crossesLatitude =
              (currentPoint[0] > point.lat) !== (previousPoint[0] > point.lat);
            const crossingLongitude =
              ((previousPoint[1] - currentPoint[1]) *
                (point.lat - currentPoint[0])) /
                (previousPoint[0] - currentPoint[0]) +
              currentPoint[1];
            if (crossesLatitude && point.lng < crossingLongitude) {
              inside = !inside;
            }
          }
          return inside;
        }

        map.on('click', event => {
          const point = event.latlng;
          if (!pointIsInUganda(point)) {
            mapHint.textContent = 'Tap a field corner inside Uganda.';
            return;
          }
          if (
            points.some(
              existingPoint =>
                Math.abs(existingPoint.lat - point.lat) < 0.000001 &&
                Math.abs(existingPoint.lng - point.lng) < 0.000001,
            )
          ) {
            mapHint.textContent = 'That field corner is already marked.';
            return;
          }
          points.push(point);
          mapHint.textContent =
            'Corner ' + points.length + ' added. Tap the next field corner.';
          redraw();
        });

        redraw();
        window.resizeFarmBoundaryMap();
        window.ReactNativeWebView.postMessage(JSON.stringify({type: 'mapReady'}));
        }
      </script>
    </body>
  </html>
`;
};

const COLORS = {
  primary: colors.primary,
  background: colors.background,
  surface: colors.surface,
  text: colors.text,
  secondaryText: colors.secondaryText,
  error: colors.error,
  border: colors.border,
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 7,
    backgroundColor: COLORS.background,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  backText: {
    fontSize: 30,
    lineHeight: 32,
    color: COLORS.primary,
    marginTop: -3,
  },
  headerCopy: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
  },
  subtitle: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.secondaryText,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 8,
    backgroundColor: COLORS.background,
  },
  webControlWidth: {
    alignSelf: 'center',
    maxWidth: 1180,
    width: '100%',
  },
  webPlaceResults: {
    alignSelf: 'center',
    marginHorizontal: 0,
    maxWidth: 1152,
    width: '100%',
  },
  placeSearchInput: {
    minHeight: 44,
    flex: 1,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    color: COLORS.text,
    backgroundColor: COLORS.surface,
    fontSize: 14,
  },
  searchButton: {
    minWidth: 64,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  locationButton: {
    minWidth: 82,
    paddingHorizontal: 8,
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  searchMessage: {
    paddingHorizontal: 16,
    paddingBottom: 4,
    color: COLORS.secondaryText,
    fontSize: 12,
    lineHeight: 16,
    maxHeight: 40,
  },
  mapInstruction: {
    paddingHorizontal: 14,
    paddingBottom: 6,
    color: COLORS.secondaryText,
    fontSize: 11,
    lineHeight: 15,
  },
  placeResults: {
    marginHorizontal: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
  },
  placeResult: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  lastPlaceResult: {
    borderBottomWidth: 0,
  },
  placeResultText: {
    color: COLORS.text,
    fontSize: 12,
  },
  mapContainer: {
    flex: 1,
    minHeight: 360,
    marginTop: 12,
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
  mapLoading: {
    position: 'absolute',
    top: 0,
    right: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
  },
  mapLoadingText: {
    color: COLORS.secondaryText,
    fontSize: 12,
  },
  mapError: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  mapErrorText: {
    color: COLORS.error,
    fontSize: 13,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 10,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  nameInput: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    color: COLORS.text,
    backgroundColor: COLORS.background,
    fontSize: 15,
    fontWeight: '600',
  },
  locationInput: {
    minHeight: 40,
    flex: 1,
    paddingHorizontal: 10,
    marginTop: 7,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    color: COLORS.text,
    backgroundColor: COLORS.background,
    fontSize: 13,
  },
  sizeUnitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 9,
  },
  sectionLabel: {
    marginTop: 10,
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  sizeUnitLabel: {
    marginRight: 'auto',
    color: COLORS.secondaryText,
    fontSize: 12,
  },
  sizeUnitButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
  },
  sizeUnitButtonSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  sizeUnitButtonText: {
    color: COLORS.secondaryText,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  sizeUnitButtonTextSelected: {
    color: '#FFFFFF',
  },
  areaHint: {
    marginTop: 5,
    color: COLORS.secondaryText,
    fontSize: 11,
  },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 9,
    paddingBottom: 12,
    gap: 2,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  webFooter: {
    alignSelf: 'center',
    maxWidth: 1180,
    width: '100%',
  },
  footerScroll: {
    flexGrow: 0,
    maxHeight: 270,
    backgroundColor: COLORS.surface,
  },
  pointCount: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  areaEstimate: {
    marginTop: 4,
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  surveyNotice: {
    marginTop: 5,
    color: COLORS.secondaryText,
    fontSize: 10,
    lineHeight: 13,
  },
  coordinates: {
    marginTop: 5,
    color: COLORS.secondaryText,
    fontSize: 12,
  },
  error: {
    marginTop: 7,
    color: COLORS.error,
    fontSize: 13,
  },
  apiWarning: {
    marginBottom: 10,
    color: COLORS.error,
    fontSize: 12,
    lineHeight: 17,
  },
  saveButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
  },
  saveButtonDisabled: {
    opacity: 0.45,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});

export default CreateFarmScreen;
