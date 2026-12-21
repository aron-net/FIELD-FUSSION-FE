import React from 'react';
import renderer, {
  act,
  type ReactTestInstance,
  type ReactTestRenderer,
} from 'react-test-renderer';
import {ActivityIndicator, Text, TextInput} from 'react-native';

const mockGetMarketplaceProducts = jest.fn();
const mockGetMarketplaceOrders = jest.fn();
const mockPlaceMarketplaceOrder = jest.fn();
const mockGetHarvests = jest.fn();
const mockGetMarketPrices = jest.fn();

jest.mock('@react-navigation/native', () => {
  const ReactRuntime = require('react');
  return {
    useFocusEffect: (callback: () => void) =>
      ReactRuntime.useEffect(callback, [callback]),
  };
});

jest.mock('react-native-safe-area-context', () => {
  const ReactRuntime = require('react');
  const {View: NativeView} = require('react-native');
  return {
    SafeAreaView: ({children}: {children: React.ReactNode}) =>
      ReactRuntime.createElement(NativeView, null, children),
  };
});

jest.mock('@react-native-vector-icons/material-design-icons/static', () => ({
  MaterialDesignIcons: () => null,
}));

jest.mock('super-app-showcase-sdk', () => {
  const {
    Text: NativeText,
    TextInput: NativeTextInput,
  } = require('react-native');
  return {
    LocalizedText: NativeText,
    LocalizedTextInput: NativeTextInput,
  };
});

jest.mock('../theme', () => ({
  colors: {
    border: '#ddd',
    error: '#c00',
    onBackground: '#111',
    onPrimary: '#fff',
    primary: '#080',
    primarySoft: '#efe',
    secondaryText: '#555',
    surface: '#fff',
    warning: '#a60',
    warningSoft: '#ffc',
  },
}));

jest.mock('../data/marketplaceDemoData', () => ({
  marketplaceDemoProducts: [],
}));

jest.mock('../services/marketplaceApi', () => ({
  getMarketplaceProducts: mockGetMarketplaceProducts,
  getMarketplaceOrders: mockGetMarketplaceOrders,
  placeMarketplaceOrder: mockPlaceMarketplaceOrder,
  createMarketplaceListing: jest.fn(),
  updateMarketplaceListing: jest.fn(),
}));

jest.mock('../services/productionApi', () => ({
  getHarvests: mockGetHarvests,
}));

jest.mock('../services/marketPriceApi', () => ({
  getMarketPrices: mockGetMarketPrices,
}));

const MarketplaceScreen = require('./MarketplaceScreen').default;

const product = {
  _id: 'product-1',
  title: 'Maize seed',
  category: 'Produce' as const,
  subCategory: 'Grain',
  priceUGX: 1200,
  unit: 'kg',
  minOrderQuantity: 2,
  availableStock: 20,
  sellerName: 'Test Farmer',
  sellerDistrict: 'Lira',
  imageUrl: '',
  description: 'Seed maize',
  deliveryOptions: ['Truck Freight'],
};

const order = {
  _id: 'order-1',
  orderNumber: 'EF-1001',
  items: [
    {
      productId: 'product-1',
      title: 'Maize seed',
      unit: 'kg',
      quantity: 2,
      priceUGX: 1200,
    },
  ],
  subtotalUGX: 2400,
  totalAmountUGX: 3000,
  deliveryMethod: 'Truck Freight' as const,
  deliveryFeeUGX: 600,
  deliveryAddress: 'Lira',
  contactPhone: '+256700000000',
  status: 'Pending Confirmation' as const,
  trackingUpdates: [],
  createdAt: '2026-12-21T12:00:00.000Z',
};

const flushPromises = async () => {
  for (let index = 0; index < 8; index += 1) {
    await Promise.resolve();
  }
};

const flattenText = (value: unknown): string => {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(flattenText).join('');
  }
  return '';
};

const screenText = (tree: ReactTestRenderer) =>
  tree.root
    .findAllByType(Text)
    .map(node => flattenText(node.props.children))
    .join(' ');

const findButton = (tree: ReactTestRenderer, label: string) =>
  tree.root.find(
    node =>
      node.props.accessibilityRole === 'button' &&
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  );

const press = async (button: ReactTestInstance) => {
  await act(async () => {
    await button.props.onPress();
    await flushPromises();
  });
};

const renderScreen = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<MarketplaceScreen />);
    await flushPromises();
  });
  return tree;
};

const prepareCheckout = async (tree: ReactTestRenderer) => {
  await press(findButton(tree, 'Add minimum order of Maize seed'));
  const basketButton = tree.root.find(
    node =>
      typeof node.props.accessibilityLabel === 'string' &&
      node.props.accessibilityLabel.startsWith('Open basket,') &&
      typeof node.props.onPress === 'function',
  );
  await press(basketButton);

  const addressInput = tree.root.find(
    node =>
      node.type === TextInput &&
      node.props.placeholder === 'Village, sub-county, district',
  );
  const phoneInput = tree.root.find(
    node => node.type === TextInput && node.props.placeholder === '+256...',
  );
  await act(async () => {
    addressInput.props.onChangeText('Lira');
    phoneInput.props.onChangeText('+256700000000');
  });
};

