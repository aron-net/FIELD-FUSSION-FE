import React, {useCallback, useMemo, useRef, useState} from 'react';

import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
} from 'super-app-showcase-sdk';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons/static';

import {colors} from '../theme';
import {marketplaceDemoProducts} from '../data/marketplaceDemoData';
import {
  createMarketplaceListing,
  getMarketplaceOrders,
  getMarketplaceProducts,
  placeMarketplaceOrder,
  updateMarketplaceListing,
  type MarketplaceOrder,
  type MarketplaceProduct,
} from '../services/marketplaceApi';
import {getHarvests, type Harvest} from '../services/productionApi';
import {
  getMarketPrices,
  type MarketPriceObservation,
} from '../services/marketPriceApi';

const categories = [
  'All',
  'Produce',
  'Fertilizers',
  'Input & Seeds',
  'Tools & Equipment',
] as const;
type CategoryFilter = (typeof categories)[number];
type DeliveryMethod = MarketplaceOrder['deliveryMethod'];
type MarketPriceType = 'All' | 'Retail' | 'Wholesale';
type MarketPricePeriod = 'All history' | '30 days' | '90 days' | '1 year';
const deliveryMethods: DeliveryMethod[] = [
  'Truck Freight',
  'Boda Express',
  'Cooperative Depot Pickup',
];

const formatUGX = (amount: number) =>
  `UGX ${new Intl.NumberFormat('en-UG', {maximumFractionDigits: 0}).format(amount)}`;

const getPriceUpdateLabel = (updatedAt?: string) => {
  if (!updatedAt) {
    return 'Price confirmation date unavailable';
  }
  const timestamp = new Date(updatedAt);
  if (Number.isNaN(timestamp.getTime())) {
    return 'Price confirmation date unavailable';
  }
  if (Date.now() - timestamp.getTime() < 24 * 60 * 60 * 1000) {
    return 'Price confirmed within the last 24 hours';
  }
  return `Price last confirmed ${timestamp.toLocaleDateString('en-UG')}`;
};

const getCommodityIcon = (
  commodity: string,
): 'fish' | 'cow' | 'egg' | 'sprout' => {
  const name = commodity.toLowerCase();
  if (/fish|tilapia/.test(name)) {
    return 'fish';
  }
  if (/milk|cattle|cow|goat|meat/.test(name)) {
    return 'cow';
  }
  if (/egg|poultry|chicken/.test(name)) {
    return 'egg';
  }
  return 'sprout';
};

const isDemoProduct = (product: MarketplaceProduct) =>
  product._id.startsWith('demo-');

type SupplierSummary = {
  name: string;
  district: string;
  listingCount: number;
};

