import AuthService from '../../../auth/src/services/AuthService';
import {
  getCurrentUser,
  updateCurrentUser,
} from '../../../auth/src/services/UserApi';
import {API_BASE_URL} from '../../../auth/src/services/apiConfig';

jest.mock('../../../auth/src/services/AuthService', () => ({
  __esModule: true,
  default: {
    shared: {
      getCredentials: jest.fn(async () => 'test-token'),
      removeCredentials: jest.fn(),
    },
  },
}));

const fetchMock = jest.fn();

describe('user profile API', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
    jest
      .mocked(AuthService.shared.getCredentials)
      .mockReset()
      .mockResolvedValue('test-token');
    jest.mocked(AuthService.shared.removeCredentials).mockReset();
  });

  it('loads the authenticated user profile', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          user: {
            id: 'user-1',
            firstName: 'Ada',
            lastName: 'Farmer',
            phoneNumber: '+256700123456',
            email: 'ada@example.com',
          },
        },
      }),
    });

    await expect(getCurrentUser()).resolves.toMatchObject({
      id: 'user-1',
      firstName: 'Ada',
      email: 'ada@example.com',
    });
    expect(fetchMock).toHaveBeenCalledWith(`${API_BASE_URL}/users/me`, {
      method: 'GET',
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
    });
    expect(AuthService.shared.getCredentials).toHaveBeenCalled();
  });

  it('updates the editable profile fields and reports API errors', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          user: {
            firstName: 'Ada',
            lastName: 'Farmer',
            phoneNumber: '+256700123456',
            email: '',
          },
        },
      }),
    });

    await updateCurrentUser({
      firstName: 'Ada',
      lastName: 'Farmer',
      email: '',
    });
    expect(fetchMock.mock.calls[0]).toEqual([
      `${API_BASE_URL}/users/me`,
      {
        method: 'PUT',
        headers: {
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          firstName: 'Ada',
          lastName: 'Farmer',
          email: '',
        }),
      },
    ]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      firstName: 'Ada',
      lastName: 'Farmer',
      email: '',
    });

    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({success: false, message: 'Invalid token.'}),
    });
    await expect(getCurrentUser()).rejects.toThrow('Invalid token.');
    await expect(getCurrentUser()).rejects.toMatchObject({status: 401});
    expect(AuthService.shared.removeCredentials).not.toHaveBeenCalled();
  });

  it('propagates network failures without clearing the locally stored token', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network unavailable.'));

    await expect(getCurrentUser()).rejects.toThrow('Network unavailable.');
    await expect(AuthService.shared.getCredentials()).resolves.toBe(
      'test-token',
    );
    expect(AuthService.shared.removeCredentials).not.toHaveBeenCalled();
  });
});
