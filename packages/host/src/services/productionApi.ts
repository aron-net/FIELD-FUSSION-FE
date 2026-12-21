import AuthService from 'auth/src/services/AuthService';
import {API_BASE_URL} from './apiConfig';
import type {Farm} from './farmApi';

type PopulatedFarm = string | Pick<Farm, '_id' | 'name'>;
type PopulatedCrop = string | { _id: string; cropType: string };

export type Crop = {
  _id: string;
  farmId: PopulatedFarm;
  cropType: string;
  variety: string;
  plantedDate: string;
  expectedHarvestDate?: string;
  areaAcres: number;
  stage: string;
  stageProgressPercent: number;
  healthStatus: string;
  healthNotes: string;
  estimatedYieldKg: number;
  fertilizerUsed: string;
  sprayHistory: string[];
  createdAt: string;
};

export type FarmActivity = {
  _id: string;
  farmId: PopulatedFarm;
  cropId?: PopulatedCrop | null;
  type: string;
  title: string;
  date: string;
  laborCount: number;
  laborCostUGX: number;
  inputCostUGX: number;
  notes: string;
  status: 'Completed' | 'Scheduled' | 'In Progress';
};

export type Harvest = {
  _id: string;
  farmId: PopulatedFarm;
  cropId: PopulatedCrop;
  harvestDate: string;
  quantity: number;
  unit: string;
  totalWeightKg: number;
  grade: string;
  storageLocation: string;
  estimatedPricePerUnitUGX: number;
  totalEstimatedValueUGX: number;
  buyerName: string;
  soldStatus: 'Stored' | 'Partially Sold' | 'Fully Sold';
  notes: string;
};

export type CreateCropInput = {
  farmId: string;
  cropType: string;
  variety?: string;
  plantedDate: string;
  expectedHarvestDate?: string;
  areaAcres: number;
  stage?: string;
  fertilizerUsed?: string;
};

export type CreateActivityInput = {
  farmId: string;
  cropId?: string;
  type: string;
  title: string;
  date: string;
  laborCount?: number;
  laborCostUGX?: number;
  inputCostUGX?: number;
  notes?: string;
  status?: FarmActivity['status'];
};

export type CreateHarvestInput = {
  farmId: string;
  cropId: string;
  harvestDate: string;
  quantity: number;
  unit: string;
  totalWeightKg: number;
  grade?: string;
  storageLocation?: string;
  estimatedPricePerUnitUGX?: number;
  buyerName?: string;
  soldStatus?: Harvest['soldStatus'];
  notes?: string;
};

const request = async <T>(path: string, method: string, payload?: unknown): Promise<T> => {
  const token = await AuthService.shared.getCredentials();
  if (!token) {
    throw new Error('Authentication required. Please sign in again.');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    ...(payload === undefined ? {} : {body: JSON.stringify(payload)}),
  });

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error(`Server returned an invalid response (${response.status}).`);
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

export const getCrops = (farmId?: string) =>
  request<Crop[]>(`/crops${farmId ? `?farmId=${encodeURIComponent(farmId)}` : ''}`, 'GET');

export const createCrop = (input: CreateCropInput) =>
  request<Crop>('/crops', 'POST', input);

export const getActivities = (farmId?: string) =>
  request<FarmActivity[]>(
    `/activities${farmId ? `?farmId=${encodeURIComponent(farmId)}` : ''}`,
    'GET',
  );

export const createActivity = (input: CreateActivityInput) =>
  request<FarmActivity>('/activities', 'POST', input);

export const getHarvests = (farmId?: string) =>
  request<Harvest[]>(
    `/harvests${farmId ? `?farmId=${encodeURIComponent(farmId)}` : ''}`,
    'GET',
  );

export const createHarvest = (input: CreateHarvestInput) =>
  request<Harvest>('/harvests', 'POST', input);

export const getFarmId = (farm: PopulatedFarm) =>
  typeof farm === 'string' ? farm : farm._id;

export const getFarmName = (farm: PopulatedFarm) =>
  typeof farm === 'string' ? farm : farm.name;

export const getCropId = (crop: PopulatedCrop) =>
  typeof crop === 'string' ? crop : crop._id;

export const getCropName = (crop: PopulatedCrop) =>
  typeof crop === 'string' ? crop : crop.cropType;
