import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  useNavigation,
} from '@react-navigation/native';

import {useSafeAreaInsets} from 'react-native-safe-area-context';

import type {
  NativeStackNavigationProp,
} from '@react-navigation/native-stack';

import AuthService from 'auth/src/services/AuthService';
import NetworkService from 'auth/src/services/NetworkService';

import WeatherStorageService from '../services/WeatherStorageService';
import {
  getWeather,
  WeatherCurrent,
  WeatherDaily,
  WeatherHourly,
} from '../services/weatherApi';

import type {
  HomeStackParamList,
} from '../navigation/TabsNavigator';

/* -------------------------------------------------------------------------- */
/* Colors                                                                     */
/* -------------------------------------------------------------------------- */

const COLORS = {
  primary: '#163D31',
  primaryLight: '#2D8A51',
  primarySoft: '#E8F3EC',

  background: '#F5F7F1',
  surface: '#FFFFFF',
  surfaceSoft: '#F8FAF7',

  text: '#17231D',
  secondaryText: '#6B766F',
  mutedText: '#8A948D',

  border: '#E3E9E4',

  warning: '#C88719',
  warningSoft: '#FFF5DD',

  blue: '#3D6FA8',
  blueSoft: '#EAF1F8',

  rain: '#4B83B8',
  rainSoft: '#E8F1F8',

  shadow: '#163D31',
};

/* -------------------------------------------------------------------------- */
/* Temporary weather coordinates                                              */
/*                                                                            */
/* IMPORTANT: We will replace these with device GPS in the next step.         */
/* -------------------------------------------------------------------------- */

const WEATHER_LATITUDE = 1.3708259;
const WEATHER_LONGITUDE = 32.300392;

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

type StoredUser = {
  firstName?: string;
  lastName?: string;
  name?: string;
};

