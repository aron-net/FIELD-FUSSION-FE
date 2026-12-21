import {API_BASE_URL} from './apiConfig';

const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';

const CURRENT_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'precipitation',
  'rain',
  'showers',
  'weather_code',
  'cloud_cover',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'et0_fao_evapotranspiration',
].join(',');

const HOURLY_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'rain',
  'showers',
  'weather_code',
  'cloud_cover',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'et0_fao_evapotranspiration',
].join(',');

const DAILY_FIELDS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'sunrise',
  'sunset',
  'precipitation_sum',
  'rain_sum',
  'showers_sum',
  'precipitation_hours',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'wind_direction_10m_dominant',
  'et0_fao_evapotranspiration',
].join(',');

export type WeatherCurrent = {
  time?: string;
  temperature?: number;
  apparentTemperature?: number;
  feelsLike?: number;
  humidity?: number;
  relativeHumidity?: number;
  precipitation?: number;
  precipitationProbability?: number;
  rain?: number;
  showers?: number;
  weatherCode?: number;
  cloudCover?: number;
  windSpeed?: number;
  windDirection?: number;
  windGusts?: number;
  et0?: number;
};

export type WeatherHourly = {
  time?: string;
  temperature?: number;
  temperature2m?: number;
  relativeHumidity2m?: number;
  apparentTemperature?: number;
  precipitationProbability?: number;
  precipitation?: number;
  rain?: number;
  showers?: number;
  weatherCode?: number;
  cloudCover?: number;
  windSpeed10m?: number;
  windSpeed?: number;
  windDirection10m?: number;
  windGusts10m?: number;
  windGusts?: number;
  et0FaoEvapotranspiration?: number;
};
export type WeatherDaily = {
  date?: string;
  time?: string;
  weatherCode?: number;
  temperature2mMax?: number;
  temperature2mMin?: number;
  temperatureMax?: number;
  temperatureMin?: number;
  apparentTemperatureMax?: number;
  apparentTemperatureMin?: number;
  sunrise?: string;
  sunset?: string;
  precipitationSum?: number;
  rainSum?: number;
  showersSum?: number;
  precipitationHours?: number;
  precipitationProbabilityMax?: number;
  precipitationProbability?: number;
  windSpeed10mMax?: number;
  windGusts10mMax?: number;
  windDirectionDominant?: number;
  et0FaoEvapotranspiration?: number;
  et0?: number;
  evapotranspiration?: number;
};

export type WeatherData = {
  source?: string;
  cached?: boolean;

  location?: {
    latitude?: number;
    longitude?: number;
  };

  timezone?: string;
  timezoneAbbreviation?: string;
  elevation?: number;

  current?: WeatherCurrent;
  hourly?: WeatherHourly[];
  daily?: WeatherDaily[];
};

export type WeatherResponse = {
  success: boolean;
  message: string;
  data: WeatherData;
};

