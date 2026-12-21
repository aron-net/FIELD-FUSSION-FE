import AuthService from 'auth/src/services/AuthService';
import {API_BASE_URL} from './apiConfig';
import {
  isFarmBoundaryWithinUganda,
  isValidFarmBoundary,
  isWithinUganda,
} from './farmGeometry';

export interface FarmCenter {
  latitude: number;
  longitude: number;
}

export interface FarmBoundary {
  latitude: number;
  longitude: number;
}

export interface FarmPolygonBoundary {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface Farm {
  _id: string;
  userId?: string;
  name: string;
  description?: string;
  center?: FarmCenter;
  boundary?: FarmBoundary[] | FarmPolygonBoundary;
  size?: number;
  sizeUnit?: 'acres' | 'hectares';
  area?: {
    value: number;
    unit: 'acres' | 'hectares' | 'square_meters';
    acres?: number;
    hectares?: number;
    squareMeters?: number;
  };
  address?: string;
  district?: string;
  subCounty?: string;
  village?: string;
  image?: FarmImage;
  isActive?: boolean;
  createdAt: string;
  updatedAt: string;
  __v?: number;
}

export interface FarmImage {
  url: string;
  publicId: string;
}

export interface CreateFarmInput {
  name: string;
  boundary: FarmBoundary[];
  center: FarmCenter;
  address?: string;
}

export interface FarmPlace {
  name: string;
  latitude: number;
  longitude: number;
}

const isValidCoordinate = (latitude: number, longitude: number) =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  latitude >= -90 &&
  latitude <= 90 &&
  longitude >= -180 &&
  longitude <= 180;

/**
 * Get the JWT authentication headers.
 */
const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const token = await AuthService.shared.getCredentials();

  if (!token) {
    throw new Error('Authentication required. Please sign in again.');
  }

  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
};

/**
 * Parse API response safely.
 */
const parseResponse = async <T>(response: Response): Promise<T> => {
  let body: unknown;

  try {
    body = await response.json();
  } catch {
    throw new Error(
      `Server returned an invalid response (${response.status}).`,
    );
  }

  if (!response.ok) {
    const message =
      typeof body === 'object' && body !== null && 'message' in body
        ? body.message
        : undefined;

    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string'
          ? message
          : `Request failed with status ${response.status}.`,
    );
  }

  if (typeof body === 'object' && body !== null && 'success' in body) {
    if (body.success !== true) {
      const message = 'message' in body ? body.message : undefined;
      throw new Error(
        typeof message === 'string'
          ? message
          : 'The server rejected the farm request.',
      );
    }

    if ('data' in body) {
      return body.data as T;
    }
  }

  return body as T;
};

