import {getMarketPrices} from './marketPriceApi';

const fetchMock = jest.fn();

describe('market price API', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it('requests filtered, paginated market prices from the app backend', async () => {
    const data = {
      source: 'World Food Programme via Humanitarian Data Exchange',
      sourceUrl: 'https://data.humdata.org/dataset/wfp-food-prices-for-uganda',
      license: 'CC BY-IGO',
      fetchedAt: '2026-10-28T20:00:00.000Z',
      dataUpdatedAt: '2026-10-19T12:43:26.000Z',
      latestObservationDate: '2026-10-14',
      stale: false,
      total: 1,
      limit: 25,
      offset: 0,
      prices: [],
    };
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({success: true, message: 'ok', data}),
    });

    await expect(
      getMarketPrices({
        search: 'Lira maize',
        priceType: 'Retail',
        fromDate: '2026-09-01',
        toDate: '2026-10-01',
        limit: 25,
        offset: 0,
      }),
    ).resolves.toEqual(data);

    expect(fetchMock.mock.calls[0][1]).toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toContain('/api/market-prices?');
    expect(fetchMock.mock.calls[0][0]).toContain('search=Lira+maize');
    expect(fetchMock.mock.calls[0][0]).toContain('priceType=Retail');
    expect(fetchMock.mock.calls[0][0]).toContain('fromDate=2026-09-01');
    expect(fetchMock.mock.calls[0][0]).toContain('toDate=2026-10-01');
  });

  it('surfaces backend errors instead of showing an empty price list', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({
        success: false,
        message: 'Uganda market prices are temporarily unavailable.',
      }),
    });

    await expect(getMarketPrices()).rejects.toThrow(
      'Uganda market prices are temporarily unavailable.',
    );
  });
});
