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

import {useNavigation} from '@react-navigation/native';

import {useSafeAreaInsets} from 'react-native-safe-area-context';

import type {
  NativeStackNavigationProp,
} from '@react-navigation/native-stack';

import NetworkService from 'auth/src/services/NetworkService';

import WeatherStorageService from '../services/WeatherStorageService';

import type {
  HomeStackParamList,
} from '../navigation/TabsNavigator';

import {
  getWeather,
  WeatherCurrent,
  WeatherDaily,
  WeatherHourly,
} from '../services/weatherApi';

const colors = {
  background: '#F5F7F1',
  surface: '#FFFDF7',
  primary: '#163D31',
  primarySoft: '#E8F3EC',
  navigationBackground: '#163D31',
  onBackground: '#17231D',
  secondary: '#6B766F',
};

const WeatherScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation =
    useNavigation<
      NativeStackNavigationProp<HomeStackParamList>
    >();

  const handleBack = useCallback(() => {
    navigation.popToTop();
    navigation
      .getParent()
      ?.navigate('Home' as never);
  }, [navigation]);

  const [currentWeather, setCurrentWeather] =
    useState<WeatherCurrent | null>(null);

  const [dailyWeather, setDailyWeather] =
    useState<WeatherDaily[]>([]);

  const [hourlyWeather, setHourlyWeather] =
    useState<WeatherHourly[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [offline, setOffline] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  /*
   * TEMPORARY LOCATION
   *
   * We will replace this with the device's
   * actual GPS location in the next step.
   */
  const WEATHER_LATITUDE = 1.3708259;
  const WEATHER_LONGITUDE = 32.300392;

  /*
   * ---------------------------------------
   * WEATHER HELPERS
   * ---------------------------------------
   */

  const weatherDescription = useCallback(
    (code?: number) => {
      if (code === undefined || code === null) {
        return 'Weather';
      }

      if (code === 0) return 'Clear sky';

      if ([1, 2, 3].includes(code)) {
        return 'Partly cloudy';
      }

      if ([45, 48].includes(code)) {
        return 'Foggy';
      }

      if (
        [51, 53, 55, 56, 57].includes(code)
      ) {
        return 'Drizzle';
      }

      if (
        [61, 63, 65, 66, 67].includes(code)
      ) {
        return 'Rain';
      }

      if (
        [71, 73, 75, 77].includes(code)
      ) {
        return 'Snow';
      }

      if (
        [80, 81, 82].includes(code)
      ) {
        return 'Rain showers';
      }

      if (
        [95, 96, 99].includes(code)
      ) {
        return 'Thunderstorm';
      }

      return 'Variable weather';
    },
    [],
  );

  const weatherSymbol = useCallback(
    (code?: number) => {
      if (code === undefined || code === null) {
        return '🌤️';
      }

      if (code === 0) return '☀️';

      if ([1, 2].includes(code)) {
        return '🌤️';
      }

      if (code === 3) {
        return '☁️';
      }

      if ([45, 48].includes(code)) {
        return '🌫️';
      }

      if (
        [51, 53, 55, 56, 57].includes(code)
      ) {
        return '🌦️';
      }

      if (
        [61, 63, 65, 66, 67].includes(code)
      ) {
        return '🌧️';
      }

      if (
        [80, 81, 82].includes(code)
      ) {
        return '🌦️';
      }

      if (
        [95, 96, 99].includes(code)
      ) {
        return '⛈️';
      }

      return '🌤️';
    },
    [],
  );

  const formatHour = useCallback(
    (time?: string) => {
      if (!time) {
        return '--';
      }

      const date = new Date(time);

      return date.toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      });
    },
    [],
  );

  const formatDay = useCallback(
    (time?: string) => {
      if (!time) {
        return '--';
      }

      const date = new Date(time);

      return date.toLocaleDateString([], {
        weekday: 'short',
      });
    },
    [],
  );

  const formatDate = useCallback(
    (time?: string) => {
      if (!time) {
        return '--';
      }

      const date = new Date(time);

      return date.toLocaleDateString([], {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      });
    },
    [],
  );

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
        Math.round(degrees / 45) % 8;

      return directions[index];
    },
    [],
  );

  /*
   * ---------------------------------------
   * APPLY WEATHER RESPONSE
   * ---------------------------------------
   */

  const applyWeather = useCallback(
    (data: any) => {
      if (!data) {
        return;
      }

      /*
       * Adjust these property names only if
       * your existing weatherService returns
       * different names.
       */

      setCurrentWeather(
        data.current ?? data.currentWeather ?? null,
      );

      setDailyWeather(
        data.daily ?? data.dailyWeather ?? [],
      );

      setHourlyWeather(
        data.hourly ?? data.hourlyWeather ?? [],
      );
    },
    [],
  );

  /*
   * ---------------------------------------
   * LOAD WEATHER
   * ---------------------------------------
   */

  const loadWeather = useCallback(
    async (showSpinner = true) => {
      try {
        setError(null);

        if (showSpinner) {
          setLoading(true);
        }

        /*
         * STEP 1
         * Load cached weather first.
         */

        try {
          const cached =
            await WeatherStorageService.shared.getWeather();

          if (cached) {
            applyWeather(cached.weather);
          }
        } catch {
          // Cache is optional.
        }

        /*
         * STEP 2
         * Check network.
         */

        const isOnline =
          await NetworkService.shared.isOnline();

        if (!isOnline) {
          setOffline(true);
          return;
        }

        setOffline(false);

        /*
         * STEP 3
         * Get fresh weather.
         */

        const freshWeather =
          await getWeather(
            WEATHER_LATITUDE,
            WEATHER_LONGITUDE,
          );

        applyWeather(freshWeather.data);

        /*
         * STEP 4
         * Save fresh weather.
         */

        try {
          await WeatherStorageService.shared.saveWeather(
            freshWeather,
          );
        } catch {
          // Cache failure should not break UI.
        }
      } catch (err) {
        console.error(
          'WeatherScreen load error:',
          err,
        );

        setError(
          'Unable to load weather information.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applyWeather],
  );

  useEffect(() => {
    loadWeather();
  }, [loadWeather]);

  /*
   * ---------------------------------------
   * REFRESH
   * ---------------------------------------
   */

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadWeather(false);
  }, [loadWeather]);

  /*
   * ---------------------------------------
   * DERIVED WEATHER DATA
   * ---------------------------------------
   */

  const today = dailyWeather[0];

  const nextHours = useMemo(
    () => hourlyWeather.slice(0, 12),
    [hourlyWeather],
  );

  const rainProbability = useMemo(() => {
    if (!nextHours.length) {
      return 0;
    }

    return Math.max(
      ...nextHours.map(
        hour =>
          Number(
            hour.precipitationProbability ?? 0,
          ),
      ),
    );
  }, [nextHours]);

  const rainAmount = useMemo(() => {
    return nextHours.reduce(
      (total, hour) =>
        total +
        Number(
          hour.precipitation ?? 0,
        ),
      0,
    );
  }, [nextHours]);

  const maxGusts = useMemo(() => {
    if (!nextHours.length) {
      return 0;
    }

    return Math.max(
      ...nextHours.map(
        hour =>
          Number(hour.windGusts ?? 0),
      ),
    );
  }, [nextHours]);

  const et0 = Number(
    today?.et0 ?? today?.evapotranspiration ?? 0,
  );

  /*
   * ---------------------------------------
   * WEATHER GUIDE
   * ---------------------------------------
   */

  const weatherGuide = useMemo(() => {
    if (rainProbability >= 60) {
      return {
        icon: '🌧️',
        title: 'Rain is likely',
        message:
          'Consider delaying activities that are better done during dry conditions.',
      };
    }

    if (maxGusts >= 30) {
      return {
        icon: '💨',
        title: 'Watch the wind',
        message:
          'Stronger winds may affect spraying, field work and young crops.',
      };
    }

    if (et0 >= 5) {
      return {
        icon: '💧',
        title: 'Higher water demand',
        message:
          'Plants may lose more water today. Keep an eye on soil moisture.',
      };
    }

    return {
      icon: '🌱',
      title: 'Good farming conditions',
      message:
        'Weather conditions look relatively settled for normal farm activities.',
    };
  }, [
    rainProbability,
    maxGusts,
    et0,
  ]);

  /*
   * ---------------------------------------
   * PLANNING WINDOW
   * ---------------------------------------
   */

  const planningHour = useMemo(() => {
    return nextHours.find(hour => {
      const rain =
        Number(
          hour.precipitationProbability ?? 0,
        );

      const wind =
        Number(hour.windSpeed ?? 0);

      return rain < 40 && wind < 20;
    });
  }, [nextHours]);

  /*
   * ---------------------------------------
   * LOADING STATE
   * ---------------------------------------
   */

  if (
    loading &&
    !currentWeather
  ) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={colors.background}
        />

        <View style={styles.loadingContainer}>
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />

          <Text style={styles.loadingText}>
            Loading weather...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  /*
   * ---------------------------------------
   * ERROR STATE
   * ---------------------------------------
   */

  if (
    error &&
    !currentWeather
  ) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={colors.background}
        />

        <View style={styles.errorContainer}>
          <Text style={styles.errorIcon}>
            🌦️
          </Text>

          <Text style={styles.errorTitle}>
            Weather unavailable
          </Text>

          <Text style={styles.errorMessage}>
            {error}
          </Text>

          <Pressable
            style={styles.retryButton}
            onPress={() => loadWeather()}>
            <Text style={styles.retryButtonText}>
              Try again
            </Text>
          </Pressable>

          <Pressable
            style={styles.backButtonSecondary}
            onPress={handleBack}>
            <Text
              style={
                styles.backButtonSecondaryText
              }>
              Go back
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={colors.background}
      />

      <ScrollView
        contentContainerStyle={
          styles.scrollContent
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}>

        {/* HEADER */}

        <View
          style={[
            styles.header,
            {paddingTop: Math.max(insets.top + 12, 24)},
          ]}>
          <Pressable
            onPress={handleBack}
            style={styles.backButton}>
            <Text style={styles.backArrow}>
              ‹
            </Text>
          </Pressable>

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>
              Weather
            </Text>

            <Text style={styles.headerSubtitle}>
              Your farm forecast
            </Text>
          </View>

          <Pressable
            onPress={() => loadWeather()}
            style={styles.refreshButton}>
            <Text style={styles.refreshIcon}>
              ↻
            </Text>
          </Pressable>
        </View>

        {/* OFFLINE NOTICE */}

        {offline && (
          <View style={styles.offlineBanner}>
            <Text style={styles.offlineText}>
              You're offline. Showing saved
              weather information.
            </Text>
          </View>
        )}

        {/* CURRENT WEATHER */}

        <View style={styles.currentCard}>
          <View style={styles.currentTopRow}>
            <View>
              <Text style={styles.locationLabel}>
                Current location
              </Text>

              <Text style={styles.currentDate}>
                {formatDate(
                  currentWeather?.time,
                )}
              </Text>
            </View>

            <Text style={styles.currentSymbol}>
              {weatherSymbol(
                currentWeather?.weatherCode,
              )}
            </Text>
          </View>

          <View style={styles.temperatureRow}>
            <Text style={styles.temperature}>
              {Math.round(
                Number(
                  currentWeather?.temperature ??
                    0,
                ),
              )}
              °
            </Text>

            <View style={styles.temperatureInfo}>
              <Text
                style={
                  styles.weatherDescription
                }>
                {weatherDescription(
                  currentWeather?.weatherCode,
                )}
              </Text>

              <Text style={styles.feelsLike}>
                Feels like{' '}
                {Math.round(
                  Number(
                    currentWeather?.apparentTemperature ??
                      currentWeather?.temperature ??
                      0,
                  ),
                )}
                °
              </Text>
            </View>
          </View>

          <View style={styles.currentStats}>
            <View style={styles.currentStat}>
              <Text style={styles.statIcon}>
                💧
              </Text>

              <Text style={styles.statValue}>
                {Math.round(
                  Number(
                    currentWeather?.relativeHumidity ??
                      0,
                  ),
                )}
                %
              </Text>

              <Text style={styles.statLabel}>
                Humidity
              </Text>
            </View>

            <View style={styles.currentStat}>
              <Text style={styles.statIcon}>
                💨
              </Text>

              <Text style={styles.statValue}>
                {Math.round(
                  Number(
                    currentWeather?.windSpeed ??
                      0,
                  ),
                )}
              </Text>

              <Text style={styles.statLabel}>
                km/h wind
              </Text>
            </View>

            <View style={styles.currentStat}>
              <Text style={styles.statIcon}>
                🌧️
              </Text>

              <Text style={styles.statValue}>
                {Math.round(
                  Number(
                    currentWeather?.precipitationProbability ??
                      0,
                  ),
                )}
                %
              </Text>

              <Text style={styles.statLabel}>
                Rain chance
              </Text>
            </View>
          </View>
        </View>

        {/* TODAY AT A GLANCE */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Today at a glance
          </Text>

          <View style={styles.glanceGrid}>
            <View style={styles.glanceCard}>
              <Text style={styles.glanceIcon}>
                🌡️
              </Text>

              <Text style={styles.glanceValue}>
                {Math.round(
                  Number(today?.temperatureMax ?? 0),
                )}
                °
              </Text>

              <Text style={styles.glanceLabel}>
                High
              </Text>
            </View>

            <View style={styles.glanceCard}>
              <Text style={styles.glanceIcon}>
                ❄️
              </Text>

              <Text style={styles.glanceValue}>
                {Math.round(
                  Number(today?.temperatureMin ?? 0),
                )}
                °
              </Text>

              <Text style={styles.glanceLabel}>
                Low
              </Text>
            </View>

            <View style={styles.glanceCard}>
              <Text style={styles.glanceIcon}>
                🌧️
              </Text>

              <Text style={styles.glanceValue}>
                {Math.round(rainProbability)}
                %
              </Text>

              <Text style={styles.glanceLabel}>
                Rain chance
              </Text>
            </View>

            <View
              style={[
                styles.glanceCard,
                styles.glanceCardLast,
              ]}>
              <Text style={styles.glanceIcon}>
                💧
              </Text>

              <Text style={styles.glanceValue}>
                {rainAmount.toFixed(1)}
              </Text>

              <Text style={styles.glanceLabel}>
                Rain mm
              </Text>
            </View>
          </View>
        </View>

        {/* HOURLY */}

        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>
              Hourly forecast
            </Text>

            <Text style={styles.sectionHint}>
              Next 12 hours
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={
              styles.hourlyContainer
            }>

            {nextHours.map(
              (hour, index) => (
                <View
                  key={`${hour.time}-${index}`}
                  style={[
                    styles.hourCard,
                    index === 0 &&
                      styles.hourCardActive,
                  ]}>

                  <Text
                    style={
                      styles.hourTime
                    }>
                    {index === 0
                      ? 'Now'
                      : formatHour(hour.time)}
                  </Text>

                  <Text
                    style={
                      styles.hourIcon
                    }>
                    {weatherSymbol(
                      hour.weatherCode,
                    )}
                  </Text>

                  <Text
                    style={
                      styles.hourTemperature
                    }>
                    {Math.round(
                      Number(
                        hour.temperature ?? 0,
                      ),
                    )}
                    °
                  </Text>

                  <Text
                    style={
                      styles.hourRain
                    }>
                    {Math.round(
                      Number(
                        hour.precipitationProbability ??
                          0,
                      ),
                    )}
                    %
                  </Text>
                </View>
              ),
            )}

          </ScrollView>
        </View>

        {/* WEATHER GUIDE */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Weather guide
          </Text>

          <View style={styles.guideCard}>
            <Text style={styles.guideIcon}>
              {weatherGuide.icon}
            </Text>

            <View style={styles.guideContent}>
              <Text style={styles.guideTitle}>
                {weatherGuide.title}
              </Text>

              <Text style={styles.guideMessage}>
                {weatherGuide.message}
              </Text>
            </View>
          </View>
        </View>

        {/* PLANNING WINDOW */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Farm planning window
          </Text>

          <View style={styles.planningCard}>
            <Text style={styles.planningIcon}>
              🌱
            </Text>

            <View style={styles.planningContent}>
              {planningHour ? (
                <>
                  <Text
                    style={
                      styles.planningTitle
                    }>
                    Good conditions around{' '}
                    {formatHour(
                      planningHour.time,
                    )}
                  </Text>

                  <Text
                    style={
                      styles.planningMessage
                    }>
                    Lower rain probability and
                    moderate wind make this a
                    potentially useful work window.
                  </Text>
                </>
              ) : (
                <>
                  <Text
                    style={
                      styles.planningTitle
                    }>
                    No clear window found
                  </Text>

                  <Text
                    style={
                      styles.planningMessage
                    }>
                    Check the hourly forecast
                    before planning outdoor farm
                    activities.
                  </Text>
                </>
              )}
            </View>
          </View>
        </View>

        {/* 7 DAY FORECAST */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            7-day outlook
          </Text>

          <View style={styles.dailyList}>
            {dailyWeather
              .slice(0, 7)
              .map((day, index) => (
                <View
                  key={`${day.date ?? day.time}-${index}`}
                  style={styles.dailyRow}>

                  <View style={styles.dailyDay}>
                    <Text
                      style={
                        styles.dailyDayName
                      }>
                      {index === 0
                        ? 'Today'
                        : formatDay(
                            day.date ?? day.time,
                          )}
                    </Text>
                  </View>

                  <Text style={styles.dailyIcon}>
                    {weatherSymbol(
                      day.weatherCode,
                    )}
                  </Text>

                  <View
                    style={
                      styles.dailyDescription
                    }>
                    <Text
                      style={
                        styles.dailyWeatherText
                      }>
                      {weatherDescription(
                        day.weatherCode,
                      )}
                    </Text>

                    <Text
                      style={
                        styles.dailyRainText
                      }>
                      {Math.round(
                        Number(
                          day.precipitationProbability ??
                            0,
                        ),
                      )}
                      % rain
                    </Text>
                  </View>

                  <View style={styles.dailyTemps}>
                    <Text
                      style={
                        styles.dailyHigh
                      }>
                      {Math.round(
                        Number(
                          day.temperatureMax ??
                            0,
                        ),
                      )}
                      °
                    </Text>

                    <Text
                      style={
                        styles.dailyLow
                      }>
                      {Math.round(
                        Number(
                          day.temperatureMin ??
                            0,
                        ),
                      )}
                      °
                    </Text>
                  </View>
                </View>
              ))}
          </View>
        </View>

        {/* SUNRISE / SUNSET */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Sun
          </Text>

          <View style={styles.sunGrid}>
            <View style={styles.sunCard}>
              <Text style={styles.sunIcon}>
                🌅
              </Text>

              <View>
                <Text style={styles.sunLabel}>
                  Sunrise
                </Text>

                <Text style={styles.sunValue}>
                  {formatHour(
                    today?.sunrise,
                  )}
                </Text>
              </View>
            </View>

            <View style={styles.sunCard}>
              <Text style={styles.sunIcon}>
                🌇
              </Text>

              <View>
                <Text style={styles.sunLabel}>
                  Sunset
                </Text>

                <Text style={styles.sunValue}>
                  {formatHour(
                    today?.sunset,
                  )}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* DETAILS */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Weather details
          </Text>

          <View style={styles.detailsCard}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Wind
              </Text>

              <Text style={styles.detailValue}>
                {Math.round(
                  Number(
                    currentWeather?.windSpeed ??
                      0,
                  ),
                )}{' '}
                km/h{' '}
                {getWindDirection(
                  currentWeather?.windDirection,
                )}
              </Text>
            </View>

            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Wind gusts
              </Text>

              <Text style={styles.detailValue}>
                {Math.round(
                  Number(
                    currentWeather?.windGusts ??
                      maxGusts ??
                      0,
                  ),
                )}{' '}
                km/h
              </Text>
            </View>

            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Humidity
              </Text>

              <Text style={styles.detailValue}>
                {Math.round(
                  Number(
                    currentWeather?.relativeHumidity ??
                      0,
                  ),
                )}
                %
              </Text>
            </View>

            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Rain
              </Text>

              <Text style={styles.detailValue}>
                {rainAmount.toFixed(1)} mm
              </Text>
            </View>

            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                ET₀
              </Text>

              <Text style={styles.detailValue}>
                {et0.toFixed(1)} mm
              </Text>
            </View>
          </View>
        </View>

        {/* FARMING GUIDE */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Farming tips
          </Text>

          <View style={styles.tipCard}>
            <Text style={styles.tipIcon}>
              🌾
            </Text>

            <View style={styles.tipContent}>
              <Text style={styles.tipTitle}>
                Plan around the weather
              </Text>

              <Text style={styles.tipText}>
                Use the hourly and 7-day forecasts
                to plan field work, irrigation,
                harvesting and other outdoor
                activities.
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.bottomSpace} />

      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 30,
  },

  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingText: {
    marginTop: 12,
    color: colors.onBackground,
    fontSize: 15,
  },

  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },

  errorIcon: {
    fontSize: 48,
    marginBottom: 16,
  },

  errorTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.onBackground,
  },

  errorMessage: {
    marginTop: 8,
    textAlign: 'center',
    color: colors.secondary,
    fontSize: 15,
    lineHeight: 22,
  },

  retryButton: {
    marginTop: 24,
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },

  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  backButtonSecondary: {
    marginTop: 12,
    paddingVertical: 10,
  },

  backButtonSecondaryText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '600',
  },

  header: {
    minHeight: 86,
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: -16,
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: colors.navigationBackground,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#2D8A51',
    alignItems: 'center',
    justifyContent: 'center',
  },

  backArrow: {
    fontSize: 32,
    lineHeight: 34,
    color: '#FFFFFF',
    marginTop: -3,
  },

  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },

  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  headerSubtitle: {
    marginTop: 2,
    fontSize: 12,
    color: '#D6E8DC',
  },

  refreshButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#2D8A51',
    alignItems: 'center',
    justifyContent: 'center',
  },

  refreshIcon: {
    fontSize: 25,
    color: '#FFFFFF',
  },

  offlineBanner: {
    marginTop: 8,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
  },

  offlineText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },

  currentCard: {
    marginTop: 10,
    padding: 20,
    borderRadius: 24,
    backgroundColor: colors.primary,
  },

  currentTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },

  locationLabel: {
    color: '#DDEDE3',
    fontSize: 12,
    fontWeight: '600',
  },

  currentDate: {
    marginTop: 4,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },

  currentSymbol: {
    fontSize: 48,
  },

  temperatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },

  temperature: {
    color: '#FFFFFF',
    fontSize: 68,
    lineHeight: 76,
    fontWeight: '300',
  },

  temperatureInfo: {
    marginLeft: 14,
  },

  weatherDescription: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },

  feelsLike: {
    marginTop: 5,
    color: '#DDEDE3',
    fontSize: 13,
  },

  currentStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },

  currentStat: {
    alignItems: 'center',
    flex: 1,
  },

  statIcon: {
    fontSize: 18,
  },

  statValue: {
    marginTop: 5,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  statLabel: {
    marginTop: 2,
    color: '#DDEDE3',
    fontSize: 11,
  },

  section: {
    marginTop: 24,
  },

  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  sectionTitle: {
    color: colors.onBackground,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 12,
  },

  sectionHint: {
    marginBottom: 12,
    color: colors.secondary,
    fontSize: 12,
  },

  glanceGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },

  glanceCard: {
    flex: 1,
    minHeight: 104,
    marginRight: 8,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 15,
    backgroundColor: colors.surface,
  },

  glanceCardLast: {
    marginRight: 0,
  },

  glanceIcon: {
    fontSize: 20,
  },

  glanceValue: {
    marginTop: 7,
    color: colors.onBackground,
    fontSize: 20,
    fontWeight: '800',
  },

  glanceLabel: {
    marginTop: 2,
    color: colors.secondary,
    fontSize: 11,
  },

  hourlyContainer: {
    paddingRight: 8,
  },

  hourCard: {
    width: 82,
    minHeight: 130,
    marginRight: 9,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderRadius: 16,
    backgroundColor: colors.surface,
  },

  hourCardActive: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
  },

  hourTime: {
    color: colors.secondary,
    fontSize: 12,
    fontWeight: '600',
  },

  hourIcon: {
    marginVertical: 10,
    fontSize: 27,
  },

  hourTemperature: {
    color: colors.onBackground,
    fontSize: 18,
    fontWeight: '800',
  },

  hourRain: {
    marginTop: 5,
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },

  guideCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
  },

  guideIcon: {
    width: 40,
    textAlign: 'center',
    fontSize: 28,
  },

  guideContent: {
    flex: 1,
    marginLeft: 12,
  },

  guideTitle: {
    color: colors.onBackground,
    fontSize: 16,
    fontWeight: '800',
  },

  guideMessage: {
    marginTop: 5,
    color: colors.secondary,
    fontSize: 13,
    lineHeight: 19,
  },

  planningCard: {
    flexDirection: 'row',
    padding: 17,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },

  planningIcon: {
    fontSize: 30,
  },

  planningContent: {
    flex: 1,
    marginLeft: 13,
  },

  planningTitle: {
    color: colors.onBackground,
    fontSize: 15,
    fontWeight: '800',
  },

  planningMessage: {
    marginTop: 5,
    color: colors.secondary,
    fontSize: 13,
    lineHeight: 19,
  },

  dailyList: {
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: colors.surface,
  },

  dailyRow: {
    minHeight: 68,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.background,
  },

  dailyDay: {
    width: 60,
  },

  dailyDayName: {
    color: colors.onBackground,
    fontSize: 13,
    fontWeight: '700',
  },

  dailyIcon: {
    width: 42,
    textAlign: 'center',
    fontSize: 24,
  },

  dailyDescription: {
    flex: 1,
    marginLeft: 8,
  },

  dailyWeatherText: {
    color: colors.onBackground,
    fontSize: 13,
    fontWeight: '600',
  },

  dailyRainText: {
    marginTop: 2,
    color: colors.primary,
    fontSize: 11,
  },

  dailyTemps: {
    width: 70,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },

  dailyHigh: {
    color: colors.onBackground,
    fontSize: 14,
    fontWeight: '800',
  },

  dailyLow: {
    marginLeft: 10,
    color: colors.secondary,
    fontSize: 14,
  },

  sunGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  sunCard: {
    width: '48%',
    padding: 16,
    borderRadius: 17,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
  },

  sunIcon: {
    fontSize: 27,
    marginRight: 11,
  },

  sunLabel: {
    color: colors.secondary,
    fontSize: 11,
  },

  sunValue: {
    marginTop: 3,
    color: colors.onBackground,
    fontSize: 15,
    fontWeight: '800',
  },

  detailsCard: {
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },

  detailRow: {
    minHeight: 51,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  detailLabel: {
    color: colors.secondary,
    fontSize: 13,
  },

  detailValue: {
    color: colors.onBackground,
    fontSize: 14,
    fontWeight: '700',
  },

  detailDivider: {
    height: 1,
    backgroundColor: colors.background,
  },

  tipCard: {
    flexDirection: 'row',
    padding: 17,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },

  tipIcon: {
    fontSize: 28,
  },

  tipContent: {
    flex: 1,
    marginLeft: 13,
  },

  tipTitle: {
    color: colors.onBackground,
    fontSize: 15,
    fontWeight: '800',
  },

  tipText: {
    marginTop: 5,
    color: colors.secondary,
    fontSize: 13,
    lineHeight: 19,
  },

  bottomSpace: {
    height: 30,
  },
});

export default WeatherScreen;
