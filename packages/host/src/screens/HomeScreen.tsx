import React, {useCallback, useEffect, useMemo, useState} from 'react';

import {
  Pressable,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons/static';
import {LocalizedText as Text, useAppLanguage} from 'super-app-showcase-sdk';

import {
  useFocusEffect,
  useNavigation,
  type NavigationProp as ReactNavigationProp,
} from '@react-navigation/native';

import {useSafeAreaInsets} from 'react-native-safe-area-context';

import type {NativeStackNavigationProp} from '@react-navigation/native-stack';

import AuthService from 'auth/src/services/AuthService';
import NetworkService from 'auth/src/services/NetworkService';

import WeatherStorageService from '../services/WeatherStorageService';
import {
  buildWeatherContext,
  getDailyFarmAdvice,
  getSoilProfile,
  type AiContext,
  type SoilProfile,
} from '../services/aiApi';
import {getFarms, type Farm, type FarmCenter} from '../services/farmApi';
import {getFarmDeviceLocation} from '../services/farmLocation';
import {
  getActivities,
  getCrops,
  getHarvests,
  getFarmName,
  type Crop,
  type FarmActivity,
  type Harvest,
} from '../services/productionApi';
import {
  getMarketplaceProducts,
  type MarketplaceProduct,
} from '../services/marketplaceApi';
import {
  getWeather,
  WeatherCurrent,
  WeatherDaily,
  WeatherHourly,
} from '../services/weatherApi';

import type {
  HomeStackParamList,
  TabsParamList,
} from '../navigation/TabsNavigator';
import {colors as COLORS} from '../theme';

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

type StoredUser = {
  firstName?: string;
  lastName?: string;
  name?: string;
  email?: string;
};

type NavigationProp = NativeStackNavigationProp<HomeStackParamList>;
type TabsNavigationProp = ReactNavigationProp<
  TabsParamList,
  keyof TabsParamList
>;

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const tabsNavigation = navigation.getParent<TabsNavigationProp>();
  const insets = useSafeAreaInsets();
  const {language} = useAppLanguage();

  const [firstName, setFirstName] = useState('Farmer');

  const [email, setEmail] = useState<string | null>(null);

  const [farm, setFarm] = useState<Farm | null>(null);

  const [farmCount, setFarmCount] = useState(0);

  const [totalFarmAcres, setTotalFarmAcres] = useState(0);

  const [farmLoading, setFarmLoading] = useState(true);

  const [farmError, setFarmError] = useState<string | null>(null);

  const [crops, setCrops] = useState<Crop[]>([]);

  const [harvests, setHarvests] = useState<Harvest[]>([]);

  const [recentActivities, setRecentActivities] = useState<FarmActivity[]>([]);

  const [marketProducts, setMarketProducts] = useState<MarketplaceProduct[]>(
    [],
  );

  const [dashboardDataLoading, setDashboardDataLoading] = useState(true);

  const [dashboardDataErrors, setDashboardDataErrors] = useState<{
    crops: string | null;
    harvests: string | null;
    activities: string | null;
    marketplace: string | null;
  }>({
    crops: null,
    harvests: null,
    activities: null,
    marketplace: null,
  });

  const [soil, setSoil] = useState<SoilProfile | null>(null);

  const [soilLoading, setSoilLoading] = useState(false);

  const [soilFarmId, setSoilFarmId] = useState<string | null>(null);

  const [soilError, setSoilError] = useState<string | null>(null);

  const [dailyAdvice, setDailyAdvice] = useState<string | null>(null);

  const [adviceLoading, setAdviceLoading] = useState(false);

  const [adviceError, setAdviceError] = useState<string | null>(null);

  const [adviceRequestId, setAdviceRequestId] = useState(0);

  const [weather, setWeather] = useState<WeatherCurrent | null>(null);

  const [hourlyWeather, setHourlyWeather] = useState<WeatherHourly[]>([]);

  const [dailyWeather, setDailyWeather] = useState<WeatherDaily[]>([]);

  const [weatherCached, setWeatherCached] = useState(false);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [isOffline, setIsOffline] = useState(false);

  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [error, setError] = useState<string | null>(null);

  /* ------------------------------------------------------------------------ */
  /* Load user                                                                 */
  /* ------------------------------------------------------------------------ */

  const loadUser = useCallback(async () => {
    try {
      const user = (await AuthService.shared.getUser()) as StoredUser | null;

      if (!user) {
        setFirstName('Farmer');
        return;
      }

      const name = user.firstName || user.name || 'Farmer';

      setFirstName(name);
      setEmail(user.email || null);
    } catch (err) {
      console.log('[HomeScreen] Failed to load user:', err);

      setFirstName('Farmer');
    }
  }, []);

  const loadFarm = useCallback(async (): Promise<Farm | null> => {
    setFarmLoading(true);
    setFarmError(null);

    try {
      const farms = await getFarms();
      const selectedFarm =
        farms.find(candidate => candidate.isActive) ?? farms[0] ?? null;
      const areaInAcres = farms.reduce((total, candidate) => {
        const area = candidate.area;
        if (area?.acres !== undefined) {
          return total + area.acres;
        }

        const value = area?.value ?? candidate.size;
        const unit = area?.unit ?? candidate.sizeUnit;
        if (value === undefined) {
          return total;
        }
        if (unit === 'acres') {
          return total + value;
        }
        if (unit === 'hectares') {
          return total + value * 2.47105;
        }
        if (unit === 'square_meters') {
          return total + value / 4046.8564224;
        }
        return total;
      }, 0);
      setFarmCount(farms.length);
      setTotalFarmAcres(areaInAcres);
      setFarm(selectedFarm);
      return selectedFarm;
    } catch (loadError) {
      console.error('[HomeScreen] Farm loading error:', loadError);
      setFarm(null);
      setFarmCount(0);
      setTotalFarmAcres(0);
      setFarmError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load your farm from the server.',
      );
      return null;
    } finally {
      setFarmLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!farm) {
      setSoil(null);
      setSoilFarmId(null);
      setSoilError(null);
      setSoilLoading(false);
      return () => {
        active = false;
      };
    }

    setSoil(null);
    setSoilFarmId(null);
    setSoilError(null);
    if (!farm.center) {
      setSoilError('Add a farm location to estimate its soil profile.');
      setSoilFarmId(farm._id);
      setSoilLoading(false);
      return () => {
        active = false;
      };
    }

    setSoilLoading(true);
    getSoilProfile(farm.center)
      .then(profile => {
        if (active) {
          setSoil(profile);
        }
      })
      .catch(soilLoadError => {
        if (active) {
          setSoilError(
            soilLoadError instanceof Error
              ? soilLoadError.message
              : 'Soil map data is temporarily unavailable.',
          );
        }
      })
      .finally(() => {
        if (active) {
          setSoilFarmId(farm._id);
          setSoilLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [farm]);

  /* ------------------------------------------------------------------------ */
  /* Apply weather response                                                    */
  /* ------------------------------------------------------------------------ */

  const applyWeatherResponse = useCallback(
    (response: any, cached: boolean = false) => {
      const data = response?.data;

      if (!data) {
        throw new Error('Weather data is unavailable.');
      }

      setWeather(data.current || null);

      setHourlyWeather(data.hourly || []);

      setDailyWeather(data.daily || []);

      setWeatherCached(cached || data.cached === true);

      setLastUpdated(new Date());
    },
    [],
  );

  /* ------------------------------------------------------------------------ */
  /* Load weather                                                              */
  /* ------------------------------------------------------------------------ */

  const loadWeather = useCallback(
    async (showLoader = false, farmCenter?: FarmCenter) => {
      try {
        if (showLoader) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        setError(null);

        /* -------------------------------------------------------------- */
        /* 1. Load cached weather first                                   */
        /* -------------------------------------------------------------- */

        try {
          const cached = await WeatherStorageService.shared.getWeather();

          if (cached?.weather) {
            applyWeatherResponse(cached.weather, true);

            if (cached.savedAt) {
              setLastUpdated(new Date(cached.savedAt));
            }

            console.log('[HomeScreen] Loaded cached weather');
          }
        } catch (cacheError) {
          console.log('[HomeScreen] Cache unavailable:', cacheError);
        }

        /* -------------------------------------------------------------- */
        /* 2. Check network                                               */
        /* -------------------------------------------------------------- */

        const online = await NetworkService.shared.isOnline();

        setIsOffline(!online);

        /* -------------------------------------------------------------- */
        /* 3. Offline                                                     */
        /* -------------------------------------------------------------- */

        if (!online) {
          const cached = await WeatherStorageService.shared.getWeather();

          if (!cached?.weather) {
            setError('You are offline and no weather data is available yet.');
          }

          return;
        }

        /* -------------------------------------------------------------- */
        /* 4. Get fresh weather                                           */
        /* -------------------------------------------------------------- */

        const location = farmCenter ?? (await getFarmDeviceLocation());
        const freshWeather = await getWeather(
          location.latitude,
          location.longitude,
        );

        applyWeatherResponse(freshWeather, freshWeather?.data?.cached === true);

        setWeatherCached(freshWeather?.data?.cached === true);

        setIsOffline(false);

        setLastUpdated(new Date());

        /* -------------------------------------------------------------- */
        /* 5. Save weather locally                                        */
        /* -------------------------------------------------------------- */

        try {
          await WeatherStorageService.shared.saveWeather(freshWeather);
        } catch (saveError) {
          console.log('[HomeScreen] Failed to save weather:', saveError);
        }
      } catch (err: any) {
        console.log('[HomeScreen] Weather error:', err);

        /* -------------------------------------------------------------- */
        /* Try cache again if fresh request fails                         */
        /* -------------------------------------------------------------- */

        try {
          const cached = await WeatherStorageService.shared.getWeather();

          if (cached?.weather) {
            applyWeatherResponse(cached.weather, true);

            if (cached.savedAt) {
              setLastUpdated(new Date(cached.savedAt));
            }

            setWeatherCached(true);

            setError('Showing your last saved weather data.');

            return;
          }
        } catch (cacheError) {
          console.log('[HomeScreen] Retry cache failed:', cacheError);
        }

        setError(err?.message || 'Unable to load weather information.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applyWeatherResponse],
  );

  const loadDashboardData = useCallback(
    async (isActive: () => boolean = () => true) => {
      setDashboardDataLoading(true);
      const [cropResult, harvestResult, activityResult, marketplaceResult] =
        await Promise.allSettled([
          getCrops(),
          getHarvests(),
          getActivities(),
          getMarketplaceProducts(),
        ]);

      if (!isActive()) {
        return;
      }

      const getErrorMessage = (reason: unknown, fallback: string) =>
        reason instanceof Error ? reason.message : fallback;

      setCrops(cropResult.status === 'fulfilled' ? cropResult.value : []);
      setHarvests(
        harvestResult.status === 'fulfilled' ? harvestResult.value : [],
      );
      setRecentActivities(
        activityResult.status === 'fulfilled' ? activityResult.value : [],
      );
      setMarketProducts(
        marketplaceResult.status === 'fulfilled' ? marketplaceResult.value : [],
      );
      setDashboardDataErrors({
        crops:
          cropResult.status === 'rejected'
            ? getErrorMessage(
                cropResult.reason,
                'Crop records could not be loaded.',
              )
            : null,
        harvests:
          harvestResult.status === 'rejected'
            ? getErrorMessage(
                harvestResult.reason,
                'Harvest records could not be loaded.',
              )
            : null,
        activities:
          activityResult.status === 'rejected'
            ? getErrorMessage(
                activityResult.reason,
                'Farm activities could not be loaded.',
              )
            : null,
        marketplace:
          marketplaceResult.status === 'rejected'
            ? getErrorMessage(
                marketplaceResult.reason,
                'Marketplace listings could not be loaded.',
              )
            : null,
      });
      setDashboardDataLoading(false);
    },
    [],
  );

  /* ------------------------------------------------------------------------ */
  /* Load live farm and weather data                                          */
  /* ------------------------------------------------------------------------ */

  useFocusEffect(
    useCallback(() => {
      let focused = true;
      loadUser();
      void loadDashboardData(() => focused);
      void loadFarm().then(loadedFarm => {
        if (focused) {
          void loadWeather(false, loadedFarm?.center);
        }
      });

      return () => {
        focused = false;
      };
    }, [loadDashboardData, loadFarm, loadUser, loadWeather]),
  );

  const refreshHome = useCallback(async () => {
    const [loadedFarm] = await Promise.all([loadFarm(), loadDashboardData()]);
    await loadWeather(true, loadedFarm?.center);
  }, [loadDashboardData, loadFarm, loadWeather]);

  /* ------------------------------------------------------------------------ */
  /* Weather description                                                      */
  /* ------------------------------------------------------------------------ */

  const weatherDescription = useCallback((code?: number) => {
    switch (code) {
      case 0:
        return 'Clear sky';

      case 1:
      case 2:
        return 'Partly cloudy';

      case 3:
        return 'Overcast';

      case 45:
      case 48:
        return 'Foggy';

      case 51:
      case 53:
      case 55:
        return 'Drizzle';

      case 56:
      case 57:
        return 'Freezing drizzle';

      case 61:
      case 63:
      case 65:
        return 'Rain';

      case 66:
      case 67:
        return 'Freezing rain';

      case 71:
      case 73:
      case 75:
        return 'Snow';

      case 77:
        return 'Snow grains';

      case 80:
      case 81:
      case 82:
        return 'Rain showers';

      case 85:
      case 86:
        return 'Snow showers';

      case 95:
      case 96:
      case 99:
        return 'Thunderstorm';

      default:
        return 'Changing conditions';
    }
  }, []);

  /* ------------------------------------------------------------------------ */
  /* Weather symbol                                                           */
  /* ------------------------------------------------------------------------ */

  const weatherSymbol = useCallback((code?: number) => {
    switch (code) {
      case 0:
        return '☀️';

      case 1:
      case 2:
        return '🌤️';

      case 3:
        return '☁️';

      case 45:
      case 48:
        return '🌫️';

      case 51:
      case 53:
      case 55:
      case 56:
      case 57:
        return '🌦️';

      case 61:
      case 63:
      case 65:
      case 80:
      case 81:
      case 82:
        return '🌧️';

      case 66:
      case 67:
        return '🌧️';

      case 71:
      case 73:
      case 75:
      case 77:
      case 85:
      case 86:
        return '🌨️';

      case 95:
      case 96:
      case 99:
        return '⛈️';

      default:
        return '🌤️';
    }
  }, []);

  /* ------------------------------------------------------------------------ */
  /* Wind direction                                                           */
  /* ------------------------------------------------------------------------ */

  const getWindDirection = useCallback((degrees?: number) => {
    if (degrees === undefined || degrees === null) {
      return '--';
    }

    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

    const index = Math.round(degrees / 45) % 8;

    return directions[index];
  }, []);

  /* ------------------------------------------------------------------------ */
  /* Format updated time                                                      */
  /* ------------------------------------------------------------------------ */

  const updatedText = useMemo(() => {
    if (!lastUpdated) {
      return '';
    }

    return lastUpdated.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [lastUpdated]);

  /* ------------------------------------------------------------------------ */
  /* Today's weather                                                          */
  /* ------------------------------------------------------------------------ */

  const today = dailyWeather[0];

  const temperature = weather?.temperature;

  const feelsLike = weather?.feelsLike;

  const humidity = weather?.humidity;

  const windSpeed = weather?.windSpeed;

  const windDirection = weather?.windDirection;

  const weatherCode = weather?.weatherCode;

  const rainProbability = today?.precipitationProbabilityMax;

  const rainAmount = today?.precipitationSum;

  const maxTemperature = today?.temperature2mMax;

  const minTemperature = today?.temperature2mMin;

  const displayedActivities = useMemo(
    () =>
      [...recentActivities]
        .sort(
          (first, second) =>
            new Date(second.date).getTime() - new Date(first.date).getTime(),
        )
        .slice(0, 3),
    [recentActivities],
  );

  const assistantContext = useMemo<AiContext>(
    () => ({
      farm: farm
        ? {
            name: farm.name,
            address: farm.address,
            district: farm.district,
            area: farm.area?.value ?? farm.size,
            areaUnit: farm.area?.unit ?? farm.sizeUnit,
          }
        : undefined,
      weather: buildWeatherContext(weather, today),
      soil: soil ?? undefined,
    }),
    [farm, soil, today, weather],
  );

  useEffect(() => {
    if (!farm || !weather || soilFarmId !== farm._id) {
      return;
    }

    let active = true;
    setAdviceLoading(true);
    setAdviceError(null);
    getDailyFarmAdvice(assistantContext, language)
      .then(result => {
        if (active) {
          setDailyAdvice(result.advice);
        }
      })
      .catch(adviceLoadError => {
        if (active) {
          setDailyAdvice(null);
          const message =
            adviceLoadError instanceof Error
              ? adviceLoadError.message
              : 'Unable to load farming suggestions right now.';
          setAdviceError(
            /AI assistant is not configured/i.test(message)
              ? 'AI is not enabled on the deployed backend yet. Add GEMINI_API_KEY to its environment settings and redeploy.'
              : message,
          );
        }
      })
      .finally(() => {
        if (active) {
          setAdviceLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [adviceRequestId, assistantContext, farm, language, soilFarmId, weather]);

  /* ------------------------------------------------------------------------ */
  /* Compact planning message                                                 */
  /* ------------------------------------------------------------------------ */

  const planningMessage = useMemo(() => {
    const calmHour = hourlyWeather.find(
      hour =>
        (hour.precipitationProbability ?? 100) < 40 &&
        (hour.windSpeed10m ?? 999) < 20,
    );

    if (calmHour?.time) {
      const date = new Date(calmHour.time);

      return `A calmer period may be around ${date.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}.`;
    }

    if (rainProbability !== undefined && rainProbability >= 60) {
      return 'Rain is possible today. Plan outdoor farm work carefully.';
    }

    if (!weather) {
      return 'Weather data is unavailable, so a farm work recommendation cannot be made yet.';
    }

    return 'Review the forecast before planning outdoor farm work.';
  }, [hourlyWeather, rainProbability, weather]);

  /* ------------------------------------------------------------------------ */
  /* Weather status                                                           */
  /* ------------------------------------------------------------------------ */

  const weatherStatus = useMemo(() => {
    if (isOffline) {
      return {
        label: 'OFFLINE',
        style: styles.statusOffline,
      };
    }

    if (weatherCached) {
      return {
        label: 'CACHED',
        style: styles.statusCached,
      };
    }

    return {
      label: 'LIVE',
      style: styles.statusLive,
    };
  }, [isOffline, weatherCached]);

  const navigateToFarm = () =>
    tabsNavigation?.navigate('Farm', {screen: 'FarmMap'});
  const navigateToAddFarm = () =>
    tabsNavigation?.navigate('Farm', {screen: 'CreateFarm', params: {}});
  const navigateToRecords = () =>
    tabsNavigation?.navigate('Activities', {screen: 'RecordsHome'});
  const navigateToCropRecords = () =>
    tabsNavigation?.navigate('Activities', {
      screen: 'RecordsHome',
      params: {section: 'crops'},
    });
  const navigateToHarvestRecords = () =>
    tabsNavigation?.navigate('Activities', {
      screen: 'RecordsHome',
      params: {section: 'harvests'},
    });
  const navigateToActivityLog = () =>
    tabsNavigation?.navigate('Activities', {screen: 'ActivityLog'});
  const navigateToMarket = () => tabsNavigation?.navigate('Marketplace');

  /* ------------------------------------------------------------------------ */
  /* Render                                                                   */
  /* ------------------------------------------------------------------------ */

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <ScrollView
        contentContainerStyle={[
          styles.dashboardContent,
          Platform.OS === 'web' && styles.webDashboardContent,
          {paddingTop: Math.max(insets.top + 8, 18)},
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void refreshHome();
            }}
            tintColor={COLORS.primary}
          />
        }>
        <View style={styles.dashboardWelcome}>
          <View style={styles.dashboardWelcomeCopy}>
            <Text style={styles.welcomeEyebrow}>Oli otya (Welcome)</Text>
            <Text style={styles.welcomeName} numberOfLines={1}>
              {firstName}
            </Text>
            <View style={styles.welcomeMeta}>
              <Icon
                name="map-marker-outline"
                size={15}
                color={COLORS.secondaryText}
              />
              <Text style={styles.welcomeMetaText} numberOfLines={1}>
                {farm?.district || farm?.address || 'Uganda'}
                {email ? ` · ${email}` : ''}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Current weather: ${weather ? `${Math.round(temperature ?? 0)} degrees, ${weatherDescription(weatherCode)}` : loading ? 'loading' : 'unavailable'}; ${weatherStatus.label}. Feels like ${Math.round(feelsLike ?? 0)} degrees; humidity ${Math.round(humidity ?? 0)} percent; wind ${Math.round(windSpeed ?? 0)} kilometers per hour ${getWindDirection(windDirection)}; high ${maxTemperature ?? '--'}, low ${minTemperature ?? '--'}, expected rain ${rainAmount ?? '--'} millimeters. Updated ${updatedText || 'not yet'}.`}
            onPress={() => navigation.navigate('Weather')}
            style={styles.weatherPill}>
            <View style={styles.weatherPillTop}>
              <Text style={styles.weatherPillIcon}>
                {weatherSymbol(weatherCode)}
              </Text>
              <Text style={styles.weatherPillTemperature}>
                {weather ? `${Math.round(temperature ?? 0)}°C` : '--°C'}
              </Text>
            </View>
            <Text style={styles.weatherPillRain}>
              {loading && !weather
                ? 'Updating forecast'
                : rainProbability !== undefined
                  ? `${Math.round(rainProbability)}% Rain Prob`
                  : 'Weather'}
            </Text>
          </Pressable>
        </View>

        {isOffline ? (
          <View style={styles.dashboardOfflineNotice}>
            <Icon name="wifi-off" size={18} color={COLORS.warning} />
            <Text style={styles.dashboardOfflineText}>
              Offline mode · showing saved information where available
            </Text>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Weather')}
          style={({pressed}) => [
            styles.opportunityCard,
            pressed && styles.dashboardPressed,
          ]}>
          <View style={styles.opportunityIcon}>
            <Icon
              name="weather-partly-rainy"
              size={25}
              color={COLORS.primary}
            />
          </View>
          <View style={styles.opportunityCopy}>
            <View style={styles.opportunityMeta}>
              <Text style={styles.opportunityEyebrow}>Farming Opportunity</Text>
              <Text style={styles.opportunityHint}>Tap for details</Text>
            </View>
            <Text style={styles.opportunityTitle}>
              {rainProbability !== undefined && rainProbability >= 60
                ? 'Rain in the forecast'
                : 'Plan your farm work'}
            </Text>
            <Text style={styles.opportunityBody} numberOfLines={3}>
              {planningMessage}
            </Text>
          </View>
        </Pressable>
        {adviceError ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setAdviceRequestId(current => current + 1)}
            style={styles.aiRetryButton}>
            <Text style={styles.aiRetryText}>Try AI advice again</Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            navigation.navigate('Assistant', {context: assistantContext})
          }
          style={({pressed}) => [
            styles.aiDashboardCard,
            pressed && styles.dashboardPressed,
          ]}>
          <View style={styles.aiDashboardIcon}>
            <Icon name="creation" size={24} color={COLORS.primary} />
          </View>
          <View style={styles.aiDashboardCopy}>
            <View style={styles.aiDashboardHeading}>
              <Text style={styles.aiDashboardTitle}>Ask AI Agronomist</Text>
              <Text style={styles.aiPersonalizedBadge}>Personalized</Text>
            </View>
            <Text style={styles.aiDashboardSubtitle} numberOfLines={2}>
              {adviceLoading
                ? "Preparing today's farm advice…"
                : dailyAdvice ||
                  adviceError ||
                  'Consultations and history for your farm'}
            </Text>
            {soilLoading ? (
              <Text style={styles.aiSoilHint}>
                Checking regional soil data…
              </Text>
            ) : soil ? (
              <Text style={styles.aiSoilHint} numberOfLines={2}>
                Soil estimate: {soil.texture} · pH {soil.pH}
              </Text>
            ) : soilError ? (
              <Text style={styles.aiSoilHint} numberOfLines={2}>
                {soilError}
              </Text>
            ) : null}
          </View>
          <View style={styles.aiOpenButton}>
            <Text style={styles.aiOpenText}>Open</Text>
            <Icon name="arrow-right" size={17} color={COLORS.primary} />
          </View>
        </Pressable>

        <View style={styles.dashboardStats}>
          <DashboardStat
            icon="layers-outline"
            label="Farms"
            value={farmLoading ? '—' : String(farmCount)}
            detail={
              farmError
                ? 'Farm data unavailable'
                : totalFarmAcres > 0
                  ? `${totalFarmAcres.toFixed(2)} Acres`
                  : farmCount === 1
                    ? '1 farm saved'
                    : 'Your farm locations'
            }
            onPress={navigateToFarm}
          />
          <DashboardStat
            icon="sprout"
            label="Crops"
            value={
              dashboardDataLoading || dashboardDataErrors.crops
                ? '—'
                : String(crops.length)
            }
            detail={
              dashboardDataLoading
                ? 'Loading records…'
                : dashboardDataErrors.crops
                  ? 'Records unavailable'
                  : `${crops.length} In Production`
            }
            onPress={navigateToRecords}
          />
          <DashboardStat
            icon="basket-outline"
            label="Harvest"
            value={
              dashboardDataLoading || dashboardDataErrors.harvests
                ? '—'
                : String(harvests.length)
            }
            detail={
              dashboardDataLoading
                ? 'Loading records…'
                : dashboardDataErrors.harvests
                  ? 'Records unavailable'
                  : 'Recorded'
            }
            onPress={navigateToHarvestRecords}
          />
        </View>
        {farmError ? (
          <View style={styles.infoNotice}>
            <Text style={styles.infoIcon}>ℹ️</Text>
            <Text style={styles.infoText}>
              Farm details could not be loaded: {farmError}
            </Text>
          </View>
        ) : null}

        <View style={styles.dashboardSectionHeading}>
          <Text style={styles.dashboardSectionTitle}>Quick Actions</Text>
          <Text style={styles.dashboardSectionHint}>Touch to start</Text>
        </View>
        <View style={styles.dashboardQuickActions}>
          <DashboardQuickAction
            icon="plus"
            label="Add Farm"
            tint={COLORS.successSoft}
            iconColor={COLORS.success}
            onPress={navigateToAddFarm}
          />
          <DashboardQuickAction
            icon="calendar-check-outline"
            label="Activity"
            tint={COLORS.blueSoft}
            iconColor={COLORS.blue}
            onPress={navigateToActivityLog}
          />
          <DashboardQuickAction
            icon="sprout"
            label="Add Crop"
            tint="#FFF5DD"
            iconColor="#A85B13"
            onPress={navigateToCropRecords}
          />
          <DashboardQuickAction
            icon="barley"
            label="Harvest"
            tint="#F3EAFE"
            iconColor="#7C3AED"
            onPress={navigateToHarvestRecords}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={navigateToMarket}
          style={({pressed}) => [
            styles.logisticsCard,
            pressed && styles.dashboardPressed,
          ]}>
          <View style={styles.logisticsIcon}>
            <Icon name="truck-outline" size={25} color={COLORS.blue} />
          </View>
          <View style={styles.logisticsCopy}>
            <View style={styles.logisticsHeading}>
              <Text style={styles.logisticsTitle}>Orders & logistics</Text>
              <Text style={styles.logisticsStatus}>Marketplace</Text>
            </View>
            <Text style={styles.logisticsSubtitle}>
              Browse the marketplace to find produce and farm supplies.
            </Text>
          </View>
          <Icon name="chevron-right" size={23} color={COLORS.mutedText} />
        </Pressable>

        <View style={styles.dashboardSectionHeading}>
          <Text style={styles.dashboardSectionTitle}>
            Active Crops
            {dashboardDataLoading || dashboardDataErrors.crops
              ? ''
              : ` (${crops.length})`}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={navigateToRecords}
            style={styles.dashboardSectionAction}>
            <Text style={styles.dashboardSectionActionText}>View All</Text>
            <Icon name="chevron-right" size={18} color={COLORS.primaryLight} />
          </Pressable>
        </View>
        {dashboardDataLoading ? (
          <View style={styles.dashboardEmptyCard}>
            <View style={styles.dashboardEmptyCopy}>
              <Text style={styles.dashboardEmptyTitle}>
                Loading crop records…
              </Text>
            </View>
          </View>
        ) : dashboardDataErrors.crops ? (
          <View style={styles.dashboardEmptyCard}>
            <Icon
              name="alert-circle-outline"
              size={23}
              color={COLORS.warning}
            />
            <View style={styles.dashboardEmptyCopy}>
              <Text style={styles.dashboardEmptyTitle}>
                Crop records unavailable
              </Text>
              <Text style={styles.dashboardEmptyText}>
                {dashboardDataErrors.crops}
              </Text>
            </View>
          </View>
        ) : crops.length > 0 ? (
          crops.slice(0, 4).map(crop => (
            <Pressable
              key={crop._id}
              accessibilityRole="button"
              onPress={navigateToRecords}
              style={({pressed}) => [
                styles.cropDashboardCard,
                pressed && styles.dashboardPressed,
              ]}>
              <View style={styles.cropDashboardHeading}>
                <View style={styles.cropDashboardCopy}>
                  <Text style={styles.cropDashboardName}>{crop.cropType}</Text>
                  <Text style={styles.cropDashboardSubtitle} numberOfLines={2}>
                    {getFarmName(crop.farmId)}
                    {crop.variety ? ` · ${crop.variety}` : ''}
                  </Text>
                </View>
                <Text style={styles.cropStageBadge}>{crop.stage}</Text>
              </View>
              <View style={styles.cropDashboardMeta}>
                <Text style={styles.cropDashboardStage}>
                  Planted {crop.plantedDate}
                  {crop.areaAcres ? ` · ${crop.areaAcres} acres` : ''}
                </Text>
              </View>
            </Pressable>
          ))
        ) : (
          <View style={styles.dashboardEmptyCard}>
            <Icon name="sprout-outline" size={23} color={COLORS.primaryLight} />
            <View style={styles.dashboardEmptyCopy}>
              <Text style={styles.dashboardEmptyTitle}>
                No crop batches yet
              </Text>
              <Text style={styles.dashboardEmptyText}>
                Register your crops to keep their growth details together.
              </Text>
            </View>
          </View>
        )}

        <View style={styles.marketHighlightCard}>
          <View style={styles.marketHighlightHeader}>
            <View style={styles.marketHighlightTitleRow}>
              <Icon
                name="storefront-outline"
                size={21}
                color={COLORS.onPrimary}
              />
              <Text style={styles.marketHighlightTitle}>
                Marketplace Listings
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={navigateToMarket}
              style={styles.marketHighlightLink}>
              <Text style={styles.marketHighlightLinkText}>Enter Market →</Text>
            </Pressable>
          </View>
          <Text style={styles.marketPreviewNote}>
            {dashboardDataErrors.marketplace ??
              (dashboardDataLoading
                ? 'Loading current listings…'
                : marketProducts.length > 0
                  ? 'Listings and prices from the marketplace'
                  : 'No marketplace listings available yet.')}
          </Text>
          {marketProducts.length > 0 ? (
            <View style={styles.marketHighlightItems}>
              {marketProducts.slice(0, 2).map((product, index) => (
                <React.Fragment key={product._id}>
                  {index > 0 ? (
                    <View style={styles.marketHighlightDivider} />
                  ) : null}
                  <View style={styles.marketHighlightItem}>
                    <Text
                      style={styles.marketHighlightProduct}
                      numberOfLines={1}>
                      {product.title}
                      {product.sellerDistrict
                        ? ` (${product.sellerDistrict})`
                        : ''}
                    </Text>
                    <Text style={styles.marketHighlightPrice}>
                      UGX{' '}
                      {new Intl.NumberFormat('en-UG', {
                        maximumFractionDigits: 0,
                      }).format(product.priceUGX)}{' '}
                      / {product.unit}
                    </Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.dashboardSectionHeading}>
          <Text style={styles.dashboardSectionTitle}>
            Recent Farm Activities
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={navigateToActivityLog}
            style={styles.dashboardSectionAction}>
            <Text style={styles.dashboardSectionActionText}>
              All Activities
            </Text>
          </Pressable>
        </View>
        {dashboardDataLoading ? (
          <View style={styles.recentActivityEmpty}>
            <View style={styles.recentActivityCopy}>
              <Text style={styles.recentActivityTitle}>
                Loading farm activities…
              </Text>
            </View>
          </View>
        ) : dashboardDataErrors.activities ? (
          <View style={styles.recentActivityEmpty}>
            <View style={styles.recentActivityIcon}>
              <Icon
                name="alert-circle-outline"
                size={22}
                color={COLORS.warning}
              />
            </View>
            <View style={styles.recentActivityCopy}>
              <Text style={styles.recentActivityTitle}>
                Activities unavailable
              </Text>
              <Text style={styles.recentActivitySubtitle}>
                {dashboardDataErrors.activities}
              </Text>
            </View>
          </View>
        ) : displayedActivities.length > 0 ? (
          displayedActivities.map(activity => (
            <Pressable
              key={activity._id}
              accessibilityRole="button"
              onPress={navigateToActivityLog}
              style={styles.recentActivityEmpty}>
              <View style={styles.recentActivityIcon}>
                <Icon
                  name="clipboard-text-clock-outline"
                  size={22}
                  color={COLORS.primary}
                />
              </View>
              <View style={styles.recentActivityCopy}>
                <Text style={styles.recentActivityTitle}>
                  {activity.title || activity.type}
                </Text>
                <Text style={styles.recentActivitySubtitle}>
                  {activity.type} · {activity.date}
                </Text>
              </View>
              <Icon name="chevron-right" size={22} color={COLORS.mutedText} />
            </Pressable>
          ))
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={navigateToActivityLog}
            style={styles.recentActivityEmpty}>
            <View style={styles.recentActivityIcon}>
              <Icon
                name="clipboard-text-clock-outline"
                size={22}
                color={COLORS.primary}
              />
            </View>
            <View style={styles.recentActivityCopy}>
              <Text style={styles.recentActivityTitle}>
                Record your latest farm activity
              </Text>
              <Text style={styles.recentActivitySubtitle}>
                No activities have been recorded yet.
              </Text>
            </View>
            <Icon name="chevron-right" size={22} color={COLORS.mutedText} />
          </Pressable>
        )}

        {error && weather && !isOffline ? (
          <View style={styles.infoNotice}>
            <Text style={styles.infoIcon}>ℹ️</Text>
            <Text style={styles.infoText}>{error}</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

type DashboardStatProps = {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  value: string;
  detail: string;
  onPress: () => void;
};

const DashboardStat: React.FC<DashboardStatProps> = ({
  icon,
  label,
  value,
  detail,
  onPress,
}) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({pressed}) => [
      styles.dashboardStat,
      pressed && styles.dashboardPressed,
    ]}>
    <View style={styles.dashboardStatHeading}>
      <Text style={styles.dashboardStatLabel}>{label}</Text>
      <Icon name={icon} size={19} color={COLORS.primaryLight} />
    </View>
    <Text style={styles.dashboardStatValue} numberOfLines={1}>
      {value}
    </Text>
    <Text style={styles.dashboardStatDetail} numberOfLines={1}>
      {detail}
    </Text>
  </Pressable>
);

type DashboardQuickActionProps = {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  tint: string;
  iconColor: string;
  onPress: () => void;
};

const DashboardQuickAction: React.FC<DashboardQuickActionProps> = ({
  icon,
  label,
  tint,
  iconColor,
  onPress,
}) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({pressed}) => [
      styles.dashboardQuickAction,
      pressed && styles.dashboardPressed,
    ]}>
    <View style={[styles.dashboardQuickActionIcon, {backgroundColor: tint}]}>
      <Icon name={icon} size={22} color={iconColor} />
    </View>
    <Text style={styles.dashboardQuickActionLabel} numberOfLines={1}>
      {label}
    </Text>
  </Pressable>
);

/* ========================================================================== */
/* Styles                                                                     */
/* ========================================================================== */

const styles = StyleSheet.create({
  dashboardContent: {
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  webDashboardContent: {
    alignSelf: 'center',
    maxWidth: 1320,
    width: '100%',
  },
  dashboardWelcome: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  dashboardWelcomeCopy: {
    flex: 1,
    marginRight: 10,
    minWidth: 0,
  },
  welcomeEyebrow: {
    color: COLORS.primaryLight,
    fontSize: 13,
    fontWeight: '700',
  },
  welcomeName: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '800',
    marginTop: 1,
  },
  welcomeMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    marginTop: 5,
  },
  welcomeMetaText: {
    color: COLORS.secondaryText,
    flex: 1,
    fontSize: 11,
    marginLeft: 3,
  },
  weatherPill: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 16,
    borderWidth: 1,
    minWidth: 106,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  weatherPillTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  weatherPillIcon: {
    fontSize: 18,
    marginRight: 5,
  },
  weatherPillTemperature: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '800',
  },
  weatherPillRain: {
    color: COLORS.secondaryText,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  dashboardOfflineNotice: {
    alignItems: 'center',
    backgroundColor: COLORS.warningSoft,
    borderRadius: 12,
    flexDirection: 'row',
    marginBottom: 12,
    padding: 11,
  },
  dashboardOfflineText: {
    color: COLORS.secondaryText,
    flex: 1,
    fontSize: 12,
    marginLeft: 8,
  },
  opportunityCard: {
    alignItems: 'center',
    backgroundColor: '#FFF8E7',
    borderColor: '#F1E3B5',
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: 12,
    padding: 14,
    shadowColor: COLORS.shadow,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  opportunityIcon: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    height: 46,
    justifyContent: 'center',
    marginRight: 11,
    width: 46,
  },
  opportunityCopy: {
    flex: 1,
  },
  opportunityMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  opportunityEyebrow: {
    color: COLORS.primaryLight,
    fontSize: 11,
    fontWeight: '800',
  },
  opportunityHint: {
    color: COLORS.mutedText,
    fontSize: 9,
  },
  opportunityTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 6,
  },
  opportunityBody: {
    color: COLORS.secondaryText,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  aiDashboardCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: 14,
    padding: 13,
    shadowColor: COLORS.shadow,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  aiDashboardIcon: {
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderRadius: 14,
    height: 46,
    justifyContent: 'center',
    marginRight: 10,
    width: 46,
  },
  aiDashboardCopy: {
    flex: 1,
    minWidth: 0,
  },
  aiDashboardHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  aiDashboardTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
  },
  aiPersonalizedBadge: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 8,
    color: COLORS.primary,
    fontSize: 9,
    fontWeight: '700',
    marginLeft: 6,
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  aiDashboardSubtitle: {
    color: COLORS.secondaryText,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  aiSoilHint: {
    color: COLORS.secondaryText,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 5,
  },
  aiRetryButton: {
    alignSelf: 'flex-end',
    marginBottom: 13,
    marginTop: -7,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  aiRetryText: {
    color: COLORS.primaryLight,
    fontSize: 11,
    fontWeight: '700',
  },
  aiOpenButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderRadius: 10,
    flexDirection: 'row',
    marginLeft: 7,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  aiOpenText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
    marginRight: 3,
  },
  dashboardStats: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  dashboardStat: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 15,
    borderWidth: 1,
    flex: 1,
    minWidth: 0,
    padding: 10,
    shadowColor: COLORS.shadow,
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 1,
  },
  dashboardStatHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dashboardStatLabel: {
    color: COLORS.secondaryText,
    fontSize: 11,
    fontWeight: '700',
  },
  dashboardStatValue: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
    marginTop: 9,
  },
  dashboardStatDetail: {
    color: COLORS.secondaryText,
    fontSize: 9,
    marginTop: 2,
  },
  dashboardSectionHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  dashboardSectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },
  dashboardSectionHint: {
    color: COLORS.mutedText,
    fontSize: 10,
  },
  dashboardSectionAction: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  dashboardSectionActionText: {
    color: COLORS.primaryLight,
    fontSize: 11,
    fontWeight: '700',
  },
  dashboardQuickActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: -3,
    marginBottom: 13,
  },
  dashboardQuickAction: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 15,
    borderWidth: 1,
    flex: 1,
    marginHorizontal: 3,
    minWidth: 0,
    paddingHorizontal: 3,
    paddingVertical: 10,
    shadowColor: COLORS.shadow,
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 1,
  },
  dashboardQuickActionIcon: {
    alignItems: 'center',
    borderRadius: 13,
    height: 42,
    justifyContent: 'center',
    marginBottom: 7,
    width: 42,
  },
  dashboardQuickActionLabel: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: '700',
  },
  logisticsCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: 21,
    padding: 12,
    shadowColor: COLORS.shadow,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  logisticsIcon: {
    alignItems: 'center',
    backgroundColor: COLORS.blueSoft,
    borderRadius: 13,
    height: 45,
    justifyContent: 'center',
    marginRight: 11,
    width: 45,
  },
  logisticsCopy: {
    flex: 1,
    minWidth: 0,
  },
  logisticsHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  logisticsTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '800',
  },
  logisticsStatus: {
    backgroundColor: COLORS.blueSoft,
    borderRadius: 8,
    color: COLORS.blue,
    fontSize: 9,
    fontWeight: '700',
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  logisticsSubtitle: {
    color: COLORS.secondaryText,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  cropDashboardCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 17,
    borderWidth: 1,
    marginBottom: 10,
    padding: 13,
  },
  cropDashboardHeading: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cropDashboardCopy: {
    flex: 1,
    marginRight: 8,
  },
  cropDashboardName: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
  },
  cropDashboardSubtitle: {
    color: COLORS.secondaryText,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  cropStageBadge: {
    backgroundColor: COLORS.successSoft,
    borderRadius: 8,
    color: COLORS.success,
    fontSize: 9,
    fontWeight: '700',
    maxWidth: 105,
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  cropDashboardMeta: {
    marginTop: 10,
  },
  cropDashboardStage: {
    color: COLORS.secondaryText,
    fontSize: 10,
  },
  dashboardEmptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: 15,
    padding: 13,
  },
  dashboardEmptyCopy: {
    flex: 1,
    marginLeft: 9,
  },
  dashboardEmptyTitle: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  dashboardEmptyText: {
    color: COLORS.secondaryText,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 3,
  },
  marketHighlightCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 19,
    marginBottom: 21,
    padding: 14,
  },
  marketHighlightHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  marketHighlightTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flex: 1,
  },
  marketHighlightTitle: {
    color: COLORS.onPrimary,
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 7,
  },
  marketHighlightLink: {
    marginLeft: 6,
  },
  marketHighlightLinkText: {
    color: '#B9F3C8',
    fontSize: 10,
    fontWeight: '700',
  },
  marketPreviewNote: {
    color: '#C8D9D0',
    fontSize: 9,
    marginTop: 7,
  },
  marketHighlightItems: {
    flexDirection: 'row',
    marginTop: 12,
  },
  marketHighlightItem: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  marketHighlightDivider: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginHorizontal: 8,
    width: 1,
  },
  marketHighlightProduct: {
    color: COLORS.onPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
  marketHighlightPrice: {
    color: '#D6E8DC',
    fontSize: 10,
    marginTop: 4,
  },
  recentActivityEmpty: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: 14,
    padding: 12,
  },
  recentActivityIcon: {
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderRadius: 12,
    height: 42,
    justifyContent: 'center',
    marginRight: 10,
    width: 42,
  },
  recentActivityCopy: {
    flex: 1,
  },
  recentActivityTitle: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
  recentActivitySubtitle: {
    color: COLORS.secondaryText,
    fontSize: 10,
    lineHeight: 14,
    marginTop: 3,
  },
  dashboardPressed: {
    opacity: 0.72,
  },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 0,
    paddingBottom: 40,
  },

  /* Header */

  header: {
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
    paddingHorizontal: 18,
    paddingBottom: 10,
    backgroundColor: COLORS.primary,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    zIndex: 1,
  },

  brand: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },

  tagline: {
    marginTop: 2,
    fontSize: 11,
    color: '#D6E8DC',
  },

  profileButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#6FB889',
  },

  profileText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  /* Greeting */

  greetingSection: {
    marginBottom: 22,
  },

  greeting: {
    fontSize: 18,
    color: COLORS.secondaryText,
  },

  userName: {
    marginTop: 2,
    fontSize: 29,
    lineHeight: 34,
    fontWeight: '800',
    color: COLORS.text,
  },

  greetingSubtitle: {
    marginTop: 7,
    maxWidth: 340,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.secondaryText,
  },

  /* Weather */

  weatherCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 24,
    padding: 20,
    marginBottom: 26,

    shadowColor: COLORS.shadow,
    shadowOffset: {
      width: 0,
      height: 7,
    },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 5,
  },

  weatherHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },

  weatherLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#B8D5C2',
  },

  weatherLocation: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },

  statusBadge: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },

  statusLive: {
    backgroundColor: '#2D8A51',
  },

  statusCached: {
    backgroundColor: '#6B766F',
  },

  statusOffline: {
    backgroundColor: '#8A6B32',
  },

  statusText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },

  mainWeather: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
  },

  weatherIcon: {
    fontSize: 54,
    marginRight: 15,
  },

  temperatureContainer: {
    flex: 1,
  },

  temperature: {
    fontSize: 55,
    lineHeight: 60,
    fontWeight: '300',
    color: '#FFFFFF',
  },

  weatherDescription: {
    marginTop: -1,
    fontSize: 14,
    fontWeight: '600',
    color: '#D6E8DC',
  },

  weatherSubInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 5,
  },

  feelsLike: {
    fontSize: 12,
    color: '#B8D5C2',
  },

  updatedText: {
    fontSize: 11,
    color: '#B8D5C2',
  },

  metricsRow: {
    flexDirection: 'row',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
  },

  weatherMetric: {
    flex: 1,
    alignItems: 'center',
  },

  weatherMetricIcon: {
    fontSize: 16,
    marginBottom: 5,
  },

  weatherMetricValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  weatherMetricLabel: {
    marginTop: 3,
    fontSize: 10,
    color: '#B8D5C2',
  },

  forecastButton: {
    marginTop: 18,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  forecastButtonText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
  },

  forecastArrow: {
    marginLeft: 8,
    fontSize: 19,
    color: COLORS.primary,
  },

  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 45,
  },

  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: '#D6E8DC',
  },

  errorContainer: {
    alignItems: 'center',
    paddingVertical: 25,
  },

  errorIcon: {
    fontSize: 38,
  },

  errorTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  errorText: {
    marginTop: 5,
    maxWidth: 280,
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 18,
    color: '#D6E8DC',
  },

  retryButton: {
    marginTop: 15,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },

  retryButtonText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },

  /* Section */

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 11,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },

  sectionAction: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryLight,
  },

  /* Outlook */

  outlookCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 17,
    flexDirection: 'row',
    marginBottom: 25,
  },

  weatherStat: {
    flex: 1,
    alignItems: 'center',
  },

  weatherStatIcon: {
    fontSize: 18,
    marginBottom: 7,
  },

  weatherStatValue: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },

  weatherStatLabel: {
    marginTop: 3,
    fontSize: 9,
    color: COLORS.secondaryText,
    textAlign: 'center',
  },

  /* Planning */

  planningCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.primarySoft,
    borderRadius: 18,
    padding: 16,
    marginBottom: 25,
    borderWidth: 1,
    borderColor: '#D6E9DC',
  },

  planningIcon: {
    width: 45,
    height: 45,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  planningIconText: {
    fontSize: 22,
  },

  planningContent: {
    flex: 1,
    marginLeft: 13,
  },

  planningTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
  },

  planningText: {
    marginTop: 5,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.secondaryText,
  },

  farmLogsButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 25,
    minHeight: 50,
    paddingHorizontal: 16,
  },

  farmLogsButtonText: {
    color: COLORS.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },

  farmLogsArrow: {
    color: COLORS.onPrimary,
    fontSize: 24,
  },

  aiAdviceCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    marginBottom: 25,
  },

  aiAdviceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  aiAdviceIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primarySoft,
  },

  aiAdviceIconText: {
    color: COLORS.primary,
    fontSize: 22,
    fontWeight: '800',
  },

  aiAdviceHeading: {
    flex: 1,
    marginLeft: 10,
  },

  aiAdviceTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
  },

  aiAdviceSubtitle: {
    color: COLORS.secondaryText,
    fontSize: 10,
    marginTop: 3,
  },

  aiFreeBadge: {
    color: COLORS.primary,
    fontSize: 9,
    fontWeight: '800',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 8,
  },

  aiAdviceLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },

  aiAdviceText: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 12,
  },

  adviceRetryButton: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: COLORS.primarySoft,
  },

  adviceRetryText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '700',
  },

  soilSummary: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
  },

  soilTitle: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
  },

  soilText: {
    color: COLORS.text,
    fontSize: 12,
    marginTop: 4,
  },

  soilCaution: {
    color: COLORS.secondaryText,
    fontSize: 10,
    lineHeight: 14,
    marginTop: 4,
  },

  soilSource: {
    color: COLORS.secondaryText,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
  },

  askAiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
  },

  askAiButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  askAiArrow: {
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 22,
  },

  /* Farm */

  farmCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    marginBottom: 25,
  },

  farmIconContainer: {
    width: 55,
    height: 55,
    borderRadius: 16,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  farmIcon: {
    fontSize: 28,
  },

  farmInfo: {
    flex: 1,
    marginLeft: 13,
  },

  farmLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  farmName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },

  farmLocation: {
    marginTop: 3,
    fontSize: 12,
    color: COLORS.secondaryText,
  },

  farmHint: {
    marginTop: 4,
    fontSize: 11,
    color: COLORS.mutedText,
  },

  chevron: {
    marginLeft: 8,
    fontSize: 28,
    color: COLORS.mutedText,
  },

  /* Quick actions */

  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },

  quickAction: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 10,
  },

  quickActionPressed: {
    opacity: 0.7,
  },

  quickActionIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },

  quickActionIconText: {
    fontSize: 19,
  },

  quickActionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },

  quickActionSubtitle: {
    marginTop: 3,
    fontSize: 10,
    color: COLORS.secondaryText,
  },

  /* Notices */

  offlineNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warningSoft,
    borderRadius: 14,
    padding: 13,
    marginTop: 8,
  },

  offlineIcon: {
    fontSize: 20,
    marginRight: 10,
  },

  offlineContent: {
    flex: 1,
  },

  offlineTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.warning,
  },

  offlineText: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 16,
    color: COLORS.secondaryText,
  },

  infoNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.blueSoft,
    borderRadius: 14,
    padding: 13,
    marginTop: 10,
  },

  infoIcon: {
    fontSize: 18,
    marginRight: 9,
  },

  infoText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
    color: COLORS.secondaryText,
  },
});

export default HomeScreen;
