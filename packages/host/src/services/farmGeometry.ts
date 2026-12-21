import type {FarmCenter} from './farmApi';

const EARTH_RADIUS_METERS = 6_371_008.8;
const SQUARE_METERS_PER_ACRE = 4046.8564224;

export const UGANDA_MAP_BOUNDS = {
  south: -1.5,
  west: 29.5,
  north: 4.25,
  east: 35.1,
};

// Simplified country outline for map masking and farm-location validation.
export const UGANDA_BORDER: FarmCenter[] = [
  {latitude: -1.02736, longitude: 31.86617},
  {latitude: -1.01455, longitude: 30.76986},
  {latitude: -1.134659, longitude: 30.419105},
  {latitude: -1.443322, longitude: 29.821519},
  {latitude: -1.341313, longitude: 29.579466},
  {latitude: -0.587406, longitude: 29.587838},
  {latitude: -0.2053, longitude: 29.8195},
  {latitude: 0.59738, longitude: 29.875779},
  {latitude: 1.062313, longitude: 30.086154},
  {latitude: 1.583805, longitude: 30.468508},
  {latitude: 1.849396, longitude: 30.85267},
  {latitude: 2.204465, longitude: 31.174149},
  {latitude: 2.33989, longitude: 30.77332},
  {latitude: 3.50917, longitude: 30.83385},
  {latitude: 3.7819, longitude: 31.24556},
  {latitude: 3.55827, longitude: 31.88145},
  {latitude: 3.79232, longitude: 32.68642},
  {latitude: 3.79, longitude: 33.39},
  {latitude: 4.249885, longitude: 34.005},
  {latitude: 3.5556, longitude: 34.47913},
  {latitude: 3.05374, longitude: 34.59607},
  {latitude: 1.90584, longitude: 35.03599},
  {latitude: 1.17694, longitude: 34.6721},
  {latitude: 0.515, longitude: 34.18},
  {latitude: 0.109814, longitude: 33.893569},
  {latitude: -0.95, longitude: 33.903711},
  {latitude: -1.02736, longitude: 31.86617},
];

export const isWithinUganda = ({latitude, longitude}: FarmCenter) => {
  if (
    latitude < UGANDA_MAP_BOUNDS.south ||
    latitude > UGANDA_MAP_BOUNDS.north ||
    longitude < UGANDA_MAP_BOUNDS.west ||
    longitude > UGANDA_MAP_BOUNDS.east
  ) {
    return false;
  }

  let isInside = false;
  for (
    let current = 0, previous = UGANDA_BORDER.length - 1;
    current < UGANDA_BORDER.length;
    previous = current, current += 1
  ) {
    const currentPoint = UGANDA_BORDER[current];
    const previousPoint = UGANDA_BORDER[previous];
    const crossesLatitude =
      currentPoint.latitude > latitude !== previousPoint.latitude > latitude;
    const crossingLongitude =
      ((previousPoint.longitude - currentPoint.longitude) *
        (latitude - currentPoint.latitude)) /
        (previousPoint.latitude - currentPoint.latitude) +
      currentPoint.longitude;

    if (crossesLatitude && longitude < crossingLongitude) {
      isInside = !isInside;
    }
  }

  return isInside;
};

export const isFarmBoundaryWithinUganda = (points: FarmCenter[]) =>
  points.length > 0 && points.every(isWithinUganda);

export const isValidFarmBoundary = (points: FarmCenter[]) => {
  if (points.length < 3) {
    return false;
  }

  const distinctPoints = new Set(
    points.map(({latitude, longitude}) => `${latitude},${longitude}`),
  );
  if (
    distinctPoints.size !== points.length ||
    points.some(
      ({latitude, longitude}) =>
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180,
    )
  ) {
    return false;
  }

  const meanLatitude =
    points.reduce((sum, point) => sum + point.latitude, 0) / points.length;
  const longitudeScale = Math.cos((meanLatitude * Math.PI) / 180);
  const projectedPoints = points.map(({latitude, longitude}) => ({
    x: longitude * longitudeScale,
    y: latitude,
  }));

  for (let first = 0; first < projectedPoints.length; first += 1) {
    const firstNext = (first + 1) % projectedPoints.length;
    for (let second = first + 1; second < projectedPoints.length; second += 1) {
      const secondNext = (second + 1) % projectedPoints.length;
      if (firstNext === second || secondNext === first) {
        continue;
      }
      if (
        segmentsIntersect(
          projectedPoints[first],
          projectedPoints[firstNext],
          projectedPoints[second],
          projectedPoints[secondNext],
        )
      ) {
        return false;
      }
    }
  }

  let doubledArea = 0;

  projectedPoints.forEach((point, index) => {
    const next = projectedPoints[(index + 1) % projectedPoints.length];
    doubledArea += point.x * next.y - next.x * point.y;
  });

  return Math.abs(doubledArea) > 1e-12;
};