export const parseFarmCoordinates = (query: string): FarmPlace | null => {
  const match = query
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)$/);

  if (!match) {
    return null;
  }

  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (!isValidCoordinate(latitude, longitude)) {
    throw new Error(
      'Enter coordinates as latitude, longitude within valid ranges.',
    );
  }
  if (!isWithinUganda({latitude, longitude})) {
    throw new Error('Farm locations must be within Uganda.');
  }

  return {
    name: `Coordinates ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
    latitude,
    longitude,
  };
};

export const searchFarmPlaces = async (query: string): Promise<FarmPlace[]> => {
  if (!query.trim()) {
    throw new Error('Enter a place name to search.');
  }

  const params = new URLSearchParams({
    format: 'jsonv2',
    limit: '5',
    addressdetails: '1',
    countrycodes: 'ug',
    q: query.trim(),
  });
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    {
      headers: {
        'Accept-Language': 'en',
        'User-Agent': 'EzyFarm/1.0 (farm map place search)',
      },
    },
  );

  if (!response.ok) {
    throw new Error('Place search is temporarily unavailable. Try again.');
  }

  const results: unknown = await response.json();
  if (!Array.isArray(results)) {
    throw new Error('Place search returned an invalid response.');
  }

  return results.flatMap(result => {
    if (
      typeof result !== 'object' ||
      result === null ||
      !('lat' in result) ||
      !('lon' in result) ||
      !('display_name' in result) ||
      typeof result.display_name !== 'string'
    ) {
      return [];
    }

    const latitude = Number(result.lat);
    const longitude = Number(result.lon);
    if (
      !isValidCoordinate(latitude, longitude) ||
      !isWithinUganda({latitude, longitude})
    ) {
      return [];
    }

    return [
      {
        name: result.display_name,
        latitude,
        longitude,
      },
    ];
  });
};

/**
 * Get all farms belonging to the logged-in farmer.
 *
 * GET /api/farms
 */
export const getFarms = async (): Promise<Farm[]> => {
  const headers = await getAuthHeaders();

  console.log('[farmApi] GET /api/farms');

  const response = await fetch(`${API_BASE_URL}/farms`, {
    method: 'GET',
    headers,
  });

  console.log('[farmApi] GET /api/farms status:', response.status);

  const result = await parseResponse<Farm[]>(response);

  console.log(
    '[farmApi] Farms received:',
    Array.isArray(result) ? result.length : 'INVALID DATA',
  );

  if (!Array.isArray(result)) {
    throw new Error('Server returned an invalid farms list.');
  }

  return result;
};

/**
 * Get one farm belonging to the logged-in farmer.
 *
 * GET /api/farms/:id
 */
export const getFarm = async (farmId: string): Promise<Farm> => {
  const headers = await getAuthHeaders();

  const response = await fetch(
    `${API_BASE_URL}/farms/${encodeURIComponent(farmId)}`,
    {
      method: 'GET',
      headers,
    },
  );

  const result = await parseResponse<Farm>(response);

  return result;
};

/**
 * Create a farm.
 *
 * POST /api/farms
 *
 * The backend expects a closed GeoJSON ring in [longitude, latitude] order
 * and calculates the area from that polygon.
 */
export const createFarm = async (farmData: CreateFarmInput): Promise<Farm> => {
  if (farmData.name.trim().length < 2 || farmData.name.trim().length > 100) {
    throw new Error('Enter a farm name between 2 and 100 characters.');
  }
  if (
    !isFarmBoundaryWithinUganda(farmData.boundary) ||
    !isValidFarmBoundary(farmData.boundary)
  ) {
    throw new Error('Farm boundaries must be valid and stay within Uganda.');
  }
  if (
    !isValidCoordinate(farmData.center.latitude, farmData.center.longitude) ||
    !isWithinUganda(farmData.center)
  ) {
    throw new Error('Farm location must be within Uganda.');
  }

  const headers = await getAuthHeaders();
  const ring = farmData.boundary.map(({latitude, longitude}) => [
    longitude,
    latitude,
  ]);
  ring.push([...ring[0]]);
  const payload = {
    name: farmData.name.trim(),
    center: farmData.center,
    boundary: {
      type: 'Polygon' as const,
      coordinates: [ring],
    },
    ...(farmData.address?.trim() ? {address: farmData.address.trim()} : {}),
  };

  const response = await fetch(`${API_BASE_URL}/farms`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const result = await parseResponse<Farm>(response);

  return result;
};

/**
 * Update a farm.
 *
 * PUT /api/farms/:id
 */
export const updateFarm = async (
  farmId: string,
  farmData: Partial<{
    name: string;
    description: string;
    center: FarmCenter;
    boundary: FarmPolygonBoundary;
    address: string;
    image: FarmImage;
  }>,
): Promise<Farm> => {
  if (
    farmData.name !== undefined &&
    (farmData.name.trim().length < 2 || farmData.name.trim().length > 100)
  ) {
    throw new Error('Enter a farm name between 2 and 100 characters.');
  }
  if (
    farmData.center &&
    (!isValidCoordinate(farmData.center.latitude, farmData.center.longitude) ||
      !isWithinUganda(farmData.center))
  ) {
    throw new Error('Farm location must be within Uganda.');
  }
  if (farmData.boundary) {
    const coordinates = farmData.boundary.coordinates[0];
    const points = coordinates
      .slice(0, -1)
      .map(([longitude, latitude]) => ({latitude, longitude}));
    if (
      farmData.boundary.type !== 'Polygon' ||
      !isFarmBoundaryWithinUganda(points) ||
      !isValidFarmBoundary(points)
    ) {
      throw new Error('Farm boundaries must be valid and stay within Uganda.');
    }
  }

  const headers = await getAuthHeaders();

  const response = await fetch(
    `${API_BASE_URL}/farms/${encodeURIComponent(farmId)}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify(farmData),
    },
  );

  const result = await parseResponse<Farm>(response);

  return result;
};

/**
 * Delete a farm.
 *
 * DELETE /api/farms/:id
 */
export const deleteFarm = async (farmId: string): Promise<void> => {
  const headers = await getAuthHeaders();

  const response = await fetch(
    `${API_BASE_URL}/farms/${encodeURIComponent(farmId)}`,
    {
      method: 'DELETE',
      headers,
    },
  );

  await parseResponse<unknown>(response);
};
