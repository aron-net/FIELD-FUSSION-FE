import React, {useCallback, useRef, useState} from 'react';

import {
  Alert,
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
} from 'super-app-showcase-sdk';

import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {SafeAreaView} from 'react-native-safe-area-context';
import {WebView, type WebViewMessageEvent} from 'react-native-webview';

import type {FarmStackParamList} from '../../navigation/TabsNavigator';
import {
  getFarms,
  deleteFarm,
  parseFarmCoordinates,
  searchFarmPlaces,
  type Farm,
  type FarmCenter,
  type FarmPlace,
} from '../../services/farmApi';
import {
  calculateFarmCenter,
  isWithinUganda,
  UGANDA_BORDER,
  UGANDA_MAP_BOUNDS,
} from '../../services/farmGeometry';
import {getFarmDeviceLocation} from '../../services/farmLocation';
import {mapTileAvailabilityMonitorScript} from './mapTileAvailabilityMonitor';

const FarmMapScreen = () => {
  const navigation =
    useNavigation<NativeStackNavigationProp<FarmStackParamList>>();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [placeSearch, setPlaceSearch] = useState('');
  const [places, setPlaces] = useState<FarmPlace[]>([]);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [deletingFarm, setDeletingFarm] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapTileStatus, setMapTileStatus] = useState<
    'loading' | 'ready' | 'unavailable'
  >('loading');
  const [mapAttempt, setMapAttempt] = useState(0);
  const [mapLayer, setMapLayer] = useState<'satellite' | 'standard'>(
    'satellite',
  );
  const mapRef = useRef<WebView<{}>>(null);
  const lastSearchRef = useRef(0);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;

      const loadFarms = async () => {
        setLoading(true);
        setError(null);
        try {
          const result = await getFarms();
          if (!mounted) {
            return;
          }
          if (result.length === 0) {
            navigation.replace('CreateFarm', {});
            return;
          }

          setFarms(result);
          setSelectedFarmId(currentId =>
            result.some(farm => farm._id === currentId)
              ? currentId
              : (result.find(farm => farm.isActive) ?? result[0])._id,
          );
        } catch (loadError) {
          console.error('[FarmMapScreen] Farm loading error:', loadError);
          if (!mounted) {
            return;
          }
          const message =
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load your farms.';
          if (
            /(?:route not found|cannot get)\s*:?\s*(?:get\s+)?\/api\/farms/i.test(
              message,
            ) ||
            /farmer profile not found/i.test(message)
          ) {
            navigation.replace('CreateFarm', {
              apiWarning: /farmer profile not found/i.test(message)
                ? 'Your farmer profile is not available yet. You can draw the boundary, but saving requires a farmer profile.'
                : 'Farm services are not available yet. You can draw the boundary, but saving requires the farm API.',
            });
            return;
          }
          setError(message);
        } finally {
          if (mounted) {
            setLoading(false);
          }
        }
      };

      loadFarms();
      return () => {
        mounted = false;
      };
    }, [navigation]),
  );

  const farm = farms.find(candidate => candidate._id === selectedFarmId);
  const boundary = farm ? getFarmBoundary(farm) : [];
  const center = farm
    ? getFarmCenter(farm)
    : {latitude: 0.3476, longitude: 32.5825};
  const goHome = () => navigation.getParent()?.navigate('Home' as never);

  const moveToPlace = (place: FarmPlace) => {
    if (!isWithinUganda(place)) {
      setSearchMessage('Choose a location within Uganda.');
      setPlaces([]);
      return;
    }
    mapRef.current?.injectJavaScript(
      `window.setMapLocation(${JSON.stringify(place)}); true;`,
    );
    setPlaces([]);
  };

  const handleSearch = () => {
    if (searching) {
      return;
    }
    const query = placeSearch.trim();
    if (!query) {
      setSearchMessage('Enter a place name or latitude, longitude.');
      return;
    }
    const now = Date.now();
    if (now - lastSearchRef.current < 1000) {
      setSearchMessage('Please wait a moment before searching again.');
      return;
    }
    if (!mapLoaded || !mapRef.current) {
      setSearchMessage('Wait for the map to finish loading.');
      return;
    }
    lastSearchRef.current = now;

    try {
      const coordinates = parseFarmCoordinates(query);
      if (coordinates) {
        moveToPlace(coordinates);
        setSearchMessage('Map moved to the entered coordinates.');
        return;
      }
    } catch (coordinateError) {
      setSearchMessage(
        coordinateError instanceof Error
          ? coordinateError.message
          : 'Enter valid latitude, longitude coordinates.',
      );
      return;
    }

    setSearching(true);
    setSearchMessage(null);
    searchFarmPlaces(query)
      .then(results => {
        if (results.length === 0) {
          setSearchMessage(
            'No matching places found. Try a nearby town or landmark.',
          );
        } else if (results.length === 1) {
          moveToPlace(results[0]);
          setSearchMessage(`Map moved to ${results[0].name}.`);
        } else {
          setPlaces(results);
          setSearchMessage('Choose the correct matching place.');
        }
      })
      .catch(searchError => {
        setSearchMessage(
          searchError instanceof Error
            ? searchError.message
            : 'Unable to search for that place.',
        );
      })
      .finally(() => setSearching(false));
  };

  const handleCurrentLocation = () => {
    if (!mapLoaded || !mapRef.current || locating) {
      return;
    }
    setLocating(true);
    getFarmDeviceLocation()
      .then(position => {
        if (!isWithinUganda(position)) {
          setSearchMessage(
            'Your current location is outside Uganda. Search for a Ugandan farm location instead.',
          );
          return;
        }
        moveToPlace({
          name: 'Your current location',
          latitude: position.latitude,
          longitude: position.longitude,
        });
        setSearchMessage(
          'Map moved to your current location. Saved farm coordinates are unchanged.',
        );
      })
      .catch(locationError => {
        setSearchMessage(
          locationError instanceof Error &&
            locationError.message === 'Location permission was denied.'
            ? 'Location permission was denied. You can still search by place or coordinates.'
            : 'Could not get your location. You can still search by place or coordinates.',
        );
      })
      .finally(() => {
        setLocating(false);
      });
  };

  const handleShowFarmOnMap = () => {
    if (mapLoaded) {
      mapRef.current?.injectJavaScript('window.showFarmBoundary(); true;');
    }
  };

  const handleMapMessage = (event: WebViewMessageEvent) => {
    try {
      const message: unknown = JSON.parse(event.nativeEvent.data);
      if (
        typeof message !== 'object' ||
        message === null ||
        !('type' in message)
      ) {
        return;
      }

      if (message.type === 'mapTilesAvailable') {
        setMapTileStatus('ready');
      } else if (message.type === 'mapTilesUnavailable') {
        setMapTileStatus('unavailable');
      }
    } catch (messageError) {
      console.error('[FarmMapScreen] Invalid map message:', messageError);
    }
  };

  const retryMap = () => {
    setMapLoaded(false);
    setMapTileStatus('loading');
    setMapAttempt(attempt => attempt + 1);
  };

  const handleDeleteFarm = () => {
    Alert.alert(
      'Delete this farm?',
      `"${farm?.name}" will be removed from your active farms. This does not delete your farm activity records.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete farm',
          style: 'destructive',
          onPress: async () => {
            if (!farm || deletingFarm) {
              return;
            }
            setDeletingFarm(true);
            try {
              await deleteFarm(farm._id);
              const remainingFarms = farms.filter(
                candidate => candidate._id !== farm._id,
              );
              setFarms(remainingFarms);
              if (remainingFarms.length === 0) {
                navigation.replace('CreateFarm', {});
                return;
              }
              setSelectedFarmId(
                (
                  remainingFarms.find(candidate => candidate.isActive) ??
                  remainingFarms[0]
                )._id,
              );
              setSearchMessage('Farm deleted successfully.');
            } catch (deleteError) {
              console.error(
                '[FarmMapScreen] Farm deletion error:',
                deleteError,
              );
              Alert.alert(
                'Farm not deleted',
                deleteError instanceof Error
                  ? deleteError.message
                  : 'Unable to delete this farm. Please try again.',
              );
            } finally {
              setDeletingFarm(false);
            }
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <FarmHeader onBack={goHome} />
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#163D31" />
          <Text style={styles.title}>Loading your farms</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <FarmHeader onBack={goHome} />
        <View style={styles.centerContainer}>
          <Text style={styles.title}>Farm locations unavailable</Text>
          <Text style={styles.message}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.replace('FarmMap')}
            style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Retry</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!farm) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <FarmHeader onBack={goHome} />
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#163D31" />
          <Text style={styles.title}>Opening your farm map</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FarmHeader onBack={goHome} />

      <View
        style={[styles.topPanel, Platform.OS === 'web' && styles.webTopPanel]}>
        <View style={styles.searchRow}>
          <TextInput
            accessibilityLabel="Search locations in Uganda"
            value={placeSearch}
            onChangeText={value => {
              setPlaceSearch(value);
              setPlaces([]);
              setSearchMessage(null);
            }}
            onSubmitEditing={handleSearch}
            placeholder="Search a place in Uganda or enter coordinates"
            placeholderTextColor="#6B766F"
            returnKeyType="search"
            style={styles.searchInput}
          />
          <Pressable
            accessibilityRole="button"
            onPress={handleSearch}
            disabled={searching || !mapLoaded}
            style={styles.searchButton}>
            {searching ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.searchButtonText}>Find</Text>
            )}
          </Pressable>
        </View>
        <View style={styles.controlRow}>
          <Pressable
            accessibilityRole="button"
            onPress={handleCurrentLocation}
            style={styles.controlButton}>
            {locating ? (
              <ActivityIndicator size="small" color="#163D31" />
            ) : (
              <Text style={styles.controlText}>My location</Text>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Switch to ${mapLayer === 'satellite' ? 'standard' : 'satellite'} map`}
            onPress={() => {
              const nextLayer =
                mapLayer === 'satellite' ? 'standard' : 'satellite';
              setMapTileStatus('loading');
              setMapLayer(nextLayer);
              mapRef.current?.injectJavaScript(
                `window.setMapLayer(${JSON.stringify(nextLayer)}); true;`,
              );
            }}
            disabled={!mapLoaded}
            style={[styles.controlButton, styles.selectedLayer]}>
            <Text style={styles.controlText}>
              {mapLayer === 'satellite' ? 'Standard map' : 'Satellite'}
            </Text>
          </Pressable>
        </View>
        <Text style={styles.imageryNotice}>
          Satellite imagery from Esri · Coverage and image date vary by area.
        </Text>
        {searchMessage && (
          <Text style={styles.searchMessage}>{searchMessage}</Text>
        )}
        {places.length > 0 && (
          <View style={styles.placeResults}>
            {places.map(place => (
              <Pressable
                key={`${place.latitude},${place.longitude}`}
                accessibilityRole="button"
                onPress={() => {
                  moveToPlace(place);
                  setSearchMessage(`Map moved to ${place.name}.`);
                }}
                style={styles.placeResult}>
                <Text numberOfLines={2} style={styles.placeResultText}>
                  {place.name}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.farmPicker}>
          {farms.map(candidate => (
            <Pressable
              key={candidate._id}
              accessibilityRole="button"
              accessibilityState={{selected: candidate._id === farm._id}}
              onPress={() => {
                if (candidate._id !== farm._id) {
                  setMapLoaded(false);
                  setMapTileStatus('loading');
                  setSelectedFarmId(candidate._id);
                }
              }}
              style={[
                styles.farmChip,
                candidate._id === farm._id && styles.farmChipSelected,
              ]}>
              <Text
                numberOfLines={1}
                style={[
                  styles.farmChipText,
                  candidate._id === farm._id && styles.farmChipTextSelected,
                ]}>
                {candidate.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View style={styles.mapContainer}>
        <WebView
          key={`${farm._id}:${mapAttempt}`}
          ref={mapRef}
          style={styles.map}
          nestedScrollEnabled
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          originWhitelist={['*']}
          source={{html: createMapHtml(center, farm.name, boundary)}}
          onMessage={handleMapMessage}
          onLoadStart={() => {
            setMapLoaded(false);
            setMapTileStatus('loading');
          }}
          onLoadEnd={() => {
            setMapLoaded(true);
            mapRef.current?.injectJavaScript(
              `window.setMapLayer(${JSON.stringify(mapLayer)}); window.resizeFarmMap(); true;`,
            );
          }}
          onError={() => {
            setMapLoaded(false);
            setMapTileStatus('unavailable');
          }}
        />
        {mapTileStatus === 'loading' && (
          <View style={styles.mapStatusOverlay}>
            <ActivityIndicator size="small" color="#163D31" />
            <Text style={styles.mapStatusText}>Loading map tiles…</Text>
          </View>
        )}
        {mapTileStatus === 'unavailable' && (
          <View style={styles.mapStatusOverlay}>
            <Text style={styles.mapUnavailableText}>
              Map tiles are unavailable. Check your connection and retry.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry map tiles"
              focusable
              onPress={retryMap}
              style={styles.mapRetryButton}>
              <Text style={styles.mapRetryButtonText}>Retry map</Text>
            </Pressable>
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show farm boundary on map"
          disabled={!mapLoaded}
          onPress={handleShowFarmOnMap}
          style={[styles.showFarmButton, !mapLoaded && styles.disabledButton]}>
          <Text style={styles.showFarmButtonIcon}>◎</Text>
          <Text style={styles.showFarmButtonText}>Show farm</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.locationCard}
        contentContainerStyle={styles.locationContent}
        showsVerticalScrollIndicator={false}>
        {farm.image?.url ? (
          <Image
            source={{uri: farm.image.url}}
            style={styles.farmImage}
            resizeMode="cover"
            accessibilityLabel={`${farm.name} farm`}
          />
        ) : null}
        <View style={styles.cardTitleRow}>
          <View style={styles.farmCopy}>
            <View style={styles.farmTitleLine}>
              <Text numberOfLines={1} style={styles.locationTitle}>
                {farm.name}
              </Text>
              <View
                style={[
                  styles.statusPill,
                  farm.isActive === false && styles.inactivePill,
                ]}>
                <Text
                  style={[
                    styles.statusPillText,
                    farm.isActive === false && styles.inactiveText,
                  ]}>
                  {farm.isActive === false ? 'Inactive' : 'Active'}
                </Text>
              </View>
            </View>
            <Text numberOfLines={2} style={styles.coordinateText}>
              {farm.address ||
                `${center.latitude.toFixed(5)}, ${center.longitude.toFixed(5)}`}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('CreateFarm', {})}
            style={styles.addFarmButton}>
            <Text style={styles.addFarmText}>+ Add farm</Text>
          </Pressable>
        </View>

        <Text style={styles.detailsSectionTitle}>Farm size</Text>
        <View style={styles.areaGrid}>
          <AreaValue
            label="Acres"
            value={farm.area?.acres}
            fallback={
              farm.area?.unit === 'acres'
                ? farm.area.value
                : farm.sizeUnit === 'acres'
                  ? farm.size
                  : undefined
            }
          />
          <AreaValue
            label="Hectares"
            value={farm.area?.hectares}
            fallback={
              farm.area?.unit === 'hectares'
                ? farm.area.value
                : farm.sizeUnit === 'hectares'
                  ? farm.size
                  : undefined
            }
          />
          <AreaValue
            label="Square metres"
            value={farm.area?.squareMeters}
            fallback={
              farm.area?.unit === 'square_meters' ? farm.area.value : undefined
            }
          />
        </View>
        {farm.area ? (
          <DetailRow
            label="Recorded area"
            value={`${formatFarmNumber(farm.area.value)} ${formatAreaUnit(farm.area.unit)}`}
          />
        ) : null}
        {farm.address ? (
          <DetailRow label="Address" value={farm.address} />
        ) : null}
        {farm.description ? (
          <DetailRow label="Description" value={farm.description} />
        ) : null}

        <Text style={styles.detailsSectionTitle}>Location & boundary</Text>
        <View style={styles.detailsCard}>
          {boundary.length < 3 ? (
            <DetailRow
              label="Boundary"
              value="No saved boundary points are available. Edit this farm to draw its boundary."
            />
          ) : null}
          <DetailRow
            label="Map center"
            value={`${center.latitude.toFixed(6)}, ${center.longitude.toFixed(6)}`}
          />
          <DetailRow label="Boundary points" value={String(boundary.length)} />
          {boundary.map((point, index) => (
            <DetailRow
              key={`${point.latitude}-${point.longitude}-${index}`}
              label={`Point ${index + 1}`}
              value={`${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}`}
            />
          ))}
          <DetailRow label="Created" value={formatFarmDate(farm.createdAt)} />
          <DetailRow
            label="Last updated"
            value={formatFarmDate(farm.updatedAt)}
          />
        </View>
        <View style={styles.detailsActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('CreateFarm', {farmId: farm._id})
            }
            style={styles.secondaryFarmButton}>
            <Text style={styles.secondaryFarmButtonText}>Edit farm</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={handleDeleteFarm}
            disabled={deletingFarm}
            style={styles.deleteFarmButton}>
            {deletingFarm ? (
              <ActivityIndicator size="small" color="#A12D26" />
            ) : (
              <Text style={styles.deleteFarmButtonText}>Delete farm</Text>
            )}
          </Pressable>
        </View>
        <Text style={styles.surveyNotice}>
          User-drawn boundaries are estimates, not legal surveys or proof of
          ownership.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const FarmHeader = ({onBack}: {onBack: () => void}) => (
  <View style={styles.header}>
    <View>
      <Text style={styles.brand}>EzyFarm</Text>
      <Text style={styles.tagline}>Smart farming, simplified</Text>
    </View>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back to Home"
      onPress={onBack}
      style={styles.homeButton}>
      <Text style={styles.homeButtonArrow}>‹</Text>
      <Text style={styles.homeButtonText}>Home</Text>
    </Pressable>
  </View>
);

const DetailRow = ({label, value}: {label: string; value: string}) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text selectable style={styles.detailValue}>
      {value}
    </Text>
  </View>
);

const AreaValue = ({
  label,
  value,
  fallback,
}: {
  label: string;
  value?: number;
  fallback?: number;
}) => {
  const area = value ?? fallback;
  return (
    <View style={styles.areaValueCard}>
      <Text style={styles.areaValueLabel}>{label}</Text>
      <Text style={styles.areaValueText}>
        {area === undefined ? '—' : formatFarmNumber(area)}
      </Text>
    </View>
  );
};

const formatFarmNumber = (value: number) =>
  new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(value);

const formatAreaUnit = (unit: 'acres' | 'hectares' | 'square_meters') => {
  switch (unit) {
    case 'square_meters':
      return 'm²';
    case 'hectares':
      return 'ha';
    default:
      return 'acres';
  }
};

const formatFarmDate = (value?: string) => {
  if (!value) {
    return 'Not available';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
};

const getFarmBoundary = (farm: Farm): FarmCenter[] => {
  const rawBoundary = farm.boundary;
  const points = Array.isArray(rawBoundary)
    ? rawBoundary
    : rawBoundary?.type === 'Polygon' &&
        Array.isArray(rawBoundary.coordinates[0])
      ? rawBoundary.coordinates[0]
          .slice(0, -1)
          .flatMap(position =>
            position.length >= 2
              ? [{latitude: position[1], longitude: position[0]}]
              : [],
          )
      : [];

  return points.filter(
    coordinate =>
      Number.isFinite(coordinate.latitude) &&
      Number.isFinite(coordinate.longitude) &&
      isWithinUganda(coordinate),
  );
};

const getFarmCenter = (farm: Farm): FarmCenter => {
  if (
    farm.center &&
    Number.isFinite(farm.center.latitude) &&
    Number.isFinite(farm.center.longitude) &&
    isWithinUganda(farm.center)
  ) {
    return farm.center;
  }
  const boundary = getFarmBoundary(farm);
  return boundary.length > 0
    ? calculateFarmCenter(boundary)
    : {latitude: 0.3476, longitude: 32.5825};
};

const createMapHtml = (
  center: FarmCenter,
  farmName: string,
  boundary: FarmCenter[],
) => `
  <!doctype html>
  <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <style>
        html, body, #map {
          width: 100%;
          height: 100%;
          margin: 0;
          overflow: hidden;
          overscroll-behavior: contain;
        }
        #map {
          background: #dfe8df;
          touch-action: none;
        }
        .farm-coordinate-marker {
          display: flex;
          width: 28px;
          height: 28px;
          align-items: center;
          justify-content: center;
          border: 3px solid #ffffff;
          border-radius: 50%;
          background: #163D31;
          box-shadow: 0 2px 7px #0008;
          color: #ffffff;
          font: 700 12px sans-serif;
        }
      </style>
    </head>
    <body>
      <div id="map"></div>
      <script
        src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
        onerror="if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:'mapTilesUnavailable'}))}"></script>
      <script>
        if (!window.L) {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'mapTilesUnavailable'
            }));
          }
        } else {
        const center = [${center.latitude}, ${center.longitude}];
        const boundary = ${JSON.stringify(
          boundary.map(coordinate => [
            coordinate.latitude,
            coordinate.longitude,
          ]),
        )};
        const ugandaBounds = ${JSON.stringify([
          [UGANDA_MAP_BOUNDS.south, UGANDA_MAP_BOUNDS.west],
          [UGANDA_MAP_BOUNDS.north, UGANDA_MAP_BOUNDS.east],
        ])};
        const map = L.map('map', {
          maxBounds: ugandaBounds,
          maxBoundsViscosity: 1,
          minZoom: 6,
          maxZoom: 18,
          zoomSnap: 0.5,
          zoomDelta: 0.5
        }).setView(center, 15);
        const farmBoundary = L.layerGroup().addTo(map);
        const searchMarker = L.layerGroup().addTo(map);
        map.createPane('farmBoundaryPane');
        map.getPane('farmBoundaryPane').style.zIndex = 450;
        map.createPane('farmCenterPane');
        map.getPane('farmCenterPane').style.zIndex = 650;

        window.resizeFarmMap = function() {
          window.requestAnimationFrame(function() {
            map.invalidateSize({pan: false});
          });
        };
        if (window.ResizeObserver) {
          new ResizeObserver(window.resizeFarmMap).observe(
            document.getElementById('map')
          );
        }

        const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
          maxZoom: 18,
          maxNativeZoom: 18,
          attribution: 'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community'
        });
        const standardLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors'
        });
        ${mapTileAvailabilityMonitorScript}
        const satelliteTileMonitor =
          window.monitorMapTileAvailability(satelliteLayer);
        const standardTileMonitor =
          window.monitorMapTileAvailability(standardLayer);
        satelliteTileMonitor.select();
        satelliteLayer.addTo(map);
        window.setMapLayer = function(layer) {
          const selectedLayer = layer === 'standard' ? standardLayer : satelliteLayer;
          const otherLayer = layer === 'standard' ? satelliteLayer : standardLayer;
          const selectedMonitor =
            layer === 'standard' ? standardTileMonitor : satelliteTileMonitor;
          if (map.hasLayer(otherLayer)) {
            map.removeLayer(otherLayer);
          }
          selectedMonitor.select();
          if (!map.hasLayer(selectedLayer)) {
            selectedLayer.addTo(map);
          }
        };
        const ugandaBorder = ${JSON.stringify(
          UGANDA_BORDER.map(({latitude, longitude}) => [latitude, longitude]),
        )};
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

        const farmPinIcon = L.icon({
          iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
          iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
          shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
          iconSize: [25, 41],
          iconAnchor: [12, 41],
          popupAnchor: [1, -34],
          shadowSize: [41, 41],
          shadowAnchor: [12, 41],
        });
        const farmPopupContent = document.createElement('span');
        farmPopupContent.textContent = ${JSON.stringify(farmName)};
        const farmMarker = L.marker(center, {
          icon: farmPinIcon,
          pane: 'farmCenterPane',
          zIndexOffset: 2000,
          riseOnHover: true
        }).addTo(farmBoundary)
          .bindPopup(farmPopupContent, {
            closeOnClick: false,
            autoPan: false
          })
          .openPopup();

        if (boundary.length >= 3) {
          L.polygon(boundary, {
            pane: 'farmBoundaryPane',
            color: '#2D8A51',
            fillColor: '#2D8A51',
            fillOpacity: 0.28,
            weight: 5,
            opacity: 1,
          }).addTo(farmBoundary);
          map.fitBounds(boundary, {
            paddingTopLeft: [36, 36],
            paddingBottomRight: [36, 36],
            maxZoom: 17,
          });
        }
        window.showFarmBoundary = function() {
          if (boundary.length >= 3) {
            map.fitBounds(boundary, {
              paddingTopLeft: [36, 36],
              paddingBottomRight: [36, 36],
              maxZoom: 17,
              animate: true,
            });
          } else {
            map.setView(center, 15, {animate: true});
          }
          farmMarker.openPopup();
        };
        boundary.forEach((point, index) => {
          const pointNumber = index + 1;
          const coordinates = point.map(value => Number(value).toFixed(5));
          L.marker(point, {
            icon: L.divIcon({
              className: 'farm-coordinate-marker',
              html: String(pointNumber),
              iconSize: [28, 28],
              iconAnchor: [14, 14],
            }),
            keyboard: false,
            pane: 'farmCenterPane',
            zIndexOffset: 1000,
          })
            .bindPopup('Boundary point ' + pointNumber + '<br>' + coordinates[0] + ', ' + coordinates[1])
            .addTo(farmBoundary);
        });

        window.setMapLocation = function(place) {
          const latitude = Number(place.latitude);
          const longitude = Number(place.longitude);
          if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
              !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
            return;
          }
          map.setView([latitude, longitude], 15, {animate: true});
          searchMarker.clearLayers();
          const placePopupContent = document.createElement('span');
          placePopupContent.textContent = place.name;
          L.marker([latitude, longitude], {
            icon: farmPinIcon,
            pane: 'markerPane',
            zIndexOffset: 2000,
            riseOnHover: true,
          })
            .bindPopup(placePopupContent, {
              closeOnClick: false,
              autoPan: false,
            })
            .addTo(searchMarker)
            .openPopup();
        };
        }
      </script>
    </body>
  </html>
`;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7F1',
  },
  header: {
    minHeight: 76,
    marginBottom: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#163D31',
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  brand: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  tagline: {
    marginTop: 2,
    color: '#D6E8DC',
    fontSize: 11,
  },
  homeButton: {
    minWidth: 82,
    minHeight: 40,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#6FB889',
    borderRadius: 20,
    backgroundColor: '#255744',
  },
  homeButtonArrow: {
    marginRight: 3,
    color: '#FFFFFF',
    fontSize: 24,
    lineHeight: 25,
  },
  homeButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  topPanel: {
    paddingTop: 4,
    backgroundColor: '#F5F7F1',
  },
  webTopPanel: {
    alignSelf: 'center',
    maxWidth: 1320,
    width: '100%',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
  },
  searchInput: {
    minHeight: 42,
    flex: 1,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: '#E3E9E4',
    borderRadius: 9,
    color: '#17231D',
    backgroundColor: '#FFFFFF',
    fontSize: 13,
  },
  searchButton: {
    minWidth: 55,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: '#163D31',
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  controlRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 7,
  },
  controlButton: {
    minHeight: 32,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: '#E3E9E4',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  selectedLayer: {
    borderColor: '#163D31',
  },
  controlText: {
    color: '#163D31',
    fontSize: 11,
    fontWeight: '700',
  },
  imageryNotice: {
    paddingHorizontal: 14,
    paddingTop: 4,
    color: '#6B766F',
    fontSize: 10,
  },
  searchMessage: {
    paddingHorizontal: 14,
    paddingTop: 5,
    color: '#6B766F',
    fontSize: 11,
  },
  placeResults: {
    marginHorizontal: 12,
    marginTop: 5,
    borderWidth: 1,
    borderColor: '#E3E9E4',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  placeResult: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#E3E9E4',
  },
  placeResultText: {
    color: '#17231D',
    fontSize: 11,
  },
  farmPicker: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
  },
  farmChip: {
    maxWidth: 180,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#D7E0D8',
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  farmChipSelected: {
    borderColor: '#163D31',
    backgroundColor: '#163D31',
  },
  farmChipText: {
    color: '#163D31',
    fontSize: 12,
    fontWeight: '600',
  },
  farmChipTextSelected: {
    color: '#FFFFFF',
  },
  map: {
    flex: 1,
    minHeight: 220,
  },
  mapContainer: {
    flex: 1.4,
    minHeight: 250,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 16,
    backgroundColor: '#DFE8DF',
  },
  mapStatusOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 5,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(245, 247, 241, 0.96)',
  },
  mapStatusText: {
    marginTop: 8,
    color: '#526057',
    fontSize: 13,
    textAlign: 'center',
  },
  mapUnavailableText: {
    color: '#526057',
    fontSize: 13,
    textAlign: 'center',
  },
  mapRetryButton: {
    minHeight: 44,
    marginTop: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#163D31',
  },
  mapRetryButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  showFarmButton: {
    position: 'absolute',
    right: 12,
    bottom: 14,
    minHeight: 42,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: '#D7E0D8',
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    elevation: 4,
    shadowColor: '#17231D',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  disabledButton: {
    opacity: 0.6,
  },
  showFarmButtonIcon: {
    color: '#163D31',
    fontSize: 20,
    fontWeight: '700',
  },
  showFarmButtonText: {
    color: '#163D31',
    fontSize: 12,
    fontWeight: '700',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    backgroundColor: '#F5F7F1',
  },
  title: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: '700',
    color: '#163D31',
    textAlign: 'center',
  },
  message: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    color: '#6B766F',
  },
  primaryButton: {
    marginTop: 16,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#163D31',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  locationCard: {
    flex: 1,
    minHeight: 140,
    marginTop: 6,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    borderColor: '#E3E9E4',
    borderBottomWidth: 0,
    backgroundColor: '#FFFFFF',
    elevation: 3,
    shadowColor: '#163D31',
    shadowOffset: {width: 0, height: -2},
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  locationContent: {
    paddingHorizontal: 15,
    paddingVertical: 12,
    paddingBottom: 34,
  },
  farmImage: {
    width: '100%',
    height: 112,
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: '#E3E9E4',
  },
  farmTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailsSectionTitle: {
    marginTop: 12,
    marginBottom: 7,
    color: '#163D31',
    fontSize: 14,
    fontWeight: '700',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#E6F3E9',
  },
  statusPillText: {
    color: '#277443',
    fontSize: 11,
    fontWeight: '700',
  },
  inactivePill: {
    backgroundColor: '#FCEBE9',
  },
  inactiveText: {
    color: '#A12D26',
  },
  detailsCard: {
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  detailRow: {
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1ED',
  },
  detailLabel: {
    marginBottom: 4,
    color: '#6B766F',
    fontSize: 11,
    fontWeight: '600',
  },
  detailValue: {
    color: '#17231D',
    fontSize: 13,
    lineHeight: 19,
  },
  areaGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  areaValueCard: {
    flex: 1,
    minHeight: 68,
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  areaValueLabel: {
    color: '#6B766F',
    fontSize: 10,
  },
  areaValueText: {
    marginTop: 5,
    color: '#163D31',
    fontSize: 15,
    fontWeight: '700',
  },
  detailsActions: {
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  farmCopy: {
    flex: 1,
    minWidth: 80,
  },
  locationTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#163D31',
  },
  coordinateText: {
    marginTop: 4,
    fontSize: 12,
    color: '#6B766F',
  },
  addFarmButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    backgroundColor: '#163D31',
  },
  addFarmText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  secondaryFarmButton: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#D7E0D8',
    backgroundColor: '#FFFFFF',
  },
  secondaryFarmButtonText: {
    color: '#163D31',
    fontSize: 12,
    fontWeight: '700',
  },
  deleteFarmButton: {
    minWidth: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 9,
    borderRadius: 9,
    backgroundColor: '#FFF0EF',
  },
  deleteFarmButtonText: {
    color: '#A12D26',
    fontSize: 12,
    fontWeight: '700',
  },
  surveyNotice: {
    marginTop: 8,
    color: '#6B766F',
    fontSize: 10,
  },
});

export default FarmMapScreen;
