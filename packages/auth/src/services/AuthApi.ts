import {API_BASE_URL} from './apiConfig';

export type AuthSession = {
  token: string;
  user?: unknown;
};

type ApiEnvelope = {
  success?: unknown;
  message?: unknown;
  data?: unknown;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const request = async (path: string, body: Record<string, string>) => {
  const response = await fetch(`${API_BASE_URL}/auth/${path}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });

  let result: ApiEnvelope;
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new Error(
      `Server returned an invalid response (${response.status}).`,
    );
  }
  if (!isRecord(json)) {
    throw new Error(
      `Server returned an invalid response (${response.status}).`,
    );
  }
  result = json;

  if (!response.ok || result.success !== true) {
    throw new Error(
      typeof result.message === 'string'
        ? result.message
        : `Request failed with status ${response.status}.`,
    );
  }

  return result.data;
};

const requestSession = async (
  path: 'login' | 'register',
  body: Record<string, string>,
): Promise<AuthSession> => {
  const data = await request(path, body);
  if (
    !isRecord(data) ||
    typeof data.token !== 'string' ||
    data.token.length === 0
  ) {
    throw new Error('The server did not return a valid sign-in session.');
  }

  return {
    token: data.token,
    user: data.user,
  };
};

export const login = (phoneNumber: string, pin: string) =>
  requestSession('login', {phoneNumber, pin});

export const register = (data: {
  phoneNumber: string;
  pin: string;
  firstName: string;
  lastName: string;
  email: string;
}) => requestSession('register', data);

export const requestPinReset = (phoneNumber: string) =>
  request('forgot-pin', {phoneNumber});

export const verifyForgotPinOtp = (phoneNumber: string, otp: string) =>
  request('verify-forgot-pin-otp', {phoneNumber, otp});

export const resetPin = (phoneNumber: string, newPin: string) =>
  request('reset-pin', {phoneNumber, newPin});
