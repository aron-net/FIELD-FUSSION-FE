import AuthService from './AuthService';

import {API_BASE_URL} from './apiConfig';

export type UserProfile = {
  id?: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string;
  role?: string;
  isActive?: boolean;
};

type UserEnvelope = {
  success?: unknown;
  message?: unknown;
  data?: unknown;
};

export class UserApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'UserApiError';
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const token = await AuthService.shared.getCredentials();
  if (!token) {
    throw new Error('Please sign in again to view your profile.');
  }

  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
};

const readUser = async (response: Response): Promise<UserProfile> => {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new UserApiError(
      `Server returned an invalid response (${response.status}).`,
      response.status,
    );
  }

  const envelope = isRecord(body) ? (body as UserEnvelope) : null;
  if (!response.ok || envelope?.success !== true) {
    throw new UserApiError(
      typeof envelope?.message === 'string'
        ? envelope.message
        : `Profile request failed with status ${response.status}.`,
      response.status,
    );
  }

  const data = envelope.data;
  const user = isRecord(data) ? data.user : null;
  if (
    !isRecord(user) ||
    typeof user.firstName !== 'string' ||
    typeof user.lastName !== 'string' ||
    typeof user.phoneNumber !== 'string'
  ) {
    throw new Error('Server returned an invalid user profile.');
  }

  return {
    id: typeof user.id === 'string' ? user.id : undefined,
    firstName: user.firstName,
    lastName: user.lastName,
    phoneNumber: user.phoneNumber,
    email: typeof user.email === 'string' ? user.email : '',
    role: typeof user.role === 'string' ? user.role : undefined,
    isActive: typeof user.isActive === 'boolean' ? user.isActive : undefined,
  };
};

export const getCurrentUser = async (): Promise<UserProfile> => {
  const response = await fetch(`${API_BASE_URL}/users/me`, {
    method: 'GET',
    headers: await getAuthHeaders(),
  });
  return readUser(response);
};

export const updateCurrentUser = async (
  profile: Pick<UserProfile, 'firstName' | 'lastName' | 'email'>,
): Promise<UserProfile> => {
  const response = await fetch(`${API_BASE_URL}/users/me`, {
    method: 'PUT',
    headers: await getAuthHeaders(),
    body: JSON.stringify(profile),
  });
  return readUser(response);
};
