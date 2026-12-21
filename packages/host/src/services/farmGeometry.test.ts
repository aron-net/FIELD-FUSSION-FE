import {
  calculateApproximateArea,
  calculateApproximateAreaSquareMeters,
  calculateFarmCenter,
  getFarmBoundaryBounds,
  isFarmBoundaryWithinUganda,
  isValidFarmBoundary,
} from './farmGeometry';

const smallField = [
  {latitude: 0, longitude: 0},
  {latitude: 0, longitude: 0.001},
  {latitude: 0.001, longitude: 0.001},
  {latitude: 0.001, longitude: 0},
];

describe('farm boundary geometry', () => {
  it('accepts a distinct, non-degenerate polygon', () => {
    expect(isValidFarmBoundary(smallField)).toBe(true);
  });

  it('rejects fewer than three points and duplicate/collinear points', () => {
    expect(isValidFarmBoundary(smallField.slice(0, 2))).toBe(false);
    expect(
      isValidFarmBoundary([
        smallField[0],
        smallField[1],
        smallField[2],
        smallField[0],
      ]),
    ).toBe(false);
    expect(
      isValidFarmBoundary([
        {latitude: 0, longitude: 0},
        {latitude: 0, longitude: 1},
        {latitude: 0, longitude: 2},
      ]),
    ).toBe(false);
  });

  it('accepts a three-point boundary and rejects a self-crossing polygon', () => {
    expect(isValidFarmBoundary(smallField.slice(0, 3))).toBe(true);
    expect(
      isValidFarmBoundary([
        {latitude: 0, longitude: 0},
        {latitude: 0.001, longitude: 0.001},
        {latitude: 0.001, longitude: 0},
        {latitude: 0, longitude: 0.001},
      ]),
    ).toBe(false);
  });

  it('allows boundaries with more than four points', () => {
    expect(
      isValidFarmBoundary([
        {latitude: 0, longitude: 0},
        {latitude: 0, longitude: 0.001},
        {latitude: 0.0005, longitude: 0.0015},
        {latitude: 0.001, longitude: 0.001},
        {latitude: 0.001, longitude: 0},
      ]),
    ).toBe(true);
  });

  it('calculates a positive estimate in each supported unit', () => {
    const squareMeters = calculateApproximateAreaSquareMeters(smallField);
    const acres = calculateApproximateArea(smallField, 'acres');
    const hectares = calculateApproximateArea(smallField, 'hectares');

    expect(squareMeters).toBeGreaterThan(10_000);
    expect(squareMeters).toBeCloseTo(12_364, 0);
    expect(acres).toBeCloseTo(squareMeters / 4046.8564224);
    expect(hectares).toBeCloseTo(squareMeters / 10000);
  });

  it('derives a remote farm center from its own boundary', () => {
    expect(calculateFarmCenter(smallField)).toEqual({
      latitude: 0.0005,
      longitude: 0.0005,
    });
  });

  it('creates a latitude/longitude viewport around every boundary point', () => {
    expect(
      getFarmBoundaryBounds([
        {latitude: 1.4, longitude: 32.2},
        {latitude: 1.2, longitude: 32.5},
        {latitude: 1.3, longitude: 32.1},
      ]),
    ).toEqual([
      [1.2, 32.1],
      [1.4, 32.5],
    ]);
  });

  it('returns no viewport for an empty or invalid boundary', () => {
    expect(getFarmBoundaryBounds([])).toBeNull();
    expect(
      getFarmBoundaryBounds([{latitude: Number.NaN, longitude: 32.2}]),
    ).toBeNull();
    expect(getFarmBoundaryBounds([{latitude: 1.3, longitude: 181}])).toBeNull();
  });

  it('keeps farm boundaries within Uganda map bounds', () => {
    expect(
      isFarmBoundaryWithinUganda([
        {latitude: 2.2499, longitude: 32.8998},
        {latitude: 2.25, longitude: 32.9},
        {latitude: 2.251, longitude: 32.899},
      ]),
    ).toBe(true);
    expect(
      isFarmBoundaryWithinUganda([
        {latitude: 2.2499, longitude: 32.8998},
        {latitude: 2.25, longitude: 32.9},
        {latitude: 6.1, longitude: -75.9},
      ]),
    ).toBe(false);
    expect(isFarmBoundaryWithinUganda([{latitude: 0.5, longitude: 29.6}])).toBe(
      false,
    );
  });
});
