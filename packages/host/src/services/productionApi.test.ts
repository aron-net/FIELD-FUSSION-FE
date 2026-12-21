import AuthService from 'auth/src/services/AuthService';
import {
  createActivity,
  createCrop,
  createHarvest,
  getActivities,
  getCrops,
  getHarvests,
} from './productionApi';

jest.mock('auth/src/services/AuthService', () => ({
  __esModule: true,
  default: {
    shared: {
      getCredentials: jest.fn(async () => 'test-token'),
    },
  },
}));

jest.mock('./apiConfig', () => ({
  API_BASE_URL: 'https://example.invalid/api',
}));

const fetchMock = jest.fn();
const getCredentials = jest.mocked(AuthService.shared.getCredentials);
const successResponse = (data: unknown) => ({
  ok: true,
  status: 200,
  json: async () => ({success: true, data}),
});

describe('production API', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    getCredentials.mockResolvedValue('test-token');
    global.fetch = fetchMock;
  });

  it('uses the existing authenticated list and create contracts', async () => {
    fetchMock.mockResolvedValue(successResponse([]));

    await getCrops('farm/one');
    await createCrop({
      farmId: 'farm-1',
      cropType: 'Maize',
      plantedDate: '2026-12-01',
      areaAcres: 2,
    });
    await getActivities('farm-1');
    await createActivity({
      farmId: 'farm-1',
      type: 'Planting',
      title: 'Plant maize',
      date: '2026-12-01',
    });
    await getHarvests('farm-1');
    await createHarvest({
      farmId: 'farm-1',
      cropId: 'crop-1',
      harvestDate: '2026-12-14',
      quantity: 2,
      unit: 'Sacks',
      totalWeightKg: 90,
    });

    expect(
      fetchMock.mock.calls.map(([url, options]) => [url, options.method]),
    ).toEqual([
      ['https://example.invalid/api/crops?farmId=farm%2Fone', 'GET'],
      ['https://example.invalid/api/crops', 'POST'],
      ['https://example.invalid/api/activities?farmId=farm-1', 'GET'],
      ['https://example.invalid/api/activities', 'POST'],
      ['https://example.invalid/api/harvests?farmId=farm-1', 'GET'],
      ['https://example.invalid/api/harvests', 'POST'],
    ]);

    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      farmId: 'farm-1',
      cropType: 'Maize',
      plantedDate: '2026-12-01',
      areaAcres: 2,
    });
    expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toEqual({
      farmId: 'farm-1',
      type: 'Planting',
      title: 'Plant maize',
      date: '2026-12-01',
    });
    expect(JSON.parse(fetchMock.mock.calls[5][1].body)).toEqual({
      farmId: 'farm-1',
      cropId: 'crop-1',
      harvestDate: '2026-12-14',
      quantity: 2,
      unit: 'Sacks',
      totalWeightKg: 90,
    });
    for (const [, options] of fetchMock.mock.calls) {
      expect(options.headers).toEqual(
        expect.objectContaining({
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        }),
      );
    }
  });

  it('surfaces backend errors and avoids requests without credentials', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({success: false, message: 'Session expired.'}),
    });
    await expect(getCrops()).rejects.toThrow('Session expired.');

    fetchMock.mockReset();
    getCredentials.mockResolvedValue(null);
    await expect(getHarvests()).rejects.toThrow(
      'Authentication required. Please sign in again.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