export const calculateApproximateAreaSquareMeters = (points: FarmCenter[]) => {
  if (!isValidFarmBoundary(points)) {
    return 0;
  }

  let sphericalArea = 0;

  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length];
    const latitude1 = (point.latitude * Math.PI) / 180;
    const latitude2 = (next.latitude * Math.PI) / 180;
    const longitudeDelta = ((next.longitude - point.longitude) * Math.PI) / 180;
    sphericalArea +=
      longitudeDelta * (2 + Math.sin(latitude1) + Math.sin(latitude2));
  });

  return (Math.abs(sphericalArea) * EARTH_RADIUS_METERS ** 2) / 2;
};

const segmentsIntersect = (
  a: {x: number; y: number},
  b: {x: number; y: number},
  c: {x: number; y: number},
  d: {x: number; y: number},
) => {
  const orientation = (
    first: {x: number; y: number},
    second: {x: number; y: number},
    third: {x: number; y: number},
  ) =>
    (second.x - first.x) * (third.y - first.y) -
    (second.y - first.y) * (third.x - first.x);
  const onSegment = (
    first: {x: number; y: number},
    point: {x: number; y: number},
    second: {x: number; y: number},
  ) =>
    point.x >= Math.min(first.x, second.x) &&
    point.x <= Math.max(first.x, second.x) &&
    point.y >= Math.min(first.y, second.y) &&
    point.y <= Math.max(first.y, second.y);

  const abC = orientation(a, b, c);
  const abD = orientation(a, b, d);
  const cdA = orientation(c, d, a);
  const cdB = orientation(c, d, b);
  const epsilon = 1e-12;

  if (
    ((abC > epsilon && abD < -epsilon) || (abC < -epsilon && abD > epsilon)) &&
    ((cdA > epsilon && cdB < -epsilon) || (cdA < -epsilon && cdB > epsilon))
  ) {
    return true;
  }

  return (
    (Math.abs(abC) <= epsilon && onSegment(a, c, b)) ||
    (Math.abs(abD) <= epsilon && onSegment(a, d, b)) ||
    (Math.abs(cdA) <= epsilon && onSegment(c, a, d)) ||
    (Math.abs(cdB) <= epsilon && onSegment(c, b, d))
  );
};

export const calculateApproximateArea = (
  points: FarmCenter[],
  unit: 'acres' | 'hectares',
) => {
  const squareMeters = calculateApproximateAreaSquareMeters(points);

  return unit === 'acres'
    ? squareMeters / SQUARE_METERS_PER_ACRE
    : squareMeters / 10000;
};

export const calculateFarmCenter = (points: FarmCenter[]): FarmCenter => {
  if (points.length === 0) {
    return {latitude: 0, longitude: 0};
  }

  return points.reduce(
    (center, point) => ({
      latitude: center.latitude + point.latitude / points.length,
      longitude: center.longitude + point.longitude / points.length,
    }),
    {latitude: 0, longitude: 0},
  );
};

export const getFarmBoundaryBounds = (
  points: FarmCenter[],
): [[number, number], [number, number]] | null => {
  if (
    points.length === 0 ||
    points.some(
      ({latitude, longitude}) =>
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180,
    )
  ) {
    return null;
  }

  const bounds = points.reduce(
    ([south, west, north, east], {latitude, longitude}) => [
      Math.min(south, latitude),
      Math.min(west, longitude),
      Math.max(north, latitude),
      Math.max(east, longitude),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
  );

  return [
    [bounds[0], bounds[1]],
    [bounds[2], bounds[3]],
  ];
};
