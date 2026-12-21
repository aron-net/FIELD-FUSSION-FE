import {API_BASE_URL} from './apiConfig';

export type MarketPriceObservation = {
  id: string;
  date: string;
  region: string;
  district: string;
  market: string;
  commodity: string;
  category: string;
  unit: string;
  priceType: string;
  dataType: string;
  currency: string;
  price: number;
};

export type MarketPricePage = {
  source: string;
  sourceUrl: string;
  license: string;
  fetchedAt: string;
  dataUpdatedAt: string | null;
  latestObservationDate: string | null;
  stale: boolean;
  total: number;
  limit: number;
  offset: number;
  prices: MarketPriceObservation[];
};

export type MarketPriceQuery = {
  search?: string;
  priceType?: 'Retail' | 'Wholesale';
  fromDate?: string;
  toDate?: string;
  limit?: number;
  offset?: number;
};

type MarketPriceApiResponse = {
  success: boolean;
  message: string;
  data?: MarketPricePage;
};

export const getMarketPrices = async (
  query: MarketPriceQuery = {},
): Promise<MarketPricePage> => {
  const params = new URLSearchParams();
  if (query.search?.trim()) {
    params.set('search', query.search.trim());
  }
  if (query.priceType) {
    params.set('priceType', query.priceType);
  }
  if (query.fromDate) {
    params.set('fromDate', query.fromDate);
  }
  if (query.toDate) {
    params.set('toDate', query.toDate);
  }
  params.set('limit', String(query.limit ?? 25));
  params.set('offset', String(query.offset ?? 0));

  const response = await fetch(
    `${API_BASE_URL}/market-prices?${params.toString()}`,
  );
  let result: MarketPriceApiResponse;
  try {
    result = (await response.json()) as MarketPriceApiResponse;
  } catch {
    throw new Error(
      `Market price service returned an invalid response (${response.status}).`,
    );
  }

  if (!response.ok || result.success !== true || !result.data) {
    throw new Error(
      result.message ||
        `Market price request failed (HTTP ${response.status}).`,
    );
  }

  return result.data;
};
