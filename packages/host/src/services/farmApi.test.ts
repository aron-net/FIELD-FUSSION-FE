import {
  createFarm,
  deleteFarm,
  getFarm,
  getFarms,
  parseFarmCoordinates,
  searchFarmPlaces,
  updateFarm,
} from './farmApi';

jest.mock('auth/src/services/AuthService', () => ({
  __esModule: true,
  default: {
    shared: {
      getCredentials: jest.fn(async () => 'test-token'),
    },
  },
}));

const fetchMock = jest.fn();

describe('farm API location helpers', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it('parses valid latitude, longitude input without geocoding', () => {
    expect(parseFarmCoordinates(' 2.2499, 32.8998 ')).toEqual({
      name: 'Coordinates 2.24990, 32.89980',
      latitude: 2.2499,
      longitude: 32.8998,
    });
    expect(parseFarmCoordinates('Lira, Uganda')).toBeNull();
    expect(() => parseFarmCoordinates('91, 32')).toThrow(
      'Enter coordinates as latitude, longitude within valid ranges.',
    );
    expect(() => parseFarmCoordinates('6.1, -75.9')).toThrow(
      'Farm locations must be within Uganda.',
    );
  });

  it('requests English suggestions limited to Uganda', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => [
        {display_name: 'Lira, Uganda', lat: '2.2499', lon: '32.8998'},
        {display_name: 'Lira, Colombia', lat: '6.1', lon: '-75.9'},
      ],
    });

    const results = await searchFarmPlaces('Lira');
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      name: 'Lira, Uganda',
      latitude: 2.2499,
      longitude: 32.8998,
    });
    expect(url).toContain('q=Lira');
    expect(url).toContain('limit=5');
    expect(url).toContain('countrycodes=ug');
    expect(options.headers).toEqual(
      expect.objectContaining({'Accept-Language': 'en'}),
    );
  });

  it('loads a full farm by id from the backend response envelope', async () => {
    const farm = {
      _id: 'farm-1',
      name: 'North Field',
      description: 'Main maize plot',
      center: {latitude: 2.25, longitude: 32.9},
      boundary: {type: 'Polygon', coordinates: [[[32.9, 2.25]]]},
      area: {
        value: 2,
        unit: 'acres',
        acres: 2,
        hectares: 0.81,
        squareMeters: 8093.7,
      },
      address: 'Lira',
      image: {url: 'https://example.com/farm.jpg', publicId: 'farm-image'},
      isActive: true,
      createdAt: '2026-10-20T10:00:00.000Z',
      updatedAt: '2026-10-21T10:00:00.000Z',
      __v: 0,
    };
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: 'Farm retrieved successfully.',
        data: farm,
      }),
    });

    await expect(getFarm('farm-1')).resolves.toEqual(farm);

    expect(fetchMock.mock.calls[0][0]).toContain('/farms/farm-1');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
    expect(fetchMock.mock.calls[0][1].headers).toEqual(
      expect.objectContaining({
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      }),
    );
  });

  it('loads the complete farm list from the data envelope', async () => {
    const farms = [
      {
        _id: 'farm-1',
        name: 'North Field',
        createdAt: '',
        updatedAt: '',
      },
    ];
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: 'Farms retrieved successfully.',
        data: farms,
      }),
    });

    await expect(getFarms()).resolves.toEqual(farms);
    expect(fetchMock.mock.calls[0][0]).toContain('/farms');
  });

  it('returns no suggestions for an empty geocoding result', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => [],
    });

    await expect(searchFarmPlaces('no matching place')).resolves.toEqual([]);
  });

  it('reports when place search is unavailable', async () => {
    fetchMock.mockResolvedValue({ok: false, status: 429});

    await expect(searchFarmPlaces('Lira')).rejects.toThrow(
      'Place search is temporarily unavailable. Try again.',
    );
  });

  it('sends closed GeoJSON coordinates in longitude, latitude order', async () => {
    const savedFarm = {
      _id: 'farm-1',
      name: 'North Field',
      boundary: [
        {latitude: 2.2499, longitude: 32.8998},
        {latitude: 2.25, longitude: 32.9},
        {latitude: 2.251, longitude: 32.899},
      ],
      createdAt: '',
      updatedAt: '',
    };
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => savedFarm,
    });

    await createFarm({
      name: 'North Field',
      boundary: savedFarm.boundary,
      center: {latitude: 2.2503, longitude: 32.8996},
      address: 'Lira',
    });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(options.body));
    expect(url).toBe('https://field-fussion-be.onrender.com/api/farms');
    expect(options.method).toBe('POST');
    expect(options.headers).toEqual(
      expect.objectContaining({
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      }),
    );
    expect(body).toEqual({
      name: 'North Field',
      center: {latitude: 2.2503, longitude: 32.8996},
      boundary: {
        type: 'Polygon',
        coordinates: [
          [
            [32.8998, 2.2499],
            [32.9, 2.25],
            [32.899, 2.251],
            [32.8998, 2.2499],
          ],
        ],
      },
      address: 'Lira',
    });
  });

  it('supports polygons with more than four points', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        _id: 'farm-large',
        name: 'North Field',
        boundary: {type: 'Polygon', coordinates: []},
        center: {latitude: 2.2505, longitude: 32.8995},
        area: {value: 2, unit: 'acres'},
        createdAt: '',
        updatedAt: '',
      }),
    });

    await createFarm({
      name: 'North Field',
      boundary: [
        {latitude: 2.2499, longitude: 32.8998},
        {latitude: 2.25, longitude: 32.9},
        {latitude: 2.2505, longitude: 32.9001},
        {latitude: 2.251, longitude: 32.899},
        {latitude: 2.2502, longitude: 32.8989},
      ],
      center: {latitude: 2.2505, longitude: 32.8995},
    });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://field-fussion-be.onrender.com/api/farms');
    expect(
      JSON.parse(String(options.body)).boundary.coordinates[0],
    ).toHaveLength(6);
  });

  it('validates boundary, farm name, and farm location before submitting', async () => {
    await expect(
      createFarm({
        name: 'North Field',
        boundary: [],
        center: {latitude: 2.25, longitude: 32.9},
      }),
    ).rejects.toThrow('Farm boundaries must be valid and stay within Uganda.');
    await expect(
      createFarm({
        name: 'A',
        boundary: [
          {latitude: 2.2499, longitude: 32.8998},
          {latitude: 2.25, longitude: 32.9},
          {latitude: 2.251, longitude: 32.899},
        ],
        center: {latitude: 2.25, longitude: 32.9},
      }),
    ).rejects.toThrow('Enter a farm name between 2 and 100 characters.');
    await expect(
      createFarm({
        name: 'Kitchen Garden',
        boundary: [
          {latitude: 2.2499, longitude: 32.8998},
          {latitude: 2.25, longitude: 32.9},
          {latitude: 2.251, longitude: 32.899},
        ],
        center: {latitude: 6.1, longitude: -75.9},
      }),
    ).rejects.toThrow('Farm location must be within Uganda.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces farm API errors', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({message: 'A farm with this name already exists'}),
    });

    await expect(
      createFarm({
        name: 'North Field',
        boundary: [
          {latitude: 2.2499, longitude: 32.8998},
          {latitude: 2.25, longitude: 32.9},
          {latitude: 2.251, longitude: 32.899},
        ],
        center: {latitude: 2.25, longitude: 32.9},
      }),
    ).rejects.toThrow('A farm with this name already exists');
  });

  it('does not submit farm boundaries outside Uganda', async () => {
    await expect(
      createFarm({
        name: 'Outside Uganda',
        boundary: [
          {latitude: 6.1, longitude: -75.9},
          {latitude: 6.2, longitude: -75.8},
          {latitude: 6.3, longitude: -75.7},
        ],
        center: {latitude: 6.2, longitude: -75.8},
      }),
    ).rejects.toThrow('Farm boundaries must be valid and stay within Uganda.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('updates an existing farm with a validated GeoJSON boundary', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          _id: 'farm-1',
          name: 'North Field',
          createdAt: '',
          updatedAt: '',
        },
      }),
    });
    const boundary = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [32.8998, 2.2499],
          [32.9, 2.25],
          [32.899, 2.251],
          [32.8998, 2.2499],
        ],
      ],
    };

    await updateFarm('farm-1', {
      name: 'North Field',
      center: {latitude: 2.2503, longitude: 32.8996},
      boundary,
      address: 'Lira',
    });

    expect(fetchMock.mock.calls[0][0]).toContain('/farms/farm-1');
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      name: 'North Field',
      center: {latitude: 2.2503, longitude: 32.8996},
      boundary,
      address: 'Lira',
    });
  });

  it('deletes a farm through the authenticated API', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: 'Farm deleted successfully.',
      }),
    });

    await expect(deleteFarm('farm-1')).resolves.toBeUndefined();

    expect(fetchMock.mock.calls[0][0]).toContain('/farms/farm-1');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeTruthy();
  });
});
