import React from 'react';
import {Platform} from 'react-native';
import renderer, {act, type ReactTestRenderer} from 'react-test-renderer';

import AuthProvider, {
  type AuthProviderRenderData,
} from '../../../auth/src/providers/AuthProvider';
import AuthService from '../../../auth/src/services/AuthService';
import {
  getCurrentUser,
  UserApiError,
  type UserProfile,
} from '../../../auth/src/services/UserApi';

jest.mock('../../../auth/src/services/AuthService', () => ({
  __esModule: true,
  default: {
    shared: {
      getCredentials: jest.fn(),
      setSession: jest.fn(),
      removeCredentials: jest.fn(),
    },
  },
}));

jest.mock('../../../auth/src/services/UserApi', () => {
  const actual = jest.requireActual('../../../auth/src/services/UserApi');
  return {...actual, getCurrentUser: jest.fn()};
});

const mockGetCredentials = jest.mocked(AuthService.shared.getCredentials);
const mockRemoveCredentials = jest.mocked(AuthService.shared.removeCredentials);
const mockGetCurrentUser = jest.mocked(getCurrentUser);

const user: UserProfile = {
  id: 'account-1',
  firstName: 'Test',
  lastName: 'Farmer',
  phoneNumber: '+256700000000',
  email: '',
};

const flushPromises = async () => {
  for (let index = 0; index < 8; index += 1) {
    await Promise.resolve();
  }
};

const mountProvider = async () => {
  let latestState: AuthProviderRenderData | undefined;
  let tree: ReactTestRenderer;

  await act(async () => {
    tree = renderer.create(
      <AuthProvider>
        {state => {
          latestState = state;
          return null;
        }}
      </AuthProvider>,
    );
    await flushPromises();
  });

  return {
    getState: () => {
      if (!latestState) {
        throw new Error('Auth provider did not render.');
      }
      return latestState;
    },
    unmount: () => act(() => tree.unmount()),
  };
};

describe('browser authentication restoration', () => {
  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'web',
    });
    mockGetCredentials.mockReset().mockResolvedValue('synthetic-token');
    mockRemoveCredentials.mockReset().mockResolvedValue();
    mockGetCurrentUser.mockReset().mockResolvedValue(user);
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'ios',
    });
  });

  it('requires sign-in when no saved credentials exist', async () => {
    mockGetCredentials.mockResolvedValue(null);

    const mounted = await mountProvider();

    expect(mounted.getState()).toMatchObject({
      isLoading: false,
      isSignout: true,
      isSessionUnverified: false,
    });
    expect(mockGetCurrentUser).not.toHaveBeenCalled();
    mounted.unmount();
  });

  it('restores a session only after the user endpoint confirms it', async () => {
    const mounted = await mountProvider();

    expect(mockGetCurrentUser).toHaveBeenCalledTimes(1);
    expect(mounted.getState()).toMatchObject({
      isLoading: false,
      isSignout: false,
      isSessionUnverified: false,
    });
    expect(mockRemoveCredentials).not.toHaveBeenCalled();
    mounted.unmount();
  });

  it.each([401, 403])(
    'clears credentials after a confirmed HTTP %i response',
    async status => {
      mockGetCurrentUser.mockRejectedValue(
        new UserApiError('Session rejected.', status),
      );

      const mounted = await mountProvider();

      expect(mockRemoveCredentials).toHaveBeenCalledTimes(1);
      expect(mounted.getState()).toMatchObject({
        isLoading: false,
        isSignout: true,
        isSessionUnverified: false,
      });
      mounted.unmount();
    },
  );

  it('preserves credentials and allows retry after a temporary network error', async () => {
    mockGetCurrentUser
      .mockRejectedValueOnce(new TypeError('Network unavailable.'))
      .mockResolvedValueOnce(user);

    const mounted = await mountProvider();

    expect(mounted.getState()).toMatchObject({
      isLoading: false,
      isSignout: false,
      isSessionUnverified: true,
    });
    expect(mockRemoveCredentials).not.toHaveBeenCalled();

    await act(async () => {
      await mounted.getState().retrySessionRestore();
    });

    expect(mounted.getState()).toMatchObject({
      isLoading: false,
      isSignout: false,
      isSessionUnverified: false,
    });
    expect(mockGetCurrentUser).toHaveBeenCalledTimes(2);
    mounted.unmount();
  });

  it('shares an active restoration attempt instead of issuing duplicates', async () => {
    let resolveUser: ((value: UserProfile) => void) | undefined;
    mockGetCurrentUser.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveUser = resolve;
        }),
    );

    const mounted = await mountProvider();
    const firstAttempt = mounted.getState().retrySessionRestore();
    const secondAttempt = mounted.getState().retrySessionRestore();

    expect(firstAttempt).toBe(secondAttempt);
    expect(mockGetCurrentUser).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveUser?.(user);
      await firstAttempt;
    });

    expect(mounted.getState().isSessionUnverified).toBe(false);
    mounted.unmount();
  });

  it('keeps native restoration on its existing keychain-only path', async () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });

    try {
      const mounted = await mountProvider();

      expect(mockGetCurrentUser).not.toHaveBeenCalled();
      expect(mounted.getState()).toMatchObject({
        isLoading: false,
        isSignout: false,
        isSessionUnverified: false,
      });
      mounted.unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', {
        configurable: true,
        value: 'web',
      });
    }
  });
});
