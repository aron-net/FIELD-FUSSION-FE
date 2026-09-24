const API_BASE_URL = 'http://10.0.2.2:5000/api';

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

export const getWeather = async (
    latitude: number,
    longitude: number,
): Promise<WeatherResponse> => {
    const url =
        `${API_BASE_URL}/weather` +
        `?latitude=${encodeURIComponent(latitude)}` +
        `&longitude=${encodeURIComponent(longitude)}`;

    const response = await fetch(url);

    const json: unknown = await response.json();

    if (!response.ok) {
        const errorMessage =
            typeof json === 'object' &&
            json !== null &&
            'message' in json &&
            typeof json.message === 'string'
                ? json.message
                : 'Unable to retrieve weather.';

        throw new Error(errorMessage);
    }

    if (
        typeof json !== 'object' ||
        json === null ||
        !('success' in json) ||
        !('message' in json) ||
        !('data' in json)
    ) {
        throw new Error(
            'Invalid weather response from server.',
        );
    }

    const weatherResponse = json as WeatherResponse;

    if (!weatherResponse.success) {
        throw new Error(
            weatherResponse.message ||
                'Unable to retrieve weather.',
        );
    }

    return weatherResponse;
};
