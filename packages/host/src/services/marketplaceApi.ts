import AuthService from 'auth/src/services/AuthService';
import {API_BASE_URL} from './apiConfig';

export type ProductCategory =
  'Produce' | 'Fertilizers' | 'Input & Seeds' | 'Tools & Equipment';

export type MarketplaceProduct = {
  _id: string;
  title: string;
  category: ProductCategory;
  subCategory: string;
  priceUGX: number;
  unit: string;
  minOrderQuantity: number;
  availableStock: number;
  sellerName: string;
  sellerDistrict: string;
  sellerVerified?: boolean;
  isOwner?: boolean;
  priceUpdatedAt?: string;
  createdAt?: string;
  imageUrl: string;
  description: string;
  deliveryOptions: string[];
};

export type OrderItem = {
  productId: string;
  title: string;
  unit: string;
  quantity: number;
  priceUGX: number;
};

export type MarketplaceOrder = {
  _id: string;
  orderNumber: string;
  items: OrderItem[];
  subtotalUGX: number;
  totalAmountUGX: number;
  deliveryMethod: 'Boda Express' | 'Truck Freight' | 'Cooperative Depot Pickup';
  deliveryFeeUGX: number;
  deliveryAddress: string;
  contactPhone: string;
  status:
    | 'Pending Confirmation'
    | 'Confirmed'
    | 'Processing & Packaging'
    | 'Dispatched / In Transit'
    | 'Delivered'
    | 'Cancelled';
  estimatedDeliveryDate?: string;
  transporterName?: string;
  transporterPhone?: string;
  trackingUpdates: Array<{
    status: string;
    timestamp: string;
    location: string;
  }>;
  createdAt: string;
};

export type PlaceOrderInput = {
  items: Array<{productId: string; quantity: number}>;
  deliveryMethod: MarketplaceOrder['deliveryMethod'];
  deliveryAddress: string;
  contactPhone: string;
};

const request = async <T>(
  path: string,
  method: string,
  payload?: unknown,
  additionalHeaders: Record<string, string> = {},
): Promise<T> => {
  const token = await AuthService.shared.getCredentials();
  if (!token) {
    throw new Error('Authentication required. Please sign in again.');
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...additionalHeaders,
    },
    ...(payload === undefined ? {} : {body: JSON.stringify(payload)}),
  });
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error(
      `Server returned an invalid response (${response.status}).`,
    );
  }
  if (
    !response.ok ||
    typeof result !== 'object' ||
    result === null ||
    !('success' in result) ||
    result.success !== true ||
    !('data' in result)
  ) {
    const message =
      typeof result === 'object' &&
      result !== null &&
      'message' in result &&
      typeof result.message === 'string'
        ? result.message
        : `Request failed with status ${response.status}.`;
    throw new Error(message);
  }
  return result.data as T;
};

export const getMarketplaceProducts = (
  search = '',
  category?: ProductCategory,
) => {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (category) params.set('category', category);
  const query = params.toString();
  return request<MarketplaceProduct[]>(
    `/marketplace/products${query ? `?${query}` : ''}`,
    'GET',
  );
};

export const createMarketplaceListing = (input: {
  harvestId: string;
  priceUGX: number;
}) => request<MarketplaceProduct>('/marketplace/products', 'POST', input);

export const updateMarketplaceListing = (
  productId: string,
  input: {priceUGX: number; availableStock: number},
) =>
  request<MarketplaceProduct>(
    `/marketplace/products/${encodeURIComponent(productId)}`,
    'PUT',
    input,
  );

export const placeMarketplaceOrder = (
  input: PlaceOrderInput,
  idempotencyKey: string,
) =>
  request<MarketplaceOrder>('/marketplace/orders', 'POST', input, {
    'Idempotency-Key': idempotencyKey,
  });

export const getMarketplaceOrders = () =>
  request<MarketplaceOrder[]>('/marketplace/orders', 'GET');
