import AuthService from 'auth/src/services/AuthService';
import type {AppLanguage} from 'super-app-showcase-sdk';

import {API_BASE_URL} from './apiConfig';
import type {FarmCenter} from './farmApi';
import type {WeatherCurrent, WeatherDaily} from './weatherApi';

const AI_REQUEST_TIMEOUT_MS = 45_000;

export type SoilProfile = {
  texture: string;
  sandPercent: number;
  siltPercent: number;
  clayPercent: number;
  pH: number;
  depth: string;
  source: string;
  cached: boolean;
  caution: string;
};

export type AiContext = {
  farm?: {
    name?: string;
    address?: string;
    district?: string;
    area?: number;
    areaUnit?: string;
    crops?: string[];
  };
  weather?: {
    temperature?: number;
    humidity?: number;
    precipitationProbability?: number;
    precipitation?: number;
    windSpeed?: number;
    forecast?: string;
  };
  soil?: SoilProfile;
};

export type AiChatTurn = {
  role: 'user' | 'model';
  text: string;
};

export type AiImageSubject = 'crop' | 'animal';

const getHeaders = async (): Promise<Record<string, string>> => {
  const token = await AuthService.shared.getCredentials();
  if (!token) {
    throw new Error('Please sign in again to use the farming assistant.');
  }
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
};

const readData = async <T>(response: Response): Promise<T> => {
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
      typeof message === 'string'
        ? message
        : `Request failed with status ${response.status}.`,
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('success' in body) ||
    body.success !== true ||
    !('data' in body)
  ) {
    throw new Error('Server returned an invalid assistant response.');
  }
  return body.data as T;
};

const requestAiData = async <T>(
  request: (signal: NonNullable<RequestInit['signal']>) => Promise<T>,
): Promise<T> => {
  const controller = new AbortController();
  const signal = controller.signal as NonNullable<RequestInit['signal']>;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, AI_REQUEST_TIMEOUT_MS);

  try {
    return await request(signal);
  } catch (error) {
    if (timedOut) {
      throw new Error(
        'The AI request timed out. Check your connection and try again.',
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

export const getSoilProfile = async (
  center: FarmCenter,
): Promise<SoilProfile> => {
  const headers = await getHeaders();
  const params = new URLSearchParams({
    latitude: String(center.latitude),
    longitude: String(center.longitude),
  });
  return requestAiData(async signal => {
    const response = await fetch(`${API_BASE_URL}/ai/soil?${params}`, {
      method: 'GET',
      headers,
      signal,
    });
    return readData<SoilProfile>(response);
  });
};

export const getDailyFarmAdvice = async (
  context: AiContext,
  language: AppLanguage = 'en',
): Promise<{advice: string; model: string}> => {
  const headers = await getHeaders();
  return requestAiData(async signal => {
    const response = await fetch(`${API_BASE_URL}/ai/advice`, {
      method: 'POST',
      headers,
      body: JSON.stringify({context, language}),
      signal,
    });
    return readData(response);
  });
};

export const askFarmAssistant = async ({
  message,
  history,
  context,
  language,
}: {
  message: string;
  history: AiChatTurn[];
  context: AiContext;
  language: AppLanguage;
}): Promise<{reply: string; model: string}> => {
  const headers = await getHeaders();
  return requestAiData(async signal => {
    const response = await fetch(`${API_BASE_URL}/ai/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message,
        history: history.slice(-8),
        context,
        language,
      }),
      signal,
    });
    return readData(response);
  });
};

export const assessFarmImage = async ({
  imageBase64,
  mimeType,
  subject,
  note,
  context,
  language,
}: {
  imageBase64: string;
  mimeType: string;
  subject: AiImageSubject;
  note: string;
  context: AiContext;
  language: AppLanguage;
}): Promise<{assessment: string; model: string}> => {
  const headers = await getHeaders();
  return requestAiData(async signal => {
    const response = await fetch(`${API_BASE_URL}/ai/diagnose`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        imageBase64,
        mimeType,
        subject,
        note,
        context,
        language,
      }),
      signal,
    });
    return readData(response);
  });
};

export const buildWeatherContext = (
  current?: WeatherCurrent | null,
  today?: WeatherDaily,
) => {
  if (!current && !today) {
    return undefined;
  }
  return {
    temperature: current?.temperature,
    humidity: current?.humidity,
    precipitationProbability:
      today?.precipitationProbabilityMax ?? current?.precipitationProbability,
    precipitation: today?.precipitationSum ?? current?.precipitation,
    windSpeed: today?.windSpeed10mMax ?? current?.windSpeed,
    forecast:
      today?.weatherCode !== undefined
        ? `Weather code ${today.weatherCode}; high ${today.temperature2mMax ?? 'unknown'}°C, low ${today.temperature2mMin ?? 'unknown'}°C.`
        : undefined,
  };
};