const MarketplaceScreen = () => {
  const {width} = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isWideWeb = isWeb && width >= 768;
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [harvests, setHarvests] = useState<Harvest[]>([]);
  const [selectedProduct, setSelectedProduct] =
    useState<MarketplaceProduct | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [activeSection, setActiveSection] = useState<
    'market' | 'orders' | 'prices'
  >('market');
  const [priceSearch, setPriceSearch] = useState('');
  const [priceSearchInput, setPriceSearchInput] = useState('');
  const [priceType, setPriceType] = useState<MarketPriceType>('All');
  const [pricePeriod, setPricePeriod] =
    useState<MarketPricePeriod>('All history');
  const [priceObservations, setPriceObservations] = useState<
    MarketPriceObservation[]
  >([]);
  const [priceTotal, setPriceTotal] = useState(0);
  const [priceAnchorDate, setPriceAnchorDate] = useState<string | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState('');
  const [priceSourceInfo, setPriceSourceInfo] = useState<{
    updatedAt: string | null;
    stale: boolean;
  } | null>(null);
  const priceRequestId = useRef(0);
  const orderAttemptKeys = useRef(new Map<string, string>());
  const pendingOrderSuccessMessage = useRef<string | null>(null);
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [basketOpen, setBasketOpen] = useState(false);
  const [listingOpen, setListingOpen] = useState(false);
  const [selectedHarvestId, setSelectedHarvestId] = useState('');
  const [askingPrice, setAskingPrice] = useState('');
  const [productToUpdate, setProductToUpdate] =
    useState<MarketplaceProduct | null>(null);
  const [offerPriceInput, setOfferPriceInput] = useState('');
  const [offerStockInput, setOfferStockInput] = useState('');
  const [deliveryMethod, setDeliveryMethod] =
    useState<DeliveryMethod>('Truck Freight');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [listingError, setListingError] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingOffer, setUpdatingOffer] = useState(false);
  const [message, setMessage] = useState('');
  const [orderWarning, setOrderWarning] = useState('');

  const loadMarketPrices = useCallback(
    async (
      offset = 0,
      search = priceSearch,
      selectedType: MarketPriceType = priceType,
      selectedPeriod: MarketPricePeriod = pricePeriod,
    ) => {
      const requestId = ++priceRequestId.current;
      setPriceLoading(true);
      setPriceError('');
      try {
        const periodDays: Record<
          Exclude<MarketPricePeriod, 'All history'>,
          number
        > = {
          '30 days': 30,
          '90 days': 90,
          '1 year': 365,
        };
        const anchorDate =
          priceAnchorDate ?? new Date().toISOString().slice(0, 10);
        const fromDate =
          selectedPeriod === 'All history'
            ? undefined
            : new Date(
                new Date(`${anchorDate}T00:00:00.000Z`).getTime() -
                  periodDays[selectedPeriod] * 24 * 60 * 60 * 1000,
              )
                .toISOString()
                .slice(0, 10);
        const page = await getMarketPrices({
          search,
          ...(selectedType === 'All' ? {} : {priceType: selectedType}),
          ...(fromDate ? {fromDate, toDate: anchorDate} : {}),
          limit: 25,
          offset,
        });
        if (requestId !== priceRequestId.current) {
          return;
        }
        setPriceObservations(current =>
          offset === 0 ? page.prices : [...current, ...page.prices],
        );
        setPriceTotal(page.total);
        if (page.latestObservationDate) {
          setPriceAnchorDate(page.latestObservationDate);
        }
        setPriceSourceInfo({
          updatedAt: page.dataUpdatedAt,
          stale: page.stale,
        });
      } catch (error) {
        if (requestId === priceRequestId.current) {
          setPriceError(
            error instanceof Error
              ? error.message
              : 'Market reference prices could not be loaded.',
          );
        }
      } finally {
        if (requestId === priceRequestId.current) {
          setPriceLoading(false);
        }
      }
    },
    [priceAnchorDate, pricePeriod, priceSearch, priceType],
  );

  const refresh = useCallback(async () => {
    const preservedOrderSuccessMessage = pendingOrderSuccessMessage.current;
    pendingOrderSuccessMessage.current = null;
    setLoading(true);
    if (!preservedOrderSuccessMessage) {
      setMessage('');
      setOrderWarning('');
    }
    setListingError('');
    const [productResult, orderResult, harvestResult] =
      await Promise.allSettled([
        getMarketplaceProducts(),
        getMarketplaceOrders(),
        getHarvests(),
      ]);

    if (productResult.status === 'fulfilled') {
      setProducts(productResult.value);
    } else {
      setListingError(
        productResult.reason instanceof Error
          ? productResult.reason.message
          : 'Marketplace listings could not be loaded.',
      );
    }

    const relatedErrors: string[] = [];
    if (orderResult.status === 'fulfilled') {
      setOrders(orderResult.value);
    } else {
      relatedErrors.push(
        orderResult.reason instanceof Error
          ? `Orders could not be loaded: ${orderResult.reason.message}`
          : 'Orders could not be loaded.',
      );
    }
    if (harvestResult.status === 'fulfilled') {
      setHarvests(harvestResult.value);
    } else {
      relatedErrors.push(
        harvestResult.reason instanceof Error
          ? `Harvests could not be loaded: ${harvestResult.reason.message}`
          : 'Harvests could not be loaded.',
      );
    }
    if (preservedOrderSuccessMessage) {
      setMessage(preservedOrderSuccessMessage);
      if (relatedErrors.length > 0) {
        setOrderWarning(relatedErrors.join(' '));
      }
    } else {
      setMessage(relatedErrors.join(' '));
    }
    setLoading(false);

    if (activeSection === 'prices') {
      await loadMarketPrices();
    }
  }, [activeSection, loadMarketPrices]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const showDemoListings = __DEV__ && !loading && products.length === 0;
  const displayProducts = showDemoListings ? marketplaceDemoProducts : products;

  const suppliers = useMemo(() => {
    const summaries = new Map<string, SupplierSummary>();
    displayProducts.forEach(product => {
      const key = `${product.sellerName}:${product.sellerDistrict}`;
      const supplier = summaries.get(key);
      if (supplier) {
        supplier.listingCount += 1;
      } else {
        summaries.set(key, {
          name: product.sellerName,
          district: product.sellerDistrict,
          listingCount: 1,
        });
      }
    });
    return Array.from(summaries.values());
  }, [displayProducts]);

  const filteredProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    return displayProducts.filter(product => {
      const matchesCategory =
        category === 'All' || product.category === category;
      const matchesSearch =
        !search ||
        `${product.title} ${product.sellerName} ${product.sellerDistrict}`
          .toLowerCase()
          .includes(search);
      return matchesCategory && matchesSearch;
    });
  }, [category, displayProducts, query]);

  const basketProducts = products.filter(
    product => (basket[product._id] ?? 0) > 0,
  );
  const basketCount = basketProducts.reduce(
    (total, product) => total + basket[product._id],
    0,
  );
  const basketTotal = basketProducts.reduce(
    (total, product) => total + product.priceUGX * basket[product._id],
    0,
  );

  const changeQuantity = (product: MarketplaceProduct, change: number) => {
    setBasket(current => {
      const next = (current[product._id] ?? 0) + change;
      if (next <= 0) {
        const remaining = {...current};
        delete remaining[product._id];
        return remaining;
      }
      if (next < product.minOrderQuantity) {
        Alert.alert(
          'Minimum order',
          `The minimum quantity is ${product.minOrderQuantity} ${product.unit}.`,
        );
        return current;
      }
      if (next > product.availableStock) {
        Alert.alert(
          'Not enough stock',
          'This listing does not have enough stock.',
        );
        return current;
      }
      return {...current, [product._id]: next};
    });
  };

  const addMinimumOrder = (product: MarketplaceProduct) => {
    if (isDemoProduct(product)) {
      setMessage('Demo listings are examples only and cannot be ordered.');
      return;
    }
    const next = (basket[product._id] ?? 0) + product.minOrderQuantity;
    if (next > product.availableStock) {
      Alert.alert(
        'Not enough stock',
        'There is not enough stock for another minimum order.',
      );
      return;
    }
    setBasket(current => ({...current, [product._id]: next}));
  };

  const checkout = async () => {
    if (!basketProducts.length) return;
    if (!deliveryAddress.trim() || !contactPhone.trim()) {
      setMessage('Enter the delivery address and recipient phone number.');
      return;
    }
    setSaving(true);
    setMessage('');
    setOrderWarning('');
    const input = {
      items: basketProducts
        .map(product => ({
          productId: product._id,
          quantity: basket[product._id],
        }))
        .sort((left, right) => left.productId.localeCompare(right.productId)),
      deliveryMethod,
      deliveryAddress: deliveryAddress.trim(),
      contactPhone: contactPhone.trim(),
    };
    const fingerprint = JSON.stringify(input);
    let idempotencyKey = orderAttemptKeys.current.get(fingerprint);
    if (!idempotencyKey) {
      idempotencyKey = `${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2)}-${Math.random().toString(36).slice(2)}`;
      orderAttemptKeys.current.set(fingerprint, idempotencyKey);
    }
    try {
      const order = await placeMarketplaceOrder(input, idempotencyKey);
      orderAttemptKeys.current.delete(fingerprint);
      setOrders(current => [order, ...current]);
      setBasket({});
      setBasketOpen(false);
      const successMessage = `Order ${order.orderNumber} placed. Payment is not collected in-app.`;
      if (activeSection !== 'orders') {
        pendingOrderSuccessMessage.current = successMessage;
      }
      setActiveSection('orders');
      setMessage(successMessage);
      try {
        setProducts(await getMarketplaceProducts());
      } catch (error) {
        const detail =
          error instanceof Error
            ? error.message
            : 'Marketplace listings could not be refreshed.';
        setListingError(detail);
        setOrderWarning(
          `Order placed, but marketplace listings could not be refreshed: ${detail}`,
        );
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Order could not be placed.',
      );
    } finally {
      setSaving(false);
    }
  };

  const publishListing = async () => {
    const price = Number(askingPrice);
    if (!selectedHarvestId || !Number.isSafeInteger(price) || price <= 0) {
      setMessage(
        'Choose a harvest and enter a whole-number asking price in UGX.',
      );
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      await createMarketplaceListing({
        harvestId: selectedHarvestId,
        priceUGX: price,
      });
      setListingOpen(false);
      setSelectedHarvestId('');
      setAskingPrice('');
      setMessage('Harvest listing published.');
      await refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Listing could not be published.',
      );
    } finally {
      setSaving(false);
    }
  };

  const openOfferUpdate = (product: MarketplaceProduct) => {
    setProductToUpdate(product);
    setOfferPriceInput(String(product.priceUGX));
    setOfferStockInput(String(product.availableStock));
  };

  const confirmOfferPrice = async () => {
    if (!productToUpdate) return;
    const priceUGX = Number(offerPriceInput);
    const availableStock = Number(offerStockInput);
    if (
      !Number.isSafeInteger(priceUGX) ||
      priceUGX <= 0 ||
      !Number.isSafeInteger(availableStock) ||
      availableStock < 0
    ) {
      setMessage('Enter a whole-number UGX price and available quantity.');
      return;
    }

    setUpdatingOffer(true);
    setMessage('');
    try {
      const updatedProduct = await updateMarketplaceListing(
        productToUpdate._id,
        {priceUGX, availableStock},
      );
      setProducts(current =>
        current.map(product =>
          product._id === updatedProduct._id
            ? {...product, ...updatedProduct, isOwner: true}
            : product,
        ),
      );
      setProductToUpdate(null);
      setMessage('Your supplier offer and price were confirmed today.');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Supplier offer could not be updated.',
      );
    } finally {
      setUpdatingOffer(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={[styles.content, isWeb && styles.webContent]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>Agri-Marketplace</Text>
            <Text style={styles.subtitle}>
              Buy farm inputs, list produce and follow delivery progress.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open basket, ${basketCount} items`}
            onPress={() => setBasketOpen(true)}
            style={styles.basketButton}>
            <Icon name="basket-outline" size={23} color={colors.primary} />
            {basketCount > 0 ? (
              <View style={styles.basketBadge}>
                <Text style={styles.basketBadgeText}>
                  {basketCount > 99 ? '99+' : basketCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh marketplace"
            onPress={refresh}
            style={styles.basketButton}>
            <Icon name="refresh" size={21} color={colors.primary} />
          </Pressable>
        </View>

        <View style={styles.notice}>
          <Icon name="information-outline" size={19} color={colors.primary} />
          <Text style={styles.noticeText}>
            Only active seller offers appear as listings. Reference market
            prices are separate and do not create offers. Checkout reserves
            listed stock; payment and carrier booking are not connected.
          </Text>
        </View>
        {showDemoListings ? (
          <View style={styles.demoNotice}>
            <View style={styles.demoNoticeHeading}>
              <Icon name="flask-outline" size={18} color={colors.warning} />
              <Text style={styles.demoNoticeTitle}>DEMO MARKET DATA</Text>
            </View>
            <Text style={styles.demoNoticeText}>
              Sample supplier profiles and example prices are for preview only.
              They are not real offers and cannot be ordered.
            </Text>
            {listingError ? (
              <Text style={styles.demoNoticeText}>
                Live listings unavailable: {listingError}
              </Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.sectionTabs}>
          {(['market', 'orders', 'prices'] as const).map(item => (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{selected: activeSection === item}}
              onPress={() => setActiveSection(item)}
              style={[
                styles.sectionTab,
                activeSection === item && styles.sectionTabActive,
              ]}>
              <Text
                style={[
                  styles.sectionTabText,
                  activeSection === item && styles.sectionTabTextActive,
                ]}>
                {item === 'market'
                  ? 'Marketplace'
                  : item === 'orders'
                    ? `Orders (${orders.length})`
                    : 'Market prices'}
              </Text>
            </Pressable>
          ))}
        </View>

        {message ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.message,
              message.includes('placed') || message.includes('published')
                ? styles.successMessage
                : null,
            ]}>
            {message}
          </Text>
        ) : null}
        {orderWarning ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.message, styles.warningMessage]}>
            {orderWarning}
          </Text>
        ) : null}

        {activeSection === 'market' ? (
          <>
            <View style={styles.actionRow}>
              <Text style={styles.sectionTitle}>Available listings</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (harvests.length === 0) {
                    setMessage('Record a harvest before publishing produce.');
                    return;
                  }
                  setListingOpen(true);
                }}
                style={styles.secondaryButton}>
                <Icon name="plus" size={17} color={colors.primary} />
                <Text style={styles.secondaryButtonText}>Sell harvest</Text>
              </Pressable>
            </View>

            <View style={styles.searchBox}>
              <Icon name="magnify" size={20} color={colors.secondaryText} />
              <TextInput
                accessibilityLabel="Search marketplace"
                value={query}
                onChangeText={setQuery}
                placeholder="Search products, sellers or districts"
                placeholderTextColor={colors.secondaryText}
                returnKeyType="search"
                style={styles.searchInput}
              />
              {query.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => setQuery('')}>
                  <Icon
                    name="close-circle"
                    size={19}
                    color={colors.secondaryText}
                  />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryRow}>
              {categories.map(item => {
                const active = category === item;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityState={{selected: active}}
                    onPress={() => setCategory(item)}
                    style={[
                      styles.categoryChip,
                      active && styles.categoryChipActive,
                    ]}>
                    <Text
                      style={[
                        styles.categoryText,
                        active && styles.categoryTextActive,
                      ]}>
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {suppliers.length > 0 ? (
              <View style={styles.supplierSection}>
                <View style={styles.supplierHeading}>
                  <Text style={styles.sectionTitle}>Suppliers</Text>
                  <Text style={styles.supplierHint}>Tap to filter offers</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.supplierRow}>
                  {suppliers.map(supplier => (
                    <Pressable
                      key={`${supplier.name}:${supplier.district}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Filter listings from ${supplier.name} in ${supplier.district}`}
                      onPress={() => {
                        setCategory('All');
                        setQuery(supplier.name);
                      }}
                      style={styles.supplierCard}>
                      <View style={styles.supplierAvatar}>
                        <Text style={styles.supplierInitials}>
                          {supplier.name
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map(part => part[0]?.toUpperCase())
                            .join('')}
                        </Text>
                      </View>
                      <View style={styles.supplierCopy}>
                        <Text numberOfLines={1} style={styles.supplierName}>
                          {supplier.name}
                        </Text>
                        <Text style={styles.supplierMeta}>
                          {supplier.district} · {supplier.listingCount}{' '}
                          {supplier.listingCount === 1 ? 'offer' : 'offers'}
                          {showDemoListings ? ' · Demo' : ''}
                        </Text>
                      </View>
                      <Icon
                        name="chevron-right"
                        size={18}
                        color={colors.secondaryText}
                      />
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {loading ? (
              <View style={styles.emptyState}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.emptyTitle}>Loading listings…</Text>
              </View>
            ) : (
              filteredProducts.map(product => (
                <View key={product._id} style={styles.productCard}>
                  <View style={styles.productCardMain}>
                    <View style={styles.productIcon}>
                      <Icon
                        name={
                          product.category === 'Produce'
                            ? 'sprout'
                            : product.category === 'Fertilizers'
                              ? 'flask-outline'
                              : product.category === 'Input & Seeds'
                                ? 'seed-outline'
                                : 'tools'
                        }
                        size={25}
                        color={colors.primary}
                      />
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`View details for ${product.title}`}
                      onPress={() => setSelectedProduct(product)}
                      style={styles.productInfo}>
                      <Text style={styles.categoryLabel}>
                        {product.category}
                      </Text>
                      <Text style={styles.productTitle}>{product.title}</Text>
                      <Text style={styles.seller}>
                        Supplier · {product.sellerName}
                        {product.sellerDistrict
                          ? ` · ${product.sellerDistrict}`
                          : ''}
                      </Text>
                      <View style={styles.priceRow}>
                        <Text style={styles.price}>
                          {formatUGX(product.priceUGX)}
                        </Text>
                        <Text style={styles.unit}>/ {product.unit}</Text>
                      </View>
                      <Text style={styles.stock}>
                        Min. {product.minOrderQuantity} ·{' '}
                        {product.availableStock} available
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        isDemoProduct(product)
                          ? `${product.title} is a demo listing and cannot be ordered`
                          : `Add minimum order of ${product.title}`
                      }
                      onPress={() => addMinimumOrder(product)}
                      disabled={
                        isDemoProduct(product) ||
                        product.availableStock < product.minOrderQuantity
                      }
                      style={[
                        styles.addButton,
                        isDemoProduct(product) && styles.disabledButton,
                      ]}>
                      {isDemoProduct(product) ? (
                        <Icon
                          name="information-outline"
                          size={20}
                          color={colors.onPrimary}
                        />
                      ) : (
                        <Icon name="plus" size={21} color={colors.onPrimary} />
                      )}
                    </Pressable>
                  </View>
                  <View style={styles.offerFooter}>
                    <Text style={styles.stock}>
                      {isDemoProduct(product)
                        ? 'Example listing · not for sale'
                        : getPriceUpdateLabel(
                            product.priceUpdatedAt ?? product.createdAt,
                          )}
                    </Text>
                    {!isDemoProduct(product) && product.isOwner ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Confirm or update today's price for ${product.title}`}
                        onPress={() => openOfferUpdate(product)}
                        style={styles.offerUpdateButton}>
                        <Icon name="refresh" size={16} color={colors.primary} />
                        <Text style={styles.secondaryButtonText}>
                          Confirm today’s price
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))
            )}

            {!loading && listingError && !showDemoListings ? (
              <View style={styles.emptyState}>
                <Icon
                  name="alert-circle-outline"
                  size={30}
                  color={colors.error}
                />
                <Text style={styles.emptyTitle}>Listings unavailable</Text>
                <Text style={styles.stock}>{listingError}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={refresh}
                  style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Try again</Text>
                </Pressable>
              </View>
            ) : null}

            {!loading && !listingError && filteredProducts.length === 0 ? (
              <View style={styles.emptyState}>
                <Icon
                  name="store-search-outline"
                  size={34}
                  color={colors.primary}
                />
                <Text style={styles.emptyTitle}>No listings found</Text>
                <Text style={styles.stock}>
                  {displayProducts.length === 0
                    ? 'No sellers have published active offers yet. Historical market-price references are in the Market prices tab; they are not offers to buy from.'
                    : 'Try another search or category.'}
                </Text>
                {displayProducts.length === 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setActiveSection('prices')}
                    style={styles.secondaryButton}>
                    <Text style={styles.secondaryButtonText}>
                      View reference prices
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </>
        ) : activeSection === 'orders' ? (
          <>
            <Text style={styles.sectionTitle}>Orders & transport tracking</Text>
            {!orders.length ? (
              <View style={styles.emptyState}>
                <Icon name="truck-outline" size={34} color={colors.primary} />
                <Text style={styles.emptyTitle}>No orders yet</Text>
                <Text style={styles.stock}>
                  Orders and delivery updates will appear here.
                </Text>
              </View>
            ) : (
              orders.map(order => (
                <View key={order._id} style={styles.orderCard}>
                  <View style={styles.orderHeading}>
                    <View style={styles.productInfo}>
                      <Text style={styles.orderNumber}>
                        {order.orderNumber}
                      </Text>
                      <Text style={styles.seller}>{order.deliveryMethod}</Text>
                    </View>
                    <Text style={styles.orderStatus}>{order.status}</Text>
                  </View>
                  {order.items.map((item, index) => (
                    <View
                      key={`${order._id}-${item.productId}-${index}`}
                      style={styles.orderLine}>
                      <Text style={styles.detailText}>
                        {item.quantity} × {item.title}
                      </Text>
                      <Text style={styles.detailText}>
                        {formatUGX(item.quantity * item.priceUGX)}
                      </Text>
                    </View>
                  ))}
                  <Text style={styles.detailText}>
                    Delivery: {order.deliveryAddress} · {order.contactPhone}
                  </Text>
                  {order.transporterName ? (
                    <Text style={styles.detailText}>
                      Transporter: {order.transporterName}
                      {order.transporterPhone
                        ? ` · ${order.transporterPhone}`
                        : ''}
                    </Text>
                  ) : null}
                  {order.estimatedDeliveryDate ? (
                    <Text style={styles.detailText}>
                      Estimated delivery:{' '}
                      {new Date(order.estimatedDeliveryDate).toLocaleString()}
                    </Text>
                  ) : null}
                  <View style={styles.trackingList}>
                    {order.trackingUpdates.map((update, index) => (
                      <View
                        key={`${order._id}-tracking-${index}`}
                        style={styles.trackingRow}>
                        <Icon
                          name="map-marker-check-outline"
                          size={17}
                          color={colors.primary}
                        />
                        <Text style={styles.trackingText}>
                          {update.status}
                          {update.location ? ` · ${update.location}` : ''}
                          {update.timestamp
                            ? ` · ${new Date(update.timestamp).toLocaleString()}`
                            : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View style={styles.totalLine}>
                    <Text style={styles.detailText}>
                      Total including delivery
                    </Text>
                    <Text style={styles.detailPrice}>
                      {formatUGX(order.totalAmountUGX)}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </>
        ) : (
          <>
            <Text style={styles.sectionTitle}>Uganda reference prices</Text>
            <Text style={styles.priceSourceNote}>
              Reported prices for food and selected goods from WFP via HDX.
              These are historical observations, not live seller offers or
              guaranteed current prices. The current source does not include
              tomatoes; use active seller offers for available produce.
            </Text>

            <View style={styles.searchBox}>
              <Icon name="magnify" size={20} color={colors.secondaryText} />
              <TextInput
                accessibilityLabel="Search crop market prices"
                value={priceSearchInput}
                onChangeText={setPriceSearchInput}
                onSubmitEditing={() => {
                  setPriceSearch(priceSearchInput);
                  loadMarketPrices(0, priceSearchInput, priceType);
                }}
                placeholder="Search crop, market or district"
                placeholderTextColor={colors.secondaryText}
                returnKeyType="search"
                style={styles.searchInput}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Search market prices"
                onPress={() => {
                  setPriceSearch(priceSearchInput);
                  loadMarketPrices(0, priceSearchInput, priceType);
                }}>
                <Icon name="arrow-right" size={20} color={colors.primary} />
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryRow}>
              {(['All', 'Retail', 'Wholesale'] as const).map(item => {
                const active = priceType === item;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityState={{selected: active}}
                    onPress={() => {
                      setPriceType(item);
                      loadMarketPrices(0, priceSearch, item);
                    }}
                    style={[
                      styles.categoryChip,
                      active && styles.categoryChipActive,
                    ]}>
                    <Text
                      style={[
                        styles.categoryText,
                        active && styles.categoryTextActive,
                      ]}>
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryRow}>
              {(['All history', '30 days', '90 days', '1 year'] as const).map(
                item => {
                  const active = pricePeriod === item;
                  return (
                    <Pressable
                      key={item}
                      accessibilityRole="button"
                      accessibilityState={{selected: active}}
                      onPress={() => {
                        setPricePeriod(item);
                        loadMarketPrices(0, priceSearch, priceType, item);
                      }}
                      style={[
                        styles.categoryChip,
                        active && styles.categoryChipActive,
                      ]}>
                      <Text
                        style={[
                          styles.categoryText,
                          active && styles.categoryTextActive,
                        ]}>
                        {item}
                      </Text>
                    </Pressable>
                  );
                },
              )}
            </ScrollView>

            {priceSourceInfo ? (
              <Text style={styles.priceSourceNote}>
                Source file last updated:{' '}
                {priceSourceInfo.updatedAt
                  ? new Date(priceSourceInfo.updatedAt).toLocaleDateString(
                      'en-UG',
                    )
                  : 'not provided'}
                {priceSourceInfo.stale ? ' · Showing cached data' : ''}
              </Text>
            ) : null}

            {priceError ? (
              <View style={styles.emptyState}>
                <Icon
                  name="alert-circle-outline"
                  size={30}
                  color={colors.error}
                />
                <Text style={styles.emptyTitle}>Prices unavailable</Text>
                <Text style={styles.stock}>{priceError}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    loadMarketPrices();
                  }}
                  style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Try again</Text>
                </Pressable>
              </View>
            ) : null}

            {priceLoading && priceObservations.length === 0 ? (
              <View style={styles.emptyState}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.emptyTitle}>Loading market prices…</Text>
              </View>
            ) : null}

            {!priceLoading && !priceError && priceObservations.length === 0 ? (
              <View style={styles.emptyState}>
                <Icon name="chart-line" size={32} color={colors.primary} />
                <Text style={styles.emptyTitle}>
                  No price observations found
                </Text>
                <Text style={styles.stock}>
                  Try a different crop, market or district.
                </Text>
              </View>
            ) : null}

            {priceObservations.map(observation => (
              <View key={observation.id} style={styles.priceCard}>
                <View style={styles.priceCardHeading}>
                  <View style={styles.priceIcon}>
                    <Icon
                      name={getCommodityIcon(observation.commodity)}
                      size={22}
                      color={colors.primary}
                    />
                  </View>
                  <View style={styles.productInfo}>
                    <Text style={styles.productTitle}>
                      {observation.commodity}
                    </Text>
                    <Text style={styles.seller}>
                      {observation.market}
                      {observation.district ? ` · ${observation.district}` : ''}
                      {observation.region ? ` · ${observation.region}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.detailPrice}>
                    {observation.currency}{' '}
                    {new Intl.NumberFormat('en-UG', {
                      maximumFractionDigits: 2,
                    }).format(observation.price)}
                    {' / '}
                    {observation.unit}
                  </Text>
                </View>
                <Text style={styles.stock}>
                  {observation.priceType} · {observation.dataType} · Observed{' '}
                  {new Date(observation.date).toLocaleDateString('en-UG')}
                </Text>
              </View>
            ))}

            {priceObservations.length < priceTotal ? (
              <Pressable
                accessibilityRole="button"
                disabled={priceLoading}
                onPress={() => {
                  loadMarketPrices(
                    priceObservations.length,
                    priceSearch,
                    priceType,
                  );
                }}
                style={[
                  styles.primaryButton,
                  priceLoading && styles.disabledButton,
                ]}>
                {priceLoading ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Load more prices ({priceObservations.length} of {priceTotal}
                    )
                  </Text>
                )}
              </Pressable>
            ) : null}

            <Text style={styles.priceSourceNote}>
              Source: World Food Programme food prices via HDX · CC BY-IGO.
            </Text>
          </>
        )}
      </ScrollView>

      <Modal
        visible={basketOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBasketOpen(false)}>
        <View
          style={[styles.modalBackdrop, isWideWeb && styles.webModalBackdrop]}>
          <ScrollView
            style={[styles.modalCard, isWideWeb && styles.webModalCard]}
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled">
            <ModalHeading
              title="Your basket"
              onClose={() => setBasketOpen(false)}
            />
            {basketProducts.length === 0 ? (
              <Text style={styles.detailDescription}>
                Your basket is empty. Add a listing to start an order.
              </Text>
            ) : (
              <>
                {basketProducts.map(product => (
                  <View key={product._id} style={styles.basketLine}>
                    <View style={styles.basketProduct}>
                      <Text style={styles.detailText}>{product.title}</Text>
                      <Text style={styles.stock}>
                        {formatUGX(product.priceUGX)} / {product.unit}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove one ${product.title}`}
                      onPress={() => changeQuantity(product, -1)}
                      style={styles.quantityButton}>
                      <Icon name="minus" size={18} color={colors.primary} />
                    </Pressable>
                    <Text style={styles.basketPrice}>
                      {basket[product._id]} {product.unit}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add one ${product.title}`}
                      onPress={() => changeQuantity(product, 1)}
                      style={styles.quantityButton}>
                      <Icon name="plus" size={18} color={colors.primary} />
                    </Pressable>
                  </View>
                ))}
                <Text style={styles.fieldLabel}>Delivery method</Text>
                {deliveryMethods.map(method => (
                  <Pressable
                    key={method}
                    accessibilityRole="button"
                    accessibilityState={{selected: deliveryMethod === method}}
                    onPress={() => setDeliveryMethod(method)}
                    style={[
                      styles.deliveryOption,
                      deliveryMethod === method &&
                        styles.deliveryOptionSelected,
                    ]}>
                    <Text style={styles.detailText}>{method}</Text>
                  </Pressable>
                ))}
                <Text style={styles.fieldLabel}>Delivery address</Text>
                <TextInput
                  value={deliveryAddress}
                  onChangeText={setDeliveryAddress}
                  placeholder="Village, sub-county, district"
                  placeholderTextColor={colors.secondaryText}
                  style={styles.input}
                  maxLength={500}
                />
                <Text style={styles.fieldLabel}>Recipient phone</Text>
                <TextInput
                  value={contactPhone}
                  onChangeText={setContactPhone}
                  placeholder="+256..."
                  placeholderTextColor={colors.secondaryText}
                  keyboardType="phone-pad"
                  style={styles.input}
                  maxLength={30}
                />
                <View style={styles.totalLine}>
                  <Text style={styles.detailText}>Subtotal estimate</Text>
                  <Text style={styles.detailPrice}>
                    {formatUGX(basketTotal)}
                  </Text>
                </View>
                <Text style={styles.stock}>
                  Delivery estimate is calculated by the server at checkout.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={checkout}
                  disabled={saving}
                  style={[
                    styles.primaryButton,
                    saving && styles.disabledButton,
                  ]}>
                  {saving ? (
                    <ActivityIndicator color={colors.onPrimary} />
                  ) : (
                    <Text style={styles.primaryButtonText}>Place order</Text>
                  )}
                </Pressable>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={listingOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setListingOpen(false)}>
        <View
          style={[styles.modalBackdrop, isWideWeb && styles.webModalBackdrop]}>
          <ScrollView
            style={[styles.modalCard, isWideWeb && styles.webModalCard]}
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled">
            <ModalHeading
              title="Sell harvested produce"
              onClose={() => setListingOpen(false)}
            />
            <Text style={styles.detailDescription}>
              Select one of your harvests. The backend derives the listing title
              and stock from that harvest.
            </Text>
            {harvests.map(harvest => (
              <Pressable
                key={harvest._id}
                accessibilityRole="button"
                accessibilityState={{
                  selected: selectedHarvestId === harvest._id,
                }}
                onPress={() => setSelectedHarvestId(harvest._id)}
                style={[
                  styles.deliveryOption,
                  selectedHarvestId === harvest._id &&
                    styles.deliveryOptionSelected,
                ]}>
                <Text style={styles.detailText}>
                  {typeof harvest.cropId === 'string'
                    ? 'Harvest'
                    : harvest.cropId.cropType}{' '}
                  · {harvest.quantity} {harvest.unit}
                </Text>
              </Pressable>
            ))}
            <Text style={styles.fieldLabel}>Asking price per unit (UGX)</Text>
            <TextInput
              value={askingPrice}
              onChangeText={setAskingPrice}
              placeholder="e.g. 24000"
              placeholderTextColor={colors.secondaryText}
              keyboardType="number-pad"
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              onPress={publishListing}
              disabled={saving}
              style={[styles.primaryButton, saving && styles.disabledButton]}>
              {saving ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Publish listing</Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={productToUpdate !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setProductToUpdate(null)}>
        <View
          style={[styles.modalBackdrop, isWideWeb && styles.webModalBackdrop]}>
          <ScrollView
            style={[styles.modalCard, isWideWeb && styles.webModalCard]}
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled">
            <ModalHeading
              title="Confirm today's supplier offer"
              onClose={() => setProductToUpdate(null)}
            />
            <Text style={styles.detailDescription}>
              Confirm the current price and available quantity so buyers can
              tell when your offer was last checked.
            </Text>
            <Text style={styles.fieldLabel}>
              Price per {productToUpdate?.unit} (UGX)
            </Text>
            <TextInput
              value={offerPriceInput}
              onChangeText={setOfferPriceInput}
              accessibilityLabel="Current offer price in Ugandan shillings"
              keyboardType="number-pad"
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>Available quantity</Text>
            <TextInput
              value={offerStockInput}
              onChangeText={setOfferStockInput}
              accessibilityLabel="Current available quantity"
              keyboardType="number-pad"
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              onPress={confirmOfferPrice}
              disabled={updatingOffer}
              style={[
                styles.primaryButton,
                updatingOffer && styles.disabledButton,
              ]}>
              {updatingOffer ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Confirm today's offer
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={selectedProduct !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedProduct(null)}>
        <View
          style={[styles.modalBackdrop, isWideWeb && styles.webModalBackdrop]}>
          <View style={[styles.modalCard, isWideWeb && styles.webModalCard]}>
            <ModalHeading
              title="Listing details"
              onClose={() => setSelectedProduct(null)}
            />
            {selectedProduct ? (
              <>
                {isDemoProduct(selectedProduct) ? (
                  <View style={styles.demoDetailNotice}>
                    <Text style={styles.demoNoticeTitle}>
                      DEMO · NOT FOR SALE
                    </Text>
                    <Text style={styles.demoNoticeText}>
                      This example listing cannot be added to an order.
                    </Text>
                  </View>
                ) : null}
                <Text style={styles.categoryLabel}>
                  {selectedProduct.category}
                </Text>
                <Text style={styles.detailTitle}>{selectedProduct.title}</Text>
                <Text style={styles.detailDescription}>
                  {selectedProduct.description}
                </Text>
                <Text style={styles.detailText}>
                  Seller: {selectedProduct.sellerName}
                  {selectedProduct.sellerDistrict
                    ? ` · ${selectedProduct.sellerDistrict}`
                    : ''}
                </Text>
                <Text style={styles.detailPrice}>
                  {formatUGX(selectedProduct.priceUGX)} / {selectedProduct.unit}
                </Text>
                <Text style={styles.stock}>
                  Minimum order: {selectedProduct.minOrderQuantity} · In stock:{' '}
                  {selectedProduct.availableStock}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => addMinimumOrder(selectedProduct)}
                  disabled={isDemoProduct(selectedProduct)}
                  style={[
                    styles.primaryButton,
                    isDemoProduct(selectedProduct) && styles.disabledButton,
                  ]}>
                  <Text style={styles.primaryButtonText}>
                    {isDemoProduct(selectedProduct)
                      ? 'Demo listing · ordering disabled'
                      : 'Add minimum quantity to basket'}
                  </Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const ModalHeading = ({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) => (
  <View style={styles.modalHeader}>
    <Text style={styles.modalHeading}>{title}</Text>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Close ${title}`}
      onPress={onClose}>
      <Icon name="close" size={23} color={colors.onSurface} />
    </Pressable>
  </View>
);

const styles = StyleSheet.create({
  safeArea: {flex: 1, backgroundColor: colors.background},
  content: {padding: 18, paddingBottom: 28, gap: 14},
  webContent: {alignSelf: 'center', maxWidth: 1180, width: '100%'},
  header: {alignItems: 'center', flexDirection: 'row', gap: 10},
  headerCopy: {flex: 1},
  title: {color: colors.onBackground, fontSize: 24, fontWeight: '700'},
  subtitle: {color: colors.secondaryText, fontSize: 13, marginTop: 4},
  basketButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 13,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  basketBadge: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    height: 19,
    justifyContent: 'center',
    minWidth: 19,
    paddingHorizontal: 2,
    position: 'absolute',
    right: -5,
    top: -5,
  },
  basketBadgeText: {color: colors.onPrimary, fontSize: 10, fontWeight: '700'},
  notice: {
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 9,
    padding: 12,
  },
  noticeText: {
    color: colors.onBackground,
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
  demoNotice: {
    backgroundColor: colors.warningSoft,
    borderColor: '#F1E3B5',
    borderRadius: 14,
    borderWidth: 1,
    gap: 5,
    padding: 13,
  },
  demoNoticeHeading: {alignItems: 'center', flexDirection: 'row', gap: 7},
  demoNoticeTitle: {
    color: colors.warning,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  demoNoticeText: {color: colors.onBackground, fontSize: 11, lineHeight: 16},
  sectionTabs: {
    backgroundColor: colors.primarySoft,
    borderRadius: 13,
    flexDirection: 'row',
    padding: 4,
  },
  sectionTab: {
    alignItems: 'center',
    borderRadius: 10,
    flex: 1,
    justifyContent: 'center',
    minHeight: 40,
  },
  sectionTabActive: {backgroundColor: colors.surface, elevation: 1},
  sectionTabText: {
    color: colors.secondaryText,
    fontSize: 13,
    fontWeight: '600',
  },
  sectionTabTextActive: {color: colors.primary},
  message: {color: colors.error, fontSize: 13, lineHeight: 19},
  successMessage: {color: colors.primary},
  warningMessage: {color: colors.warning},
  actionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  secondaryButtonText: {color: colors.primary, fontSize: 12, fontWeight: '700'},
  searchBox: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  searchInput: {
    color: colors.onSurface,
    flex: 1,
    fontSize: 14,
    minHeight: 46,
    paddingVertical: 0,
  },
  categoryRow: {gap: 8, paddingRight: 4},
  categoryChip: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  categoryChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryText: {color: colors.secondaryText, fontSize: 12, fontWeight: '600'},
  categoryTextActive: {color: colors.onPrimary},
  sectionTitle: {color: colors.onBackground, fontSize: 17, fontWeight: '700'},
  supplierSection: {gap: 9},
  supplierHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  supplierHint: {color: colors.secondaryText, fontSize: 11},
  supplierRow: {gap: 9, paddingRight: 4},
  supplierCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 9,
    minHeight: 70,
    paddingHorizontal: 10,
    width: 230,
  },
  supplierAvatar: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  supplierInitials: {color: colors.primary, fontSize: 12, fontWeight: '800'},
  supplierCopy: {flex: 1},
  supplierName: {color: colors.onSurface, fontSize: 12, fontWeight: '700'},
  supplierMeta: {color: colors.secondaryText, fontSize: 10, marginTop: 4},
  demoDetailNotice: {
    backgroundColor: colors.warningSoft,
    borderRadius: 11,
    gap: 4,
    padding: 11,
  },
  productCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 15,
    borderWidth: 1,
    gap: 10,
    padding: 13,
  },
  productCardMain: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  offerFooter: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  offerUpdateButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  priceCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 15,
    borderWidth: 1,
    gap: 7,
    padding: 13,
  },
  priceCardHeading: {alignItems: 'center', flexDirection: 'row', gap: 8},
  priceIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  priceSourceNote: {color: colors.secondaryText, fontSize: 11, lineHeight: 16},
  productIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 13,
    height: 50,
    justifyContent: 'center',
    width: 50,
  },
  productInfo: {flex: 1},
  categoryLabel: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  productTitle: {
    color: colors.onSurface,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  seller: {color: colors.secondaryText, fontSize: 11, marginTop: 3},
  priceRow: {alignItems: 'baseline', flexDirection: 'row', marginTop: 8},
  price: {color: colors.primary, fontSize: 14, fontWeight: '700'},
  unit: {color: colors.secondaryText, fontSize: 11, marginLeft: 4},
  stock: {
    color: colors.secondaryText,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },
  addButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 20,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  emptyState: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 15,
    padding: 28,
  },
  emptyTitle: {
    color: colors.onSurface,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 10,
  },
  orderCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 15,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  orderHeading: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  orderNumber: {color: colors.onSurface, fontSize: 14, fontWeight: '700'},
  orderStatus: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'right',
  },
  orderLine: {
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 7,
  },
  trackingList: {gap: 8, marginTop: 2},
  trackingRow: {alignItems: 'flex-start', flexDirection: 'row', gap: 7},
  trackingText: {
    color: colors.secondaryText,
    flex: 1,
    fontSize: 11,
    lineHeight: 17,
  },
  modalBackdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  webModalBackdrop: {
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '90%',
    padding: 22,
  },
  webModalCard: {
    alignSelf: 'center',
    borderRadius: 22,
    maxWidth: 680,
    width: '100%',
  },
  modalContent: {gap: 12, paddingBottom: 32},
  modalHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalHeading: {color: colors.onBackground, fontSize: 18, fontWeight: '700'},
  detailTitle: {color: colors.onBackground, fontSize: 20, fontWeight: '700'},
  detailDescription: {
    color: colors.secondaryText,
    fontSize: 14,
    lineHeight: 21,
  },
  detailText: {color: colors.onSurface, flex: 1, fontSize: 12, lineHeight: 18},
  detailPrice: {color: colors.primary, fontSize: 17, fontWeight: '700'},
  fieldLabel: {
    color: colors.onSurface,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    color: colors.onSurface,
    fontSize: 14,
    minHeight: 46,
    paddingHorizontal: 12,
  },
  deliveryOption: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  deliveryOptionSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  disabledButton: {opacity: 0.6},
  basketLine: {
    alignItems: 'center',
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 12,
  },
  basketProduct: {flex: 1},
  basketPrice: {color: colors.onSurface, fontSize: 12, fontWeight: '700'},
  quantityButton: {
    alignItems: 'center',
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  totalLine: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});

export default MarketplaceScreen;
