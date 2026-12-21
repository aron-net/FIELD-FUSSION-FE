import {
  askFarmAssistant,
  assessFarmImage,
  buildWeatherContext,
  getDailyFarmAdvice,
  getSoilProfile,
} from './aiApi';

jest.mock('auth/src/services/AuthService', () => ({
  __esModule: true,
  default: {
    shared: {
      getCredentials: jest.fn(async () => 'test-token'),
    },
  },
}));

const fetchMock = jest.fn();

describe('AI assistant API', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it('requests a soil estimate for the saved farm location', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          texture: 'Clay loam',
          sandPercent: 38.3,
          siltPercent: 24.1,
          clayPercent: 37.6,
          pH: 6.1,
          depth: '0-5 cm',
          source: 'ISRIC SoilGrids',
          cached: false,
          caution: 'Regional estimate.',
        },
      }),
    });

    await expect(
      getSoilProfile({latitude: 2.25, longitude: 32.9}),
    ).resolves.toMatchObject({texture: 'Clay loam', pH: 6.1});
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/ai/soil?latitude=2.25&longitude=32.9');
    expect(options.headers).toEqual(
      expect.objectContaining({
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      }),
    );
  });

  it('sends farm, soil, and weather context for daily recommendations', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {advice: 'Check drainage today.', model: 'gemini-2.5-flash'},
      }),
    });

    const context = {
      farm: {name: 'North Field', district: 'Lira'},
      soil: {
        texture: 'Clay loam',
        sandPercent: 38.3,
        siltPercent: 24.1,
        clayPercent: 37.6,
        pH: 6.1,
        depth: '0-5 cm',
        source: 'ISRIC SoilGrids',
        cached: false,
        caution: 'Estimate only.',
      },
      weather: {temperature: 27, precipitationProbability: 75},
    };
    await expect(getDailyFarmAdvice(context, 'lg')).resolves.toMatchObject({
      advice: 'Check drainage today.',
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      context,
      language: 'lg',
    });
  });

  it('sends recent chat history and photo diagnosis to their dedicated routes', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {reply: 'Ask an extension worker.', model: 'gemini-2.5-flash'},
      }),
    });
    await askFarmAssistant({
      message: 'What should I check?',
      history: [{role: 'user', text: 'My leaves look pale.'}],
      context: {farm: {name: 'North Field'}},
      language: 'lg',
    });
    expect(fetchMock.mock.calls[0][0]).toContain('/ai/chat');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).history).toEqual(
      [{role: 'user', text: 'My leaves look pale.'}],
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).language).toBe(
      'lg',
    );

    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          assessment: 'Possible leaf damage; confirm locally.',
          model: 'gemini-2.5-flash',
        },
      }),
    });
    await assessFarmImage({
      imageBase64: 'image-data',
      mimeType: 'image/jpeg',
      subject: 'crop',
      note: 'Yellow spots',
      context: {},
      language: 'lg',
    });
    expect(fetchMock.mock.calls[1][0]).toContain('/ai/diagnose');
    expect(
      JSON.parse(String(fetchMock.mock.calls[1][1].body)).imageBase64,
    ).toBe('image-data');
  });

  it('uses actual weather observations to construct advice context', () => {
    expect(
      buildWeatherContext(
        {temperature: 25, humidity: 80, windSpeed: 10},
        {
          precipitationProbabilityMax: 70,
          precipitationSum: 12,
          temperature2mMax: 29,
          temperature2mMin: 19,
          weatherCode: 61,
        },
      ),
    ).toEqual({
      temperature: 25,
      humidity: 80,
      precipitationProbability: 70,
      precipitation: 12,
      windSpeed: 10,
      forecast: 'Weather code 61; high 29°C, low 19°C.',
    });
  });

  it('surfaces backend errors instead of returning empty advice', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({
        success: false,
        message: 'The AI assistant is not configured on the server yet.',
      }),
    });
    await expect(getDailyFarmAdvice({})).rejects.toThrow(
      'The AI assistant is not configured on the server yet.',
    );
  });

  it('aborts and reports AI requests that never respond', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(
      (_url: string, options: RequestInit) =>
        new Promise((_resolve, reject) => {
          options.signal?.addEventListener(
            'abort',
            () => reject(new Error('Aborted')),
            {once: true},
          );
        }),
    );

    try {
      const request = getDailyFarmAdvice({});
      const requestError = request.then(
        () => new Error('Expected the AI request to time out.'),
        error => error as Error,
      );
      await jest.advanceTimersByTimeAsync(45_000);
      await expect(requestError).resolves.toMatchObject({
        message:
          'The AI request timed out. Check your connection and try again.',
      });
    } finally {
      jest.useRealTimers();
    }
  });
});
