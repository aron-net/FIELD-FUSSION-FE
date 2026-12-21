import AuthService from 'auth/src/services/AuthService';
import {
  createMarketplaceListing,
  getMarketplaceOrders,
  getMarketplaceProducts,
  placeMarketplaceOrder,
  updateMarketplaceListing,
  type MarketplaceProduct,
} from './marketplaceApi';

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

describe('marketplace API', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    getCredentials.mockResolvedValue('test-token');
    global.fetch = fetchMock;
  });

  it('uses the existing listing and order endpoints and request shapes', async () => {
    fetchMock.mockResolvedValue(successResponse([]));

    await getMarketplaceProducts(' maize seed ', 'Input & Seeds');
    await createMarketplaceListing({
      harvestId: 'harvest-1',
      priceUGX: 1200,
    });
    await updateMarketplaceListing('product/1', {
      priceUGX: 1300,
      availableStock: 8,
    });
    await placeMarketplaceOrder(
      {
        items: [{productId: 'product-1', quantity: 2}],
        deliveryMethod: 'Truck Freight',
        deliveryAddress: 'Lira',
        contactPhone: '+256700000000',
      },
      'test-idempotency-key',
    );
    await getMarketplaceOrders();

    expect(
      fetchMock.mock.calls.map(([url, options]) => [url, options.method]),
    ).toEqual([
      [
        'https://example.invalid/api/marketplace/products?search=maize+seed&category=Input+%26+Seeds',
        'GET',
      ],
      ['https://example.invalid/api/marketplace/products', 'POST'],
      ['https://example.invalid/api/marketplace/products/product%2F1', 'PUT'],
      ['https://example.invalid/api/marketplace/orders', 'POST'],
      ['https://example.invalid/api/marketplace/orders', 'GET'],
    ]);
    expect(fetchMock.mock.calls.map(([, options]) => options.headers)).toEqual([
      {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'test-idempotency-key',
      },
      {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
    ]);

    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      harvestId: 'harvest-1',
      priceUGX: 1200,
    });
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({
      priceUGX: 1300,
      availableStock: 8,
    });
    expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toEqual({
      items: [{productId: 'product-1', quantity: 2}],
      deliveryMethod: 'Truck Freight',
      deliveryAddress: 'Lira',
      contactPhone: '+256700000000',
    });
  });

  it('reuses the supplied idempotency key after a network rejection', async () => {
    const input = {
      items: [{productId: 'product-1', quantity: 2}],
      deliveryMethod: 'Truck Freight' as const,
      deliveryAddress: 'Lira',
      contactPhone: '+256700000000',
    };
    const order = {_id: 'order-1', orderNumber: 'EF-1001'};
    fetchMock
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(successResponse(order));

    await expect(
      placeMarketplaceOrder(input, 'stable-order-key'),
    ).rejects.toThrow('Network request failed');
    await expect(
      placeMarketplaceOrder(input, 'stable-order-key'),
    ).resolves.toEqual(order);

    expect(
      fetchMock.mock.calls.map(
        ([, options]) => options.headers['Idempotency-Key'],
      ),
    ).toEqual(['stable-order-key', 'stable-order-key']);
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify(input));
  });

  it.each([
    [409, 'This order key conflicts with an existing order.'],
    [401, 'Your session has expired.'],
    [403, 'You are not allowed to place this order.'],
  ])('surfaces the backend message for HTTP %i', async (status, message) => {
    fetchMock.mockResolvedValue({
      ok: false,
      status,
      json: async () => ({success: false, message}),
    });

    await expect(
      placeMarketplaceOrder(
        {
          items: [{productId: 'product-1', quantity: 1}],
          deliveryMethod: 'Boda Express',
          deliveryAddress: 'Lira',
          contactPhone: '+256700000000',
        },
        'order-key',
      ),
    ).rejects.toThrow(message);
  });

  it('propagates network rejection from order creation', async () => {
    const networkError = new TypeError('Network request failed');
    fetchMock.mockRejectedValue(networkError);

    await expect(
      placeMarketplaceOrder(
        {
          items: [{productId: 'product-1', quantity: 1}],
          deliveryMethod: 'Boda Express',
          deliveryAddress: 'Lira',
          contactPhone: '+256700000000',
        },
        'order-key',
      ),
    ).rejects.toBe(networkError);
  });

  it('accepts a listing when the backend has no seller verification value', async () => {
    const listing: MarketplaceProduct = {
      _id: 'product-1',
      title: 'Maize',
      category: 'Produce',
      subCategory: 'Grain',
      priceUGX: 1200,
      unit: 'kg',
      minOrderQuantity: 1,
      availableStock: 10,
      sellerName: 'Test Farmer',
      sellerDistrict: 'Lira',
      imageUrl: '',
      description: '',
      deliveryOptions: [],
    };
    fetchMock.mockResolvedValue(successResponse([listing]));

    await expect(getMarketplaceProducts()).resolves.toEqual([listing]);
    expect(listing.sellerVerified).toBeUndefined();
  });

  it('surfaces backend errors and avoids requests without credentials', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({success: false, message: 'Marketplace unavailable.'}),
    });
    await expect(getMarketplaceProducts()).rejects.toThrow(
      'Marketplace unavailable.',
    );

    fetchMock.mockReset();
    getCredentials.mockResolvedValue(null);
    await expect(getMarketplaceOrders()).rejects.toThrow(
      'Authentication required. Please sign in again.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