type OpenMeteoResponse = {
  latitude: number;
  longitude: number;
  timezone?: string;
  timezone_abbreviation?: string;
  elevation?: number;
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    precipitation?: number;
    rain?: number;
    showers?: number;
    weather_code?: number;
    cloud_cover?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    wind_gusts_10m?: number;
    et0_fao_evapotranspiration?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    relative_humidity_2m?: number[];
    apparent_temperature?: number[];
    precipitation_probability?: number[];
    precipitation?: number[];
    rain?: number[];
    showers?: number[];
    weather_code?: number[];
    cloud_cover?: number[];
    wind_speed_10m?: number[];
    wind_direction_10m?: number[];
    wind_gusts_10m?: number[];
    et0_fao_evapotranspiration?: number[];
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    apparent_temperature_max?: number[];
    apparent_temperature_min?: number[];
    sunrise?: string[];
    sunset?: string[];
    precipitation_sum?: number[];
    rain_sum?: number[];
    showers_sum?: number[];
    precipitation_hours?: number[];
    precipitation_probability_max?: number[];
    wind_speed_10m_max?: number[];
    wind_gusts_10m_max?: number[];
    wind_direction_10m_dominant?: number[];
    et0_fao_evapotranspiration?: number[];
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const createOpenMeteoWeatherResponse = (
  response: OpenMeteoResponse,
): WeatherResponse => {
  const current = response.current ?? {};
  const hourly = response.hourly ?? {};
  const daily = response.daily ?? {};
  const hourlyTimes = hourly.time ?? [];
  const dailyTimes = daily.time ?? [];

  return {
    success: true,
    message: 'Weather retrieved successfully.',
    data: {
      source: 'open-meteo-direct',
      cached: false,
      location: {
        latitude: response.latitude,
        longitude: response.longitude,
      },
      timezone: response.timezone,
      timezoneAbbreviation: response.timezone_abbreviation,
      elevation: response.elevation,
      current: {
        time: current.time,
        temperature: current.temperature_2m,
        apparentTemperature: current.apparent_temperature,
        feelsLike: current.apparent_temperature,
        humidity: current.relative_humidity_2m,
        relativeHumidity: current.relative_humidity_2m,
        precipitation: current.precipitation,
        rain: current.rain,
        showers: current.showers,
        weatherCode: current.weather_code,
        cloudCover: current.cloud_cover,
        windSpeed: current.wind_speed_10m,
        windDirection: current.wind_direction_10m,
        windGusts: current.wind_gusts_10m,
        et0: current.et0_fao_evapotranspiration,
      },
      hourly: hourlyTimes.map((time, index) => ({
        time,
        temperature: hourly.temperature_2m?.[index],
        temperature2m: hourly.temperature_2m?.[index],
        relativeHumidity2m: hourly.relative_humidity_2m?.[index],
        apparentTemperature: hourly.apparent_temperature?.[index],
        precipitationProbability: hourly.precipitation_probability?.[index],
        precipitation: hourly.precipitation?.[index],
        rain: hourly.rain?.[index],
        showers: hourly.showers?.[index],
        weatherCode: hourly.weather_code?.[index],
        cloudCover: hourly.cloud_cover?.[index],
        windSpeed10m: hourly.wind_speed_10m?.[index],
        windSpeed: hourly.wind_speed_10m?.[index],
        windDirection10m: hourly.wind_direction_10m?.[index],
        windGusts10m: hourly.wind_gusts_10m?.[index],
        windGusts: hourly.wind_gusts_10m?.[index],
        et0FaoEvapotranspiration: hourly.et0_fao_evapotranspiration?.[index],
      })),
      daily: dailyTimes.map((date, index) => ({
        date,
        time: date,
        weatherCode: daily.weather_code?.[index],
        temperature2mMax: daily.temperature_2m_max?.[index],
        temperature2mMin: daily.temperature_2m_min?.[index],
        temperatureMax: daily.temperature_2m_max?.[index],
        temperatureMin: daily.temperature_2m_min?.[index],
        apparentTemperatureMax: daily.apparent_temperature_max?.[index],
        apparentTemperatureMin: daily.apparent_temperature_min?.[index],
        sunrise: daily.sunrise?.[index],
        sunset: daily.sunset?.[index],
        precipitationSum: daily.precipitation_sum?.[index],
        rainSum: daily.rain_sum?.[index],
        showersSum: daily.showers_sum?.[index],
        precipitationHours: daily.precipitation_hours?.[index],
        precipitationProbabilityMax:
          daily.precipitation_probability_max?.[index],
        precipitationProbability: daily.precipitation_probability_max?.[index],
        windSpeed10mMax: daily.wind_speed_10m_max?.[index],
        windGusts10mMax: daily.wind_gusts_10m_max?.[index],
        windDirectionDominant: daily.wind_direction_10m_dominant?.[index],
        et0FaoEvapotranspiration: daily.et0_fao_evapotranspiration?.[index],
        et0: daily.et0_fao_evapotranspiration?.[index],
        evapotranspiration: daily.et0_fao_evapotranspiration?.[index],
      })),
    },
  };
};

const getWeatherDirectlyFromOpenMeteo = async (
  latitude: number,
  longitude: number,
): Promise<WeatherResponse> => {
  const url = new URL(OPEN_METEO_URL);
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('current', CURRENT_FIELDS);
  url.searchParams.set('hourly', HOURLY_FIELDS);
  url.searchParams.set('daily', DAILY_FIELDS);
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');

  const response = await fetch(url.toString());
  const json: unknown = await response.json();

  if (!response.ok) {
    throw new Error(`Open-Meteo request failed (HTTP ${response.status}).`);
  }

  if (
    !isRecord(json) ||
    typeof json.latitude !== 'number' ||
    typeof json.longitude !== 'number' ||
    !isRecord(json.current)
  ) {
    throw new Error('Open-Meteo returned an invalid weather response.');
  }

  return createOpenMeteoWeatherResponse(json as OpenMeteoResponse);
};

export const getWeather = async (
  latitude: number,
  longitude: number,
): Promise<WeatherResponse> => {
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error(
      'Weather coordinates must be valid latitude and longitude.',
    );
  }

  const url =
    `${API_BASE_URL}/weather` +
    `?latitude=${encodeURIComponent(latitude)}` +
    `&longitude=${encodeURIComponent(longitude)}`;

  try {
    const response = await fetch(url);
    const json: unknown = await response.json();

    if (!response.ok) {
      const errorMessage =
        isRecord(json) && typeof json.message === 'string'
          ? json.message
          : `Weather service failed (HTTP ${response.status}).`;
      throw new Error(errorMessage);
    }

    if (
      !isRecord(json) ||
      typeof json.success !== 'boolean' ||
      typeof json.message !== 'string' ||
      !isRecord(json.data)
    ) {
      throw new Error('Weather service returned an invalid response.');
    }

    if (!json.success) {
      throw new Error(json.message || 'Unable to retrieve weather.');
    }

    return json as WeatherResponse;
  } catch (backendError) {
    console.warn(
      '[Weather API] Backend request failed; trying Open-Meteo directly.',
      backendError,
    );

    try {
      return await getWeatherDirectlyFromOpenMeteo(latitude, longitude);
    } catch (providerError) {
      console.error('[Weather API] Direct Open-Meteo fallback failed.', {
        backendError,
        providerError,
      });

      throw new Error(
        'Weather is temporarily unavailable from both the app server and Open-Meteo.',
      );
    }
  }
};
