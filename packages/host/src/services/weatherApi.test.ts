import {getWeather} from './weatherApi';

const fetchMock = jest.fn();

describe('weather API', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it('uses the backend weather response when available', async () => {
    const weather = {
      success: true,
      message: 'Weather retrieved successfully.',
      data: {
        source: 'database',
        current: {temperature: 22},
      },
    };
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => weather,
    });

    await expect(getWeather(1.37, 32.3)).resolves.toEqual(weather);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('/api/weather?latitude=1.37');
  });

  it('falls back to Open-Meteo when the backend returns an error', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({
          success: false,
          message: 'Unable to retrieve weather.',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          latitude: 1.37,
          longitude: 32.3,
          timezone: 'Africa/Kampala',
          current: {
            time: '2026-10-14T21:00',
            temperature_2m: 22.4,
            relative_humidity_2m: 80,
            apparent_temperature: 24.4,
          },
          hourly: {
            time: ['2026-10-14T21:00'],
            temperature_2m: [22.4],
          },
          daily: {
            time: ['2026-10-14'],
            temperature_2m_max: [25],
          },
        }),
      });

    const weather = await getWeather(1.37, 32.3);
    const directUrl = new URL(fetchMock.mock.calls[1][0]);

    expect(weather.data.source).toBe('open-meteo-direct');
    expect(weather.data.current).toEqual(
      expect.objectContaining({
        temperature: 22.4,
        humidity: 80,
        feelsLike: 24.4,
      }),
    );
    expect(weather.data.hourly?.[0].temperature).toBe(22.4);
    expect(weather.data.daily?.[0].temperature2mMax).toBe(25);
    expect(directUrl.origin).toBe('https://api.open-meteo.com');
    expect(directUrl.searchParams.get('latitude')).toBe('1.37');
    expect(directUrl.searchParams.get('longitude')).toBe('32.3');
  });

  it('reports when both the backend and Open-Meteo fail', async () => {
    fetchMock
      .mockRejectedValueOnce(new Error('Backend is unreachable'))
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({}),
      });

    await expect(getWeather(1.37, 32.3)).rejects.toThrow(
      'Weather is temporarily unavailable from both the app server and Open-Meteo.',
    );
  });

  it('rejects invalid coordinates without making a request', async () => {
    await expect(getWeather(91, 32.3)).rejects.toThrow(
      'Weather coordinates must be valid latitude and longitude.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