const findPlaceOrderButton = (tree: ReactTestRenderer) =>
  tree.root.find(
    node =>
      node.props.accessibilityRole === 'button' &&
      typeof node.props.onPress === 'function' &&
      node
        .findAllByType(Text)
        .some(text => flattenText(text.props.children) === 'Place order'),
  );

describe('MarketplaceScreen', () => {
  let rendered: ReactTestRenderer | undefined;

  beforeEach(() => {
    mockGetMarketplaceProducts.mockReset().mockResolvedValue([product]);
    mockGetMarketplaceOrders.mockReset().mockResolvedValue([]);
    mockPlaceMarketplaceOrder.mockReset().mockResolvedValue(order);
    mockGetHarvests.mockReset().mockResolvedValue([]);
    mockGetMarketPrices.mockReset();
  });

  afterEach(() => {
    if (rendered) {
      act(() => rendered?.unmount());
      rendered = undefined;
    }
  });

  it('loads and displays live listings and explains payment is not connected', async () => {
    rendered = await renderScreen();

    expect(screenText(rendered)).toContain('Maize seed');
    expect(screenText(rendered)).toContain(
      'payment and carrier booking are not connected.',
    );
  });

  it('shows an empty state when no listings are available', async () => {
    mockGetMarketplaceProducts.mockResolvedValue([]);
    rendered = await renderScreen();

    expect(screenText(rendered)).toContain('No listings found');
  });

  it('surfaces listing load failures', async () => {
    mockGetMarketplaceProducts.mockRejectedValue(
      new Error('Marketplace is offline.'),
    );
    rendered = await renderScreen();

    expect(screenText(rendered)).toContain(
      'Live listings unavailable: Marketplace is offline.',
    );
  });

  it('prevents another order submission while checkout is in flight', async () => {
    let resolveOrder!: (value: typeof order) => void;
    mockPlaceMarketplaceOrder.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveOrder = resolve;
        }),
    );
    rendered = await renderScreen();
    await prepareCheckout(rendered);

    let submitPromise!: Promise<unknown>;
    await act(async () => {
      submitPromise = findPlaceOrderButton(rendered!).props.onPress();
      await flushPromises();
    });

    const disabledSubmit = rendered.root.find(
      node =>
        node.props.accessibilityRole === 'button' &&
        node.props.disabled === true &&
        node.findAllByType(ActivityIndicator).length > 0,
    );
    expect(disabledSubmit.props.disabled).toBe(true);
    expect(mockPlaceMarketplaceOrder).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveOrder(order);
      await submitPromise;
      await flushPromises();
    });
  });

  it('shows conflict feedback without clearing the basket', async () => {
    mockPlaceMarketplaceOrder.mockRejectedValue(
      new Error('This order conflicts with an existing request.'),
    );
    rendered = await renderScreen();
    await prepareCheckout(rendered);
    await press(findPlaceOrderButton(rendered));

    expect(screenText(rendered)).toContain(
      'This order conflicts with an existing request.',
    );
    expect(screenText(rendered)).toContain('Place order');
  });

  it('reuses an idempotency key after network failure and creates a fresh key for a new order', async () => {
    mockPlaceMarketplaceOrder
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce({
        ...order,
        _id: 'order-2',
        orderNumber: 'EF-1002',
      });
    rendered = await renderScreen();
    await prepareCheckout(rendered);

    await press(findPlaceOrderButton(rendered));
    expect(screenText(rendered)).toContain('Network request failed');

    await press(findPlaceOrderButton(rendered));
    const firstAttemptKey = mockPlaceMarketplaceOrder.mock.calls[0][1];
    expect(mockPlaceMarketplaceOrder.mock.calls[1][1]).toBe(firstAttemptKey);
    expect(screenText(rendered)).toContain(
      'Order EF-1001 placed. Payment is not collected in-app.',
    );

    const marketplaceTab = rendered.root.find(
      node =>
        node.props.accessibilityRole === 'button' &&
        node.props.onPress &&
        node
          .findAllByType(Text)
          .some(text => flattenText(text.props.children) === 'Marketplace'),
    );
    await press(marketplaceTab);
    await press(findButton(rendered, 'Add minimum order of Maize seed'));
    const basketButton = rendered.root.find(
      node =>
        typeof node.props.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Open basket,') &&
        typeof node.props.onPress === 'function',
    );
    await press(basketButton);
    await press(findPlaceOrderButton(rendered));

    expect(mockPlaceMarketplaceOrder.mock.calls[2][1]).not.toBe(
      firstAttemptKey,
    );
  });

  it('keeps order success visible and warns separately when listings fail to refresh', async () => {
    mockGetMarketplaceProducts
      .mockResolvedValueOnce([product])
      .mockRejectedValue(new Error('Listings endpoint unavailable.'));
    rendered = await renderScreen();
    await prepareCheckout(rendered);
    await press(findPlaceOrderButton(rendered));

    expect(screenText(rendered)).toContain(
      'Order EF-1001 placed. Payment is not collected in-app.',
    );
    expect(screenText(rendered)).toContain(
      'Order placed, but marketplace listings could not be refreshed: Listings endpoint unavailable.',
    );
  });
});
