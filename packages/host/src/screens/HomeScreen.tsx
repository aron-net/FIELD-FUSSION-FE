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

import AuthService from 'auth/src/services/AuthService';
import NetworkService from 'auth/src/services/NetworkService';

import WeatherStorageService from '../services/WeatherStorageService';

import {
    getWeather,
    WeatherCurrent,
    WeatherDaily,
    WeatherHourly,
} from '../services/weatherApi';

const colors = {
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

type StoredUser = {
    firstName?: string;
    lastName?: string;
    name?: string;
};

const FARM_LATITUDE = 1.3708259;
const FARM_LONGITUDE = 32.300392;

const HomeScreen = () => {
    const [firstName, setFirstName] =
        useState('Farmer');

    const [weather, setWeather] =
        useState<WeatherCurrent | null>(null);

    const [hourlyWeather, setHourlyWeather] =
        useState<WeatherHourly[]>([]);

    const [dailyWeather, setDailyWeather] =
        useState<WeatherDaily[]>([]);

    const [weatherSource, setWeatherSource] =
        useState('');

    const [weatherCached, setWeatherCached] =
        useState(false);

    const [loading, setLoading] =
        useState(true);

    const [refreshing, setRefreshing] =
        useState(false);

    const [isOffline, setIsOffline] =
        useState(false);

    const [lastUpdated, setLastUpdated] =
        useState<string | null>(null);

    const [error, setError] =
        useState<string | null>(null);

    // --------------------------------------------------
    // GREETING
    // --------------------------------------------------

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

    // --------------------------------------------------
    // LOAD USER
    // --------------------------------------------------

    const loadUser = useCallback(async () => {
        try {
            const user =
                (await AuthService.shared.getUser()) as
                | StoredUser
                | null;

            if (!user) {
                return;
            }

            const name =
                user.firstName ||
                user.name ||
                'Farmer';

            setFirstName(name);
        } catch (err) {
            console.error(
                'HomeScreen: Failed to load user',
                err,
            );
        }
    }, []);

    // --------------------------------------------------
    // APPLY WEATHER RESPONSE
    // --------------------------------------------------

    const applyWeatherResponse = useCallback(
        (
            response: any,
            source: string,
            cached: boolean,
            savedAt?: string,
        ) => {
            const data = response?.data;

            if (!data) {
                throw new Error(
                    'Weather response data is missing.',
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

            setWeatherSource(
                source || data.source || '',
            );

            setWeatherCached(cached);

            if (savedAt) {
                setLastUpdated(savedAt);
            }
        },
        [],
    );

    // --------------------------------------------------
    // LOAD WEATHER
    // --------------------------------------------------

    const loadWeather = useCallback(async () => {
        try {
            setRefreshing(true);
            setError(null);

            // ------------------------------------------------
            // 1. Load local cache FIRST
            // ------------------------------------------------

            const cached =
                await WeatherStorageService.shared.getWeather();

            if (cached) {
                try {
                    applyWeatherResponse(
                        cached.weather,
                        'local cache',
                        true,
                        cached.savedAt,
                    );
                } catch (cacheError) {
                    console.error(
                        'HomeScreen: Invalid cached weather',
                        cacheError,
                    );
                }
            }

            // ------------------------------------------------
            // 2. Check network
            // ------------------------------------------------

            const online =
                await NetworkService.shared.isOnline();

            setIsOffline(!online);

            // ------------------------------------------------
            // 3. OFFLINE
            // ------------------------------------------------

            if (!online) {
                if (!cached) {
                    setError(
                        'No internet connection and no saved weather is available.',
                    );
                }

                return;
            }

            // ------------------------------------------------
            // 4. ONLINE - get fresh weather
            // ------------------------------------------------

            const freshWeather =
                await getWeather(
                    FARM_LATITUDE,
                    FARM_LONGITUDE,
                );

            // ------------------------------------------------
            // 5. Update UI
            // ------------------------------------------------

            applyWeatherResponse(
                freshWeather,
                freshWeather.data?.source || 'open-meteo',
                freshWeather.data?.cached === true,
                new Date().toISOString(),
            );

            setIsOffline(false);

            // ------------------------------------------------
            // 6. Save fresh response locally
            // ------------------------------------------------

            await WeatherStorageService.shared.saveWeather(
                freshWeather,
            );
        } catch (err) {
            console.error(
                'HomeScreen: Weather loading error',
                err,
            );

            // ------------------------------------------------
            // 7. API failed - try local cache
            // ------------------------------------------------

            try {
                const cached =
                    await WeatherStorageService.shared.getWeather();

                if (cached) {
                    applyWeatherResponse(
                        cached.weather,
                        'local cache',
                        true,
                        cached.savedAt,
                    );

                    setIsOffline(true);

                    setError(
                        'Live weather is unavailable. Showing your last saved weather.',
                    );
                } else {
                    setError(
                        err instanceof Error
                            ? err.message
                            : 'Unable to load weather.',
                    );
                }
            } catch (cacheError) {
                console.error(
                    'HomeScreen: Failed to load cached weather',
                    cacheError,
                );

                setError(
                    err instanceof Error
                        ? err.message
                        : 'Unable to load weather.',
                );
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [applyWeatherResponse]);

    // --------------------------------------------------
    // INITIAL LOAD
    // --------------------------------------------------

    useEffect(() => {
        loadUser();
        loadWeather();
    }, [
        loadUser,
        loadWeather,
    ]);

    // --------------------------------------------------
    // WEATHER DESCRIPTION
    // --------------------------------------------------

    const weatherDescription = (
        code?: number,
    ) => {
        if (code === undefined) {
            return 'Weather unavailable';
        }

        if (code === 0) {
            return 'Clear sky';
        }

        if ([1, 2].includes(code)) {
            return 'Partly cloudy';
        }

        if (code === 3) {
            return 'Overcast';
        }

        if ([45, 48].includes(code)) {
            return 'Foggy';
        }

        if (
            [51, 53, 55].includes(code)
        ) {
            return 'Light drizzle';
        }

        if (
            [56, 57].includes(code)
        ) {
            return 'Freezing drizzle';
        }

        if (
            [61, 63, 65].includes(code)
        ) {
            return 'Rain';
        }

        if (
            [66, 67].includes(code)
        ) {
            return 'Freezing rain';
        }

        if (
            [71, 73, 75].includes(code)
        ) {
            return 'Snow';
        }

        if (code === 77) {
            return 'Snow grains';
        }

        if (
            [80, 81, 82].includes(code)
        ) {
            return 'Rain showers';
        }

        if (
            [85, 86].includes(code)
        ) {
            return 'Snow showers';
        }

        if (
            [95, 96, 99].includes(code)
        ) {
            return 'Thunderstorm';
        }

        return 'Changing conditions';
    };

    // --------------------------------------------------
    // WEATHER SYMBOL
    // --------------------------------------------------

    const weatherSymbol = (
        code?: number,
    ) => {
        if (code === undefined) {
            return '☁';
        }

        if (code === 0) {
            return '☀';
        }

        if ([1, 2].includes(code)) {
            return '⛅';
        }

        if (code === 3) {
            return '☁';
        }

        if (
            [45, 48].includes(code)
        ) {
            return '≋';
        }

        if (
            [51, 53, 55, 56, 57].includes(code)
        ) {
            return '☂';
        }

        if (
            [
                61,
                63,
                65,
                66,
                67,
                80,
                81,
                82,
            ].includes(code)
        ) {
            return '🌧';
        }

        if (
            [95, 96, 99].includes(code)
        ) {
            return '⚡';
        }

        return '☁';
    };

    // --------------------------------------------------
    // FORMAT HOUR
    // --------------------------------------------------

    const formatHour = (
        time?: string,
    ) => {
        if (!time) {
            return '--';
        }

        const date =
            new Date(time);

        if (
            Number.isNaN(
                date.getTime(),
            )
        ) {
            return '--';
        }

        return date.toLocaleTimeString(
            [],
            {
                hour: 'numeric',
                minute: '2-digit',
            },
        );
    };

    // --------------------------------------------------
    // WIND DIRECTION
    // --------------------------------------------------

    const getWindDirection = (
        degrees?: number,
    ) => {
        if (degrees === undefined) {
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
    };

    // --------------------------------------------------
    // FORMAT DAY
    // --------------------------------------------------

    const formatDay = (
        date?: string,
        index?: number,
    ) => {
        if (index === 0) {
            return 'Today';
        }

        if (!date) {
            return '--';
        }

        const parsed =
            new Date(
                `${date}T12:00:00`,
            );

        if (
            Number.isNaN(
                parsed.getTime(),
            )
        ) {
            return '--';
        }

        return parsed.toLocaleDateString(
            [],
            {
                weekday: 'short',
            },
        );
    };

    // --------------------------------------------------
    // WEATHER VALUES
    // --------------------------------------------------

    const today =
        dailyWeather[0];

    const nextHours =
        hourlyWeather.slice(0, 6);

    const rainProbability =
        today?.precipitationProbabilityMax ??
        0;

    const rainAmount =
        today?.precipitationSum ??
        0;

    const maxGusts =
        today?.windGusts10mMax ??
        0;

    const et0 =
        today?.et0FaoEvapotranspiration ??
        0;

    // --------------------------------------------------
    // WEATHER GUIDE
    // --------------------------------------------------

    const weatherGuide = useMemo(() => {
        if (rainProbability >= 60) {
            return {
                title: 'Rain is likely today',
                description:
                    'Keep an eye on the forecast before outdoor farm activities and check areas where water may collect.',
                type: 'rain',
            };
        }

        if (maxGusts >= 30) {
            return {
                title: 'Wind may increase',
                description:
                    'Check exposed crops, structures and equipment before conditions become windier.',
                type: 'wind',
            };
        }

        if (et0 >= 5) {
            return {
                title: 'Higher water-demand signal',
                description:
                    'Today may have higher atmospheric water demand. Monitor soil moisture and crop conditions.',
                type: 'water',
            };
        }

        return {
            title: 'Weather looks relatively settled',
            description:
                'Conditions are suitable for normal planning, but keep checking the forecast as the day changes.',
            type: 'normal',
        };
    }, [
        rainProbability,
        maxGusts,
        et0,
    ]);

    // --------------------------------------------------
    // PLANNING MESSAGE
    // --------------------------------------------------

    const planningMessage = useMemo(() => {
        const calmHour =
            hourlyWeather.find(
                hour =>
                    (hour.precipitationProbability ?? 0) <
                    40 &&
                    (hour.windSpeed10m ?? 0) <
                    20,
            );

        if (calmHour?.time) {
            return `A calmer period may occur around ${formatHour(
                calmHour.time,
            )}. Check the latest conditions before planning outdoor work.`;
        }

        if (rainProbability >= 60) {
            return 'Rain probability is elevated today. Plan outdoor work around changing conditions.';
        }

        return 'Use the hourly forecast to plan outdoor activities around changing weather conditions.';
    }, [
        hourlyWeather,
        rainProbability,
    ]);

    return (
        <SafeAreaView
            style={styles.safeArea}
        >
            <StatusBar
                barStyle="dark-content"
                backgroundColor={
                    colors.background
                }
            />

            <ScrollView
                showsVerticalScrollIndicator={
                    false
                }
                contentContainerStyle={
                    styles.scrollContent
                }
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={loadWeather}
                        tintColor={
                            colors.primaryLight
                        }
                    />
                }
            >
                {/* HEADER */}

                <View style={styles.header}>
                    <View>
                        <Text style={styles.brand}>
                            FIELD FUSSION
                        </Text>

                        <Text
                            style={
                                styles.brandSubtitle
                            }
                        >
                            Smart farming, simplified
                        </Text>
                    </View>

                    <View
                        style={
                            styles.profileCircle
                        }
                    >
                        <Text
                            style={
                                styles.profileInitial
                            }
                        >
                            {firstName
                                .charAt(0)
                                .toUpperCase()}
                        </Text>
                    </View>
                </View>

                {/* GREETING */}

                <View
                    style={
                        styles.greetingSection
                    }
                >
                    <Text
                        style={styles.greeting}
                    >
                        {greeting}, {firstName}
                    </Text>

                    <Text
                        style={
                            styles.greetingSubtext
                        }
                    >
                        Here is your farm weather
                        outlook for today.
                    </Text>
                </View>

                {/* WEATHER HERO */}

                <View
                    style={styles.weatherHero}
                >
                    <View
                        style={
                            styles.weatherHeroTop
                        }
                    >
                        <View>
                            <Text
                                style={
                                    styles.weatherEyebrow
                                }
                            >
                                FARM WEATHER
                            </Text>

                            <Text
                                style={
                                    styles.weatherLocation
                                }
                            >
                                Your farm location
                            </Text>
                        </View>

                        <View
                            style={
                                styles.liveBadge
                            }
                        >
                            <View
                                style={
                                    styles.liveDot
                                }
                            />

                            <Text
                                style={
                                    styles.liveText
                                }
                            >
                                {isOffline
                                    ? 'OFFLINE'
                                    : weatherCached
                                        ? 'CACHED'
                                        : 'LIVE'}
                            </Text>
                        </View>
                    </View>

                    {loading ? (
                        <View
                            style={
                                styles.weatherLoading
                            }
                        >
                            <ActivityIndicator
                                size="large"
                                color="#FFFFFF"
                            />

                            <Text
                                style={
                                    styles.weatherLoadingText
                                }
                            >
                                Loading farm weather...
                            </Text>
                        </View>
                    ) : error &&
                        !weather ? (
                        <View
                            style={
                                styles.weatherError
                            }
                        >
                            <Text
                                style={
                                    styles.weatherErrorTitle
                                }
                            >
                                Weather unavailable
                            </Text>

                            <Text
                                style={
                                    styles.weatherErrorText
                                }
                            >
                                {error}
                            </Text>

                            <Pressable
                                onPress={
                                    loadWeather
                                }
                                style={
                                    styles.retryButton
                                }
                            >
                                <Text
                                    style={
                                        styles.retryText
                                    }
                                >
                                    Try again
                                </Text>
                            </Pressable>
                        </View>
                    ) : (
                        <>
                            <View
                                style={
                                    styles.heroMain
                                }
                            >
                                <View>
                                    <Text
                                        style={
                                            styles.weatherSymbol
                                        }
                                    >
                                        {weatherSymbol(
                                            weather?.weatherCode,
                                        )}
                                    </Text>
                                </View>

                                <View
                                    style={
                                        styles.temperatureBlock
                                    }
                                >
                                    <View
                                        style={
                                            styles.temperatureRow
                                        }
                                    >
                                        <Text
                                            style={
                                                styles.temperature
                                            }
                                        >
                                            {weather?.temperature ??
                                                '--'}
                                        </Text>

                                        <Text
                                            style={
                                                styles.degree
                                            }
                                        >
                                            °C
                                        </Text>
                                    </View>

                                    <Text
                                        style={
                                            styles.condition
                                        }
                                    >
                                        {weatherDescription(
                                            weather?.weatherCode,
                                        )}
                                    </Text>

                                    <Text
                                        style={
                                            styles.feelsLike
                                        }
                                    >
                                        Feels like{' '}
                                        {weather?.feelsLike ??
                                            '--'}
                                        °C
                                    </Text>
                                </View>
                            </View>

                            <View
                                style={
                                    styles.heroDivider
                                }
                            />

                            <View
                                style={
                                    styles.heroMetrics
                                }
                            >
                                <WeatherMetric
                                    label="Humidity"
                                    value={`${weather?.humidity ?? '--'}%`}
                                />

                                <WeatherMetric
                                    label="Wind"
                                    value={`${weather?.windSpeed ?? '--'} km/h`}
                                    secondary={getWindDirection(
                                        weather?.windDirection,
                                    )}
                                />

                                <WeatherMetric
                                    label="Gusts"
                                    value={`${weather?.windGusts ?? '--'} km/h`}
                                />
                            </View>

                            <Text
                                style={
                                    styles.updatedText
                                }
                            >
                                {isOffline
                                    ? `Offline • Last saved ${lastUpdated
                                        ? formatHour(
                                            lastUpdated,
                                        )
                                        : '--'
                                    }`
                                    : `Updated ${formatHour(
                                        weather?.time,
                                    )
                                    } • ${weatherSource ||
                                    'weather service'
                                    }`}
                            </Text>

                            {error ? (
                                <Text
                                    style={
                                        styles.offlineNotice
                                    }
                                >
                                    {error}
                                </Text>
                            ) : null}
                        </>
                    )}
                </View>

                {/* TODAY AT A GLANCE */}

                <SectionTitle
                    title="Today at a glance"
                    subtitle="Key conditions for your farm"
                />

                <View
                    style={styles.statsGrid}
                >
                    <WeatherStat
                        label="High"
                        value={`${today?.temperature2mMax ?? '--'}°`}
                        icon="↑"
                    />

                    <WeatherStat
                        label="Low"
                        value={`${today?.temperature2mMin ?? '--'}°`}
                        icon="↓"
                    />

                    <WeatherStat
                        label="Rain chance"
                        value={`${rainProbability}%`}
                        icon="☂"
                    />

                    <WeatherStat
                        label="Expected rain"
                        value={`${rainAmount} mm`}
                        icon="≈"
                    />
                </View>

                {/* WEATHER GUIDE */}

                <View
                    style={[
                        styles.guideCard,
                        weatherGuide.type ===
                        'rain' &&
                        styles.guideRain,
                        weatherGuide.type ===
                        'wind' &&
                        styles.guideWind,
                        weatherGuide.type ===
                        'water' &&
                        styles.guideWater,
                    ]}
                >
                    <View
                        style={
                            styles.guideIcon
                        }
                    >
                        <Text
                            style={
                                styles.guideIconText
                            }
                        >
                            {weatherGuide.type ===
                                'rain'
                                ? '☂'
                                : weatherGuide.type ===
                                    'wind'
                                    ? '≈'
                                    : weatherGuide.type ===
                                        'water'
                                        ? '◌'
                                        : '✓'}
                        </Text>
                    </View>

                    <View
                        style={
                            styles.guideContent
                        }
                    >
                        <Text
                            style={
                                styles.guideLabel
                            }
                        >
                            FARM WEATHER GUIDE
                        </Text>

                        <Text
                            style={
                                styles.guideTitle
                            }
                        >
                            {weatherGuide.title}
                        </Text>

                        <Text
                            style={
                                styles.guideDescription
                            }
                        >
                            {weatherGuide.description}
                        </Text>
                    </View>
                </View>

                {/* PLANNING WINDOW */}

                <View
                    style={
                        styles.planningCard
                    }
                >
                    <View
                        style={
                            styles.planningHeader
                        }
                    >
                        <Text
                            style={
                                styles.sectionCardTitle
                            }
                        >
                            Planning window
                        </Text>

                        <Text
                            style={
                                styles.planningIcon
                            }
                        >
                            ◷
                        </Text>
                    </View>

                    <Text
                        style={
                            styles.planningText
                        }
                    >
                        {planningMessage}
                    </Text>
                </View>

                {/* NEXT HOURS */}

                <SectionTitle
                    title="Next few hours"
                    subtitle="See how conditions change through the day"
                />

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={
                        false
                    }
                    contentContainerStyle={
                        styles.hourlyScroll
                    }
                >
                    {nextHours.map(
                        (hour, index) => (
                            <View
                                key={`${hour.time}-${index}`}
                                style={[
                                    styles.hourCard,
                                    index === 0 &&
                                    styles.hourCardActive,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.hourTime,
                                        index === 0 &&
                                        styles.hourTimeActive,
                                    ]}
                                >
                                    {index === 0
                                        ? 'Now'
                                        : formatHour(
                                            hour.time,
                                        )}
                                </Text>

                                <Text
                                    style={
                                        styles.hourIcon
                                    }
                                >
                                    {weatherSymbol(
                                        hour.weatherCode,
                                    )}
                                </Text>

                                <Text
                                    style={[
                                        styles.hourTemperature,
                                        index === 0 &&
                                        styles.hourTemperatureActive,
                                    ]}
                                >
                                    {hour.temperature2m ??
                                        '--'}
                                    °
                                </Text>

                                <Text
                                    style={
                                        styles.hourRain
                                    }
                                >
                                    {hour.precipitationProbability ??
                                        0}
                                    % rain
                                </Text>
                            </View>
                        ),
                    )}
                </ScrollView>

                {/* 7 DAY OUTLOOK */}

                <SectionTitle
                    title="7-day outlook"
                    subtitle="Plan ahead with the weekly forecast"
                />

                <View
                    style={
                        styles.forecastCard
                    }
                >
                    {dailyWeather
                        .slice(0, 7)
                        .map(
                            (day, index) => (
                                <View
                                    key={`${day.date}-${index}`}
                                    style={
                                        styles.forecastRow
                                    }
                                >
                                    <View
                                        style={
                                            styles.forecastDay
                                        }
                                    >
                                        <Text
                                            style={
                                                styles.forecastDayName
                                            }
                                        >
                                            {formatDay(
                                                day.date,
                                                index,
                                            )}
                                        </Text>

                                        <Text
                                            style={
                                                styles.forecastDate
                                            }
                                        >
                                            {day.date
                                                ? day.date.slice(
                                                    5,
                                                )
                                                : '--'}
                                        </Text>
                                    </View>

                                    <Text
                                        style={
                                            styles.forecastIcon
                                        }
                                    >
                                        {weatherSymbol(
                                            day.weatherCode,
                                        )}
                                    </Text>

                                    <View
                                        style={
                                            styles.forecastRain
                                        }
                                    >
                                        <Text
                                            style={
                                                styles.forecastRainText
                                            }
                                        >
                                            {day.precipitationProbabilityMax ??
                                                0}
                                            %
                                        </Text>
                                    </View>

                                    <View
                                        style={
                                            styles.forecastTemps
                                        }
                                    >
                                        <Text
                                            style={
                                                styles.forecastHigh
                                            }
                                        >
                                            {day.temperature2mMax ??
                                                '--'}
                                            °
                                        </Text>

                                        <Text
                                            style={
                                                styles.forecastLow
                                            }
                                        >
                                            {day.temperature2mMin ??
                                                '--'}
                                            °
                                        </Text>
                                    </View>
                                </View>
                            ),
                        )}
                </View>

                {/* SUNRISE / SUNSET */}
                <View style={styles.sunCard}>
                    <View style={styles.sunItem}>
                        <View style={styles.sunVisual}>
                            <Text style={styles.sunEmoji}>🌅</Text>
                        </View>

                        <View>
                            <Text style={styles.sunLabel}>
                                Sunrise
                            </Text>

                            <Text style={styles.sunValue}>
                                {formatHour(today?.sunrise)}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.sunDivider} />

                    <View style={styles.sunItem}>
                        <View style={styles.sunVisual}>
                            <Text style={styles.sunEmoji}>🌇</Text>
                        </View>

                        <View>
                            <Text style={styles.sunLabel}>
                                Sunset
                            </Text>

                            <Text style={styles.sunValue}>
                                {formatHour(today?.sunset)}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* WEATHER DETAILS */}

                <SectionTitle
                    title="Weather details"
                    subtitle="Additional conditions to keep in mind"
                />

                <View
                    style={
                        styles.detailsCard
                    }
                >
                    <DetailRow
                        label="Maximum wind"
                        value={`${today?.windSpeed10mMax ?? '--'} km/h`}
                    />

                    <DetailRow
                        label="Maximum gusts"
                        value={`${maxGusts} km/h`}
                    />

                    <DetailRow
                        label="Precipitation hours"
                        value={`${today?.precipitationHours ?? '--'} hrs`}
                    />

                    <DetailRow
                        label="Evapotranspiration"
                        value={`${et0} mm`}
                    />

                    <DetailRow
                        label="Rainfall"
                        value={`${today?.rainSum ?? '--'} mm`}
                        last
                    />
                </View>

                {/* MY FARM */}

                <SectionTitle
                    title="My farm"
                    subtitle="Your main farm activities"
                />

                <View
                    style={styles.farmCard}
                >
                    <FarmRow
                        icon="🌽"
                        title="Maize"
                        value="12 acres"
                        subtitle="Crop"
                    />

                    <FarmRow
                        icon="🐄"
                        title="Ankole cattle"
                        value="24 head"
                        subtitle="Livestock"
                    />

                    <FarmRow
                        icon="🐔"
                        title="Layer poultry"
                        value="180 birds"
                        subtitle="Poultry"
                        last
                    />
                </View>

                {/* QUICK ACTIONS */}

                <SectionTitle
                    title="Quick actions"
                    subtitle="Manage your farm from here"
                />

                <View
                    style={
                        styles.quickActions
                    }
                >
                    <QuickAction
                        icon="＋"
                        title="Add record"
                        subtitle="Farm activity"
                    />

                    <QuickAction
                        icon="▣"
                        title="Farm logs"
                        subtitle="View records"
                    />

                    <QuickAction
                        icon="◉"
                        title="My farm"
                        subtitle="Farm details"
                    />

                    <QuickAction
                        icon="↻"
                        title="Refresh"
                        subtitle="Weather data"
                        onPress={loadWeather}
                    />
                </View>

                <View
                    style={styles.bottomSpace}
                />
            </ScrollView>
        </SafeAreaView>
    );
};

// ==================================================
// SECTION TITLE
// ==================================================

const SectionTitle = ({
    title,
    subtitle,
}: {
    title: string;
    subtitle: string;
}) => (
    <View
        style={styles.sectionHeader}
    >
        <Text
            style={styles.sectionTitle}
        >
            {title}
        </Text>

        <Text
            style={
                styles.sectionSubtitle
            }
        >
            {subtitle}
        </Text>
    </View>
);

// ==================================================
// WEATHER METRIC
// ==================================================

const WeatherMetric = ({
    label,
    value,
    secondary,
}: {
    label: string;
    value: string;
    secondary?: string;
}) => (
    <View
        style={styles.weatherMetric}
    >
        <Text
            style={
                styles.weatherMetricLabel
            }
        >
            {label}
        </Text>

        <Text
            style={
                styles.weatherMetricValue
            }
        >
            {value}
        </Text>

        {secondary ? (
            <Text
                style={
                    styles.weatherMetricSecondary
                }
            >
                {secondary}
            </Text>
        ) : null}
    </View>
);

// ==================================================
// WEATHER STAT
// ==================================================

const WeatherStat = ({
    label,
    value,
    icon,
}: {
    label: string;
    value: string;
    icon: string;
}) => (
    <View
        style={styles.statCard}
    >
        <View
            style={styles.statTop}
        >
            <Text
                style={styles.statIcon}
            >
                {icon}
            </Text>

            <Text
                style={styles.statLabel}
            >
                {label}
            </Text>
        </View>

        <Text
            style={styles.statValue}
        >
            {value}
        </Text>
    </View>
);

// ==================================================
// DETAIL ROW
// ==================================================

const DetailRow = ({
    label,
    value,
    last = false,
}: {
    label: string;
    value: string;
    last?: boolean;
}) => (
    <View
        style={[
            styles.detailRow,
            last &&
            styles.detailRowLast,
        ]}
    >
        <Text
            style={styles.detailLabel}
        >
            {label}
        </Text>

        <Text
            style={styles.detailValue}
        >
            {value}
        </Text>
    </View>
);

// ==================================================
// FARM ROW
// ==================================================

const FarmRow = ({
    icon,
    title,
    value,
    subtitle,
    last = false,
}: {
    icon: string;
    title: string;
    value: string;
    subtitle: string;
    last?: boolean;
}) => (
    <View
        style={[
            styles.farmRow,
            last &&
            styles.farmRowLast,
        ]}
    >
        <View
            style={styles.farmIcon}
        >
            <Text
                style={
                    styles.farmIconText
                }
            >
                {icon}
            </Text>
        </View>

        <View
            style={styles.farmInfo}
        >
            <Text
                style={styles.farmTitle}
            >
                {title}
            </Text>

            <Text
                style={
                    styles.farmSubtitle
                }
            >
                {subtitle}
            </Text>
        </View>

        <Text
            style={styles.farmValue}
        >
            {value}
        </Text>
    </View>
);

// ==================================================
// QUICK ACTION
// ==================================================

const QuickAction = ({
    icon,
    title,
    subtitle,
    onPress,
}: {
    icon: string;
    title: string;
    subtitle: string;
    onPress?: () => void;
}) => (
    <Pressable
        onPress={onPress}
        style={({ pressed }) => [
            styles.quickAction,
            pressed &&
            styles.quickActionPressed,
        ]}
    >
        <View
            style={
                styles.quickActionIcon
            }
        >
            <Text
                style={
                    styles.quickActionIconText
                }
            >
                {icon}
            </Text>
        </View>

        <Text
            style={
                styles.quickActionTitle
            }
        >
            {title}
        </Text>

        <Text
            style={
                styles.quickActionSubtitle
            }
        >
            {subtitle}
        </Text>
    </Pressable>
);

// ==================================================
// STYLES
// ==================================================

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor:
            colors.background,
    },

    scrollContent: {
        paddingHorizontal: 18,
        paddingTop: 12,
        paddingBottom: 30,
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent:
            'space-between',
        marginBottom: 22,
    },

    brand: {
        color: colors.primary,
        fontSize: 19,
        fontWeight: '900',
        letterSpacing: 1.1,
    },

    brandSubtitle: {
        color: colors.secondaryText,
        fontSize: 12,
        marginTop: 3,
    },

    profileCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor:
            colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },

    profileInitial: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '800',
    },

    greetingSection: {
        marginBottom: 18,
    },

    greeting: {
        color: colors.text,
        fontSize: 28,
        fontWeight: '800',
        letterSpacing: -0.5,
    },

    greetingSubtext: {
        color: colors.secondaryText,
        fontSize: 14,
        lineHeight: 21,
        marginTop: 6,
    },

    weatherHero: {
        backgroundColor:
            colors.primary,
        borderRadius: 24,
        padding: 20,
        marginBottom: 26,
        shadowColor: colors.shadow,
        shadowOffset: {
            width: 0,
            height: 8,
        },
        shadowOpacity: 0.15,
        shadowRadius: 18,
        elevation: 7,
    },

    weatherHeroTop: {
        flexDirection: 'row',
        justifyContent:
            'space-between',
        alignItems: 'flex-start',
    },

    weatherEyebrow: {
        color: '#A9C8B6',
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.4,
    },

    weatherLocation: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
        marginTop: 4,
    },

    liveBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor:
            'rgba(255,255,255,0.12)',
        paddingHorizontal: 9,
        paddingVertical: 6,
        borderRadius: 20,
    },

    liveDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor:
            '#8EE0A7',
        marginRight: 5,
    },

    liveText: {
        color: '#D8F2E0',
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.8,
    },

    heroMain: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 22,
    },

    weatherSymbol: {
        fontSize: 58,
        marginRight: 16,
    },

    temperatureBlock: {
        flex: 1,
    },

    temperatureRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
    },

    temperature: {
        color: '#FFFFFF',
        fontSize: 56,
        fontWeight: '300',
        letterSpacing: -2,
    },

    degree: {
        color: '#C9DED1',
        fontSize: 22,
        fontWeight: '600',
        marginTop: 10,
        marginLeft: 3,
    },

    condition: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '700',
        marginTop: -2,
    },

    feelsLike: {
        color: '#B8CFC2',
        fontSize: 12,
        marginTop: 5,
    },

    heroDivider: {
        height: 1,
        backgroundColor:
            'rgba(255,255,255,0.13)',
        marginVertical: 18,
    },

    heroMetrics: {
        flexDirection: 'row',
    },

    weatherMetric: {
        flex: 1,
    },

    weatherMetricLabel: {
        color: '#9FBBAA',
        fontSize: 10,
        fontWeight: '600',
    },

    weatherMetricValue: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
        marginTop: 4,
    },

    weatherMetricSecondary: {
        color: '#A9C8B6',
        fontSize: 10,
        marginTop: 2,
    },

    updatedText: {
        color: '#8FAA9B',
        fontSize: 10,
        marginTop: 18,
    },

    offlineNotice: {
        color: '#D5E5DB',
        fontSize: 10,
        lineHeight: 15,
        marginTop: 8,
    },

    weatherLoading: {
        minHeight: 220,
        alignItems: 'center',
        justifyContent: 'center',
    },

    weatherLoadingText: {
        color: '#C8DED1',
        fontSize: 13,
        marginTop: 12,
    },

    weatherError: {
        minHeight: 190,
        justifyContent: 'center',
    },

    weatherErrorTitle: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '800',
    },

    weatherErrorText: {
        color: '#BFD4C8',
        fontSize: 13,
        lineHeight: 20,
        marginTop: 6,
    },

    retryButton: {
        alignSelf: 'flex-start',
        backgroundColor:
            '#FFFFFF',
        paddingHorizontal: 18,
        paddingVertical: 9,
        borderRadius: 12,
        marginTop: 15,
    },

    retryText: {
        color: colors.primary,
        fontWeight: '800',
        fontSize: 12,
    },

    sectionHeader: {
        marginBottom: 13,
    },

    sectionTitle: {
        color: colors.text,
        fontSize: 20,
        fontWeight: '800',
        letterSpacing: -0.2,
    },

    sectionSubtitle: {
        color: colors.secondaryText,
        fontSize: 12,
        marginTop: 3,
    },

    statsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent:
            'space-between',
        marginBottom: 24,
    },

    statCard: {
        width: '48.3%',
        backgroundColor:
            colors.surface,
        borderRadius: 17,
        padding: 16,
        marginBottom: 10,
        borderWidth: 1,
        borderColor:
            colors.border,
    },

    statTop: {
        flexDirection: 'row',
        alignItems: 'center',
    },

    statIcon: {
        color: colors.primaryLight,
        fontSize: 16,
        fontWeight: '800',
        marginRight: 7,
    },

    statLabel: {
        color: colors.secondaryText,
        fontSize: 11,
        fontWeight: '600',
    },

    statValue: {
        color: colors.text,
        fontSize: 22,
        fontWeight: '800',
        marginTop: 11,
    },

    guideCard: {
        flexDirection: 'row',
        backgroundColor:
            colors.primarySoft,
        borderRadius: 19,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor:
            '#D7E9DC',
    },

    guideRain: {
        backgroundColor:
            colors.rainSoft,
        borderColor:
            '#D4E4F0',
    },

    guideWind: {
        backgroundColor:
            colors.warningSoft,
        borderColor:
            '#F2E2B8',
    },

    guideWater: {
        backgroundColor:
            colors.blueSoft,
        borderColor:
            '#D8E4F0',
    },

    guideIcon: {
        width: 42,
        height: 42,
        borderRadius: 13,
        backgroundColor:
            '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 13,
    },

    guideIconText: {
        color: colors.primary,
        fontSize: 20,
        fontWeight: '700',
    },

    guideContent: {
        flex: 1,
    },

    guideLabel: {
        color: colors.primaryLight,
        fontSize: 9,
        fontWeight: '900',
        letterSpacing: 1,
    },

    guideTitle: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '800',
        marginTop: 4,
    },

    guideDescription: {
        color: colors.secondaryText,
        fontSize: 12,
        lineHeight: 18,
        marginTop: 5,
    },

    planningCard: {
        backgroundColor:
            colors.surface,
        borderRadius: 19,
        padding: 17,
        marginBottom: 27,
        borderWidth: 1,
        borderColor:
            colors.border,
    },

    planningHeader: {
        flexDirection: 'row',
        justifyContent:
            'space-between',
        alignItems: 'center',
    },

    sectionCardTitle: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '800',
    },

    planningIcon: {
        color: colors.primaryLight,
        fontSize: 22,
    },

    planningText: {
        color: colors.secondaryText,
        fontSize: 12,
        lineHeight: 19,
        marginTop: 9,
    },

    hourlyScroll: {
        paddingBottom: 4,
        paddingRight: 4,
        marginBottom: 27,
    },

    hourCard: {
        width: 92,
        backgroundColor:
            colors.surface,
        borderRadius: 17,
        paddingVertical: 14,
        alignItems: 'center',
        marginRight: 10,
        borderWidth: 1,
        borderColor:
            colors.border,
    },

    hourCardActive: {
        backgroundColor:
            colors.primary,
        borderColor:
            colors.primary,
    },

    hourTime: {
        color: colors.secondaryText,
        fontSize: 11,
        fontWeight: '700',
    },

    hourTimeActive: {
        color: '#B9D7C5',
    },

    hourIcon: {
        fontSize: 25,
        marginVertical: 9,
    },

    hourTemperature: {
        color: colors.text,
        fontSize: 18,
        fontWeight: '800',
    },

    hourTemperatureActive: {
        color: '#FFFFFF',
    },

    hourRain: {
        color: colors.rain,
        fontSize: 9,
        fontWeight: '700',
        marginTop: 5,
    },

    forecastCard: {
        backgroundColor:
            colors.surface,
        borderRadius: 20,
        paddingHorizontal: 15,
        paddingVertical: 5,
        marginBottom: 18,
        borderWidth: 1,
        borderColor:
            colors.border,
    },

    forecastRow: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 58,
        borderBottomWidth: 1,
        borderBottomColor:
            '#EDF1ED',
    },

    forecastDay: {
        width: 67,
    },

    forecastDayName: {
        color: colors.text,
        fontSize: 12,
        fontWeight: '800',
    },

    forecastDate: {
        color: colors.mutedText,
        fontSize: 9,
        marginTop: 2,
    },

    forecastIcon: {
        fontSize: 22,
        width: 45,
        textAlign: 'center',
    },

    forecastRain: {
        flex: 1,
        alignItems: 'center',
    },

    forecastRainText: {
        color: colors.rain,
        fontSize: 11,
        fontWeight: '700',
    },

    forecastTemps: {
        width: 66,
        flexDirection: 'row',
        justifyContent:
            'flex-end',
        alignItems: 'center',
    },

    forecastHigh: {
        color: colors.text,
        fontSize: 13,
        fontWeight: '800',
    },

    forecastLow: {
        color: colors.mutedText,
        fontSize: 13,
        marginLeft: 9,
    },

    sunItem: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },

    sunIcon: {
        color: '#A9D2B7',
        fontSize: 22,
        marginRight: 11,
    },

    sunLabel: {
        color: '#A9C8B6',
        fontSize: 10,
        fontWeight: '600',
    },

    sunValue: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '800',
        marginTop: 3,
    },

    sunDivider: {
        width: 1,
        height: 34,
        backgroundColor:
            'rgba(255,255,255,0.15)',
        marginHorizontal: 12,
    },

    detailsCard: {
        backgroundColor:
            colors.surface,
        borderRadius: 19,
        paddingHorizontal: 17,
        marginBottom: 27,
        borderWidth: 1,
        borderColor:
            colors.border,
    },

    detailRow: {
        flexDirection: 'row',
        justifyContent:
            'space-between',
        alignItems: 'center',
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderBottomColor:
            '#EDF1ED',
    },

    detailRowLast: {
        borderBottomWidth: 0,
    },

    detailLabel: {
        color: colors.secondaryText,
        fontSize: 12,
    },

    detailValue: {
        color: colors.text,
        fontSize: 13,
        fontWeight: '800',
    },

    farmCard: {
        backgroundColor:
            colors.surface,
        borderRadius: 20,
        paddingHorizontal: 15,
        marginBottom: 27,
        borderWidth: 1,
        borderColor:
            colors.border,
    },

    farmRow: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 74,
        borderBottomWidth: 1,
        borderBottomColor:
            '#EDF1ED',
    },

    farmRowLast: {
        borderBottomWidth: 0,
    },

    farmIcon: {
        width: 43,
        height: 43,
        borderRadius: 14,
        backgroundColor:
            colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },

    farmIconText: {
        fontSize: 20,
    },

    farmInfo: {
        flex: 1,
    },

    farmTitle: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '800',
    },

    farmSubtitle: {
        color: colors.mutedText,
        fontSize: 10,
        marginTop: 3,
    },

    farmValue: {
        color: colors.primary,
        fontSize: 13,
        fontWeight: '800',
    },

    quickActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent:
            'space-between',
    },

    quickAction: {
        width: '48.3%',
        backgroundColor:
            colors.surface,
        borderRadius: 18,
        padding: 15,
        marginBottom: 10,
        borderWidth: 1,
        borderColor:
            colors.border,
    },

    quickActionPressed: {
        opacity: 0.7,
        transform: [
            {
                scale: 0.98,
            },
        ],
    },

    quickActionIcon: {
        width: 37,
        height: 37,
        borderRadius: 12,
        backgroundColor:
            colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 11,
    },

    quickActionIconText: {
        color: colors.primary,
        fontSize: 19,
        fontWeight: '800',
    },

    quickActionTitle: {
        color: colors.text,
        fontSize: 13,
        fontWeight: '800',
    },

    quickActionSubtitle: {
        color: colors.mutedText,
        fontSize: 10,
        marginTop: 3,
    },

    bottomSpace: {
        height: 35,
    },

    sunCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.primary,
        borderRadius: 19,
        paddingVertical: 17,
        paddingHorizontal: 16,
        marginBottom: 27,
    },


    sunVisual: {
        width: 48,
        height: 48,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 11,
    },

    sunEmoji: {
        fontSize: 27,
    },

});

export default HomeScreen;