type NavigationProp =
  NativeStackNavigationProp<HomeStackParamList>;

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();

  const [firstName, setFirstName] = useState('Farmer');

  const [weather, setWeather] =
    useState<WeatherCurrent | null>(null);

  const [hourlyWeather, setHourlyWeather] =
    useState<WeatherHourly[]>([]);

  const [dailyWeather, setDailyWeather] =
    useState<WeatherDaily[]>([]);

  const [weatherCached, setWeatherCached] =
    useState(false);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [isOffline, setIsOffline] =
    useState(false);

  const [lastUpdated, setLastUpdated] =
    useState<Date | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  /* ------------------------------------------------------------------------ */
  /* Greeting                                                                 */
  /* ------------------------------------------------------------------------ */

  const greeting = useMemo(() => {
    const hour = new Date().getHours();

    if (hour < 12) {
      return 'Good morning';
    }

    if (hour < 17) {
      return 'Good afternoon';
    }

    return 'Good evening';
  }, []);

  /* ------------------------------------------------------------------------ */
  /* Load user                                                                 */
  /* ------------------------------------------------------------------------ */

  const loadUser = useCallback(async () => {
    try {
      const user =
        (await AuthService.shared.getUser()) as StoredUser | null;

      if (!user) {
        setFirstName('Farmer');
        return;
      }

      const name =
        user.firstName ||
        user.name ||
        'Farmer';

      setFirstName(name);
    } catch (err) {
      console.log(
        '[HomeScreen] Failed to load user:',
        err,
      );

      setFirstName('Farmer');
    }
  }, []);

  /* ------------------------------------------------------------------------ */
  /* Apply weather response                                                    */
  /* ------------------------------------------------------------------------ */

  const applyWeatherResponse = useCallback(
    (
      response: any,
      cached: boolean = false,
    ) => {
      const data = response?.data;

      if (!data) {
        throw new Error(
          'Weather data is unavailable.',
        );
      }

      setWeather(
        data.current || null,
      );

      setHourlyWeather(
        data.hourly || [],
      );

      setDailyWeather(
        data.daily || [],
      );

      setWeatherCached(
        cached ||
          data.cached === true,
      );

      setLastUpdated(
        new Date(),
      );
    },
    [],
  );

  /* ------------------------------------------------------------------------ */
  /* Load weather                                                              */
  /* ------------------------------------------------------------------------ */

  const loadWeather = useCallback(
    async (
      showLoader = false,
    ) => {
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
          const cached =
            await WeatherStorageService.shared.getWeather();

          if (cached?.weather) {
            applyWeatherResponse(
              cached.weather,
              true,
            );

            if (cached.savedAt) {
              setLastUpdated(
                new Date(cached.savedAt),
              );
            }

            console.log(
              '[HomeScreen] Loaded cached weather',
            );
          }
        } catch (cacheError) {
          console.log(
            '[HomeScreen] Cache unavailable:',
            cacheError,
          );
        }

        /* -------------------------------------------------------------- */
        /* 2. Check network                                               */
        /* -------------------------------------------------------------- */

        const online =
          await NetworkService.shared.isOnline();

        setIsOffline(!online);

        /* -------------------------------------------------------------- */
        /* 3. Offline                                                     */
        /* -------------------------------------------------------------- */

        if (!online) {
          const cached =
            await WeatherStorageService.shared.getWeather();

          if (!cached?.weather) {
            setError(
              'You are offline and no weather data is available yet.',
            );
          }

          return;
        }

        /* -------------------------------------------------------------- */
        /* 4. Get fresh weather                                           */
        /* -------------------------------------------------------------- */

        const freshWeather =
          await getWeather(
            WEATHER_LATITUDE,
            WEATHER_LONGITUDE,
          );

        applyWeatherResponse(
          freshWeather,
          freshWeather?.data?.cached === true,
        );

        setWeatherCached(
          freshWeather?.data?.cached === true,
        );

        setIsOffline(false);

        setLastUpdated(
          new Date(),
        );

        /* -------------------------------------------------------------- */
        /* 5. Save weather locally                                        */
        /* -------------------------------------------------------------- */

        try {
          await WeatherStorageService.shared.saveWeather(
            freshWeather,
          );
        } catch (saveError) {
          console.log(
            '[HomeScreen] Failed to save weather:',
            saveError,
          );
        }
      } catch (err: any) {
        console.log(
          '[HomeScreen] Weather error:',
          err,
        );

        /* -------------------------------------------------------------- */
        /* Try cache again if fresh request fails                         */
        /* -------------------------------------------------------------- */

        try {
          const cached =
            await WeatherStorageService.shared.getWeather();

          if (cached?.weather) {
            applyWeatherResponse(
              cached.weather,
              true,
            );

            if (cached.savedAt) {
              setLastUpdated(
                new Date(cached.savedAt),
              );
            }

            setWeatherCached(true);

            setError(
              'Showing your last saved weather data.',
            );

            return;
          }
        } catch (cacheError) {
          console.log(
            '[HomeScreen] Retry cache failed:',
            cacheError,
          );
        }

        setError(
          err?.message ||
            'Unable to load weather information.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applyWeatherResponse],
  );

  /* ------------------------------------------------------------------------ */
  /* Initial load                                                             */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    loadUser();
    loadWeather();
  }, [loadUser, loadWeather]);

  /* ------------------------------------------------------------------------ */
  /* Weather description                                                      */
  /* ------------------------------------------------------------------------ */

  const weatherDescription = useCallback(
    (code?: number) => {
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
    },
    [],
  );

  /* ------------------------------------------------------------------------ */
  /* Weather symbol                                                           */
  /* ------------------------------------------------------------------------ */

  const weatherSymbol = useCallback(
    (code?: number) => {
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
    },
    [],
  );

  /* ------------------------------------------------------------------------ */
  /* Wind direction                                                           */
  /* ------------------------------------------------------------------------ */

  const getWindDirection = useCallback(
    (degrees?: number) => {
      if (
        degrees === undefined ||
        degrees === null
      ) {
        return '--';
      }

      const directions = [
        'N',
        'NE',
        'E',
        'SE',
        'S',
        'SW',
        'W',
        'NW',
      ];

      const index =
        Math.round(degrees / 45) %
        8;

      return directions[index];
    },
    [],
  );

  /* ------------------------------------------------------------------------ */
  /* Format updated time                                                      */
  /* ------------------------------------------------------------------------ */

  const updatedText = useMemo(() => {
    if (!lastUpdated) {
      return '';
    }

    return lastUpdated.toLocaleTimeString(
      [],
      {
        hour: '2-digit',
        minute: '2-digit',
      },
    );
  }, [lastUpdated]);

  /* ------------------------------------------------------------------------ */
  /* Today's weather                                                          */
  /* ------------------------------------------------------------------------ */

  const today = dailyWeather[0];

  const temperature =
    weather?.temperature;

  const feelsLike =
    weather?.feelsLike;

  const humidity =
    weather?.humidity;

  const windSpeed =
    weather?.windSpeed;

  const windDirection =
    weather?.windDirection;

  const weatherCode =
    weather?.weatherCode;

  const rainProbability =
    today?.precipitationProbabilityMax ??
    0;

  const rainAmount =
    today?.precipitationSum ??
    0;

  const maxTemperature =
    today?.temperature2mMax;

  const minTemperature =
    today?.temperature2mMin;

  /* ------------------------------------------------------------------------ */
  /* Compact planning message                                                 */
  /* ------------------------------------------------------------------------ */

  const planningMessage = useMemo(() => {
    const calmHour =
      hourlyWeather.find(
        hour =>
          (hour.precipitationProbability ??
            100) < 40 &&
          (hour.windSpeed10m ??
            999) < 20,
      );

    if (calmHour?.time) {
      const date =
        new Date(calmHour.time);

      return `A calmer period may be around ${date.toLocaleTimeString(
        [],
        {
          hour: '2-digit',
          minute: '2-digit',
        },
      )}.`;
    }

    if (rainProbability >= 60) {
      return 'Rain is possible today. Plan outdoor farm work carefully.';
    }

    return 'Conditions look fairly settled. Good time to review your farm activities.';
  }, [
    hourlyWeather,
    rainProbability,
  ]);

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
  }, [
    isOffline,
    weatherCached,
  ]);

  /* ------------------------------------------------------------------------ */
  /* Render                                                                   */
  /* ------------------------------------------------------------------------ */

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={COLORS.background}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadWeather(true)}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* ---------------------------------------------------------------- */}
        {/* Header                                                            */}
        {/* ---------------------------------------------------------------- */}

        <View
          style={[
            styles.header,
            {paddingTop: Math.max(insets.top + 12, 24)},
          ]}>
          <View>
            <Text style={styles.brand}>
              FIELD FUSSION
            </Text>

            <Text style={styles.tagline}>
              Smart farming, simplified
            </Text>
          </View>

          <Pressable
            style={styles.profileButton}
          >
            <Text style={styles.profileText}>
              {firstName.charAt(0).toUpperCase()}
            </Text>
          </Pressable>
        </View>

        {/* ---------------------------------------------------------------- */}
        {/* Greeting                                                          */}
        {/* ---------------------------------------------------------------- */}

        <View style={styles.greetingSection}>
          <Text style={styles.greeting}>
            {greeting},
          </Text>

          <Text style={styles.userName}>
            {firstName} 👋
          </Text>

          <Text style={styles.greetingSubtitle}>
            Here is what is happening with your farm today.
          </Text>
        </View>

        {/* ---------------------------------------------------------------- */}
        {/* Weather                                                           */}
        {/* ---------------------------------------------------------------- */}

        <View style={styles.weatherCard}>
          <View style={styles.weatherHeader}>
            <View>
              <Text style={styles.weatherLabel}>
                CURRENT LOCATION
              </Text>

              <Text style={styles.weatherLocation}>
                Local weather
              </Text>
            </View>

            <View
              style={[
                styles.statusBadge,
                weatherStatus.style,
              ]}
            >
              <Text style={styles.statusText}>
                {weatherStatus.label}
              </Text>
            </View>
          </View>

          {loading && !weather ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator
                size="large"
                color={COLORS.primary}
              />

              <Text style={styles.loadingText}>
                Loading weather...
              </Text>
            </View>
          ) : weather ? (
            <>
              <View style={styles.mainWeather}>
                <Text style={styles.weatherIcon}>
                  {weatherSymbol(weatherCode)}
                </Text>

                <View style={styles.temperatureContainer}>
                  <Text style={styles.temperature}>
                    {Math.round(
                      temperature ?? 0,
                    )}
                    °
                  </Text>

                  <Text style={styles.weatherDescription}>
                    {weatherDescription(weatherCode)}
                  </Text>
                </View>
              </View>

              <View style={styles.weatherSubInfo}>
                <Text style={styles.feelsLike}>
                  Feels like{' '}
                  {Math.round(
                    feelsLike ?? 0,
                  )}
                  °
                </Text>

                {updatedText ? (
                  <Text style={styles.updatedText}>
                    Updated {updatedText}
                  </Text>
                ) : null}
              </View>

              {/* ---------------------------------------------------------- */}
              {/* Weather metrics                                            */}
              {/* ---------------------------------------------------------- */}

              <View style={styles.metricsRow}>
                <WeatherMetric
                  icon="💧"
                  label="Humidity"
                  value={`${Math.round(
                    humidity ?? 0,
                  )}%`}
                />

                <WeatherMetric
                  icon="🌬️"
                  label="Wind"
                  value={`${Math.round(
                    windSpeed ?? 0,
                  )} km/h`}
                />

                <WeatherMetric
                  icon="🧭"
                  label="Direction"
                  value={getWindDirection(
                    windDirection,
                  )}
                />
              </View>

              {/* ---------------------------------------------------------- */}
              {/* Forecast button                                             */}
              {/* ---------------------------------------------------------- */}

              <Pressable
                style={styles.forecastButton}
                onPress={() =>
                  navigation.navigate(
                    'Weather',
                  )
                }
              >
                <Text style={styles.forecastButtonText}>
                  View full forecast
                </Text>

                <Text style={styles.forecastArrow}>
                  →
                </Text>
              </Pressable>
            </>
          ) : (
            <View style={styles.errorContainer}>
              <Text style={styles.errorIcon}>
                ☁️
              </Text>

              <Text style={styles.errorTitle}>
                Weather unavailable
              </Text>

              <Text style={styles.errorText}>
                {error ||
                  'We could not load the latest weather information.'}
              </Text>

              <Pressable
                style={styles.retryButton}
                onPress={() =>
                  loadWeather(true)
                }
              >
                <Text style={styles.retryButtonText}>
                  Try again
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* ---------------------------------------------------------------- */}
        {/* Today summary                                                     */}
        {/* ---------------------------------------------------------------- */}

        <SectionTitle
          title="Today's outlook"
          action="Full forecast"
          onPress={() =>
            navigation.navigate(
              'Weather',
            )
          }
        />

        <View style={styles.outlookCard}>
          <WeatherStat
            icon="🌡️"
            label="High"
            value={
              maxTemperature !== undefined
                ? `${Math.round(
                    maxTemperature,
                  )}°`
                : '--'
            }
          />

          <WeatherStat
            icon="❄️"
            label="Low"
            value={
              minTemperature !== undefined
                ? `${Math.round(
                    minTemperature,
                  )}°`
                : '--'
            }
          />

          <WeatherStat
            icon="🌧️"
            label="Rain chance"
            value={`${Math.round(
              rainProbability,
            )}%`}
          />

          <WeatherStat
            icon="💧"
            label="Expected rain"
            value={`${Number(
              rainAmount,
            ).toFixed(1)} mm`}
          />
        </View>

        {/* ---------------------------------------------------------------- */}
        {/* Farm planning                                                     */}
        {/* ---------------------------------------------------------------- */}

        <SectionTitle
          title="Farm planning"
        />

        <View style={styles.planningCard}>
          <View style={styles.planningIcon}>
            <Text style={styles.planningIconText}>
              🌱
            </Text>
          </View>

          <View style={styles.planningContent}>
            <Text style={styles.planningTitle}>
              Today's planning window
            </Text>

            <Text style={styles.planningText}>
              {planningMessage}
            </Text>
          </View>
        </View>

        {/* ---------------------------------------------------------------- */}
        {/* My Farm                                                           */}
        {/* ---------------------------------------------------------------- */}

        <SectionTitle
          title="My farm"
          action="View farm"
          onPress={() =>
            navigation
              .getParent()
              ?.navigate('FarmMap' as never)
          }
        />

        <Pressable
          style={styles.farmCard}
          onPress={() =>
            navigation
              .getParent()
              ?.navigate('FarmMap' as never)
          }
        >
          <View style={styles.farmIconContainer}>
            <Text style={styles.farmIcon}>
              🌾
            </Text>
          </View>

          <View style={styles.farmInfo}>
            <Text style={styles.farmName}>
              My Farm
            </Text>

            <Text style={styles.farmLocation}>
              Add your farm location
            </Text>

            <Text style={styles.farmHint}>
              Create your farm and map its boundary
            </Text>
          </View>

          <Text style={styles.chevron}>
            ›
          </Text>
        </Pressable>

        {/* ---------------------------------------------------------------- */}
        {/* Quick actions                                                     */}
        {/* ---------------------------------------------------------------- */}

        <SectionTitle
          title="Quick actions"
        />

        <View style={styles.quickActions}>
          <QuickAction
            icon="📋"
            title="Add record"
            subtitle="Farm activity"
          />

          <QuickAction
            icon="📍"
            title="Farm map"
            subtitle="View location"
            onPress={() =>
              navigation
                .getParent()
                ?.navigate('FarmMap' as never)
            }
          />

          <QuickAction
            icon="☁️"
            title="Forecast"
            subtitle="7-day weather"
            onPress={() =>
              navigation.navigate(
                'Weather',
              )
            }
          />

          <QuickAction
            icon="🔄"
            title="Refresh"
            subtitle="Update weather"
            onPress={() =>
              loadWeather(true)
            }
          />
        </View>

        {/* ---------------------------------------------------------------- */}
        {/* Offline notice                                                    */}
        {/* ---------------------------------------------------------------- */}

        {isOffline && (
          <View style={styles.offlineNotice}>
            <Text style={styles.offlineIcon}>
              📡
            </Text>

            <View style={styles.offlineContent}>
              <Text style={styles.offlineTitle}>
                You are offline
              </Text>

              <Text style={styles.offlineText}>
                Weather is showing your last saved information.
              </Text>
            </View>
          </View>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Error notice                                                      */}
        {/* ---------------------------------------------------------------- */}

        {error && weather && !isOffline ? (
          <View style={styles.infoNotice}>
            <Text style={styles.infoIcon}>
              ℹ️
            </Text>

            <Text style={styles.infoText}>
              {error}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

/* ========================================================================== */
/* Section Title                                                              */
/* ========================================================================== */

type SectionTitleProps = {
  title: string;
  action?: string;
  onPress?: () => void;
};

const SectionTitle: React.FC<
  SectionTitleProps
> = ({
  title,
  action,
  onPress,
}) => {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>
        {title}
      </Text>

      {action && onPress ? (
        <Pressable onPress={onPress}>
          <Text style={styles.sectionAction}>
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

/* ========================================================================== */
/* Weather Metric                                                             */
/* ========================================================================== */

type WeatherMetricProps = {
  icon: string;
  label: string;
  value: string;
};

const WeatherMetric: React.FC<
  WeatherMetricProps
> = ({
  icon,
  label,
  value,
}) => {
  return (
    <View style={styles.weatherMetric}>
      <Text style={styles.weatherMetricIcon}>
        {icon}
      </Text>

      <Text style={styles.weatherMetricValue}>
        {value}
      </Text>

      <Text style={styles.weatherMetricLabel}>
        {label}
      </Text>
    </View>
  );
};

/* ========================================================================== */
/* Weather Stat                                                               */
/* ========================================================================== */

type WeatherStatProps = {
  icon: string;
  label: string;
  value: string;
};

const WeatherStat: React.FC<
  WeatherStatProps
> = ({
  icon,
  label,
  value,
}) => {
  return (
    <View style={styles.weatherStat}>
      <Text style={styles.weatherStatIcon}>
        {icon}
      </Text>

      <Text style={styles.weatherStatValue}>
        {value}
      </Text>

      <Text style={styles.weatherStatLabel}>
        {label}
      </Text>
    </View>
  );
};

/* ========================================================================== */
/* Quick Action                                                               */
/* ========================================================================== */

type QuickActionProps = {
  icon: string;
  title: string;
  subtitle: string;
  onPress?: () => void;
};

const QuickAction: React.FC<
  QuickActionProps
> = ({
  icon,
  title,
  subtitle,
  onPress,
}) => {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.quickAction,
        pressed && styles.quickActionPressed,
      ]}
      onPress={onPress}
    >
      <View style={styles.quickActionIcon}>
        <Text style={styles.quickActionIconText}>
          {icon}
        </Text>
      </View>

      <Text style={styles.quickActionTitle}>
        {title}
      </Text>

      <Text style={styles.quickActionSubtitle}>
        {subtitle}
      </Text>
    </Pressable>
  );
};

/* ========================================================================== */
/* Styles                                                                     */
/* ========================================================================== */

const styles = StyleSheet.create({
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
    marginHorizontal: -18,
    marginBottom: 24,
    paddingHorizontal: 18,
    paddingBottom: 10,
    backgroundColor: COLORS.primary,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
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
