import {
  login,
  register,
  requestPinReset,
  resetPin,
  verifyForgotPinOtp,
} from '../../../auth/src/services/AuthApi';
import {API_BASE_URL} from '../../../auth/src/services/apiConfig';

const fetchMock = jest.fn();

describe('authentication API', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it('uses the login and registration endpoints and validates session tokens', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {token: 'session-token', user: {firstName: 'Ada'}},
      }),
    });

    await expect(login('+256700123456', '1234')).resolves.toEqual({
      token: 'session-token',
      user: {firstName: 'Ada'},
    });
    expect(fetchMock).toHaveBeenNthCalledWith(1, `${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        phoneNumber: '+256700123456',
        pin: '1234',
      }),
    });

    await register({
      phoneNumber: '+256700123456',
      pin: '1234',
      firstName: 'Ada',
      lastName: 'Farmer',
      email: '',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `${API_BASE_URL}/auth/register`,
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          phoneNumber: '+256700123456',
          pin: '1234',
          firstName: 'Ada',
          lastName: 'Farmer',
          email: '',
        }),
      },
    );
  });

  it('connects all PIN recovery steps and surfaces backend errors', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({success: true, data: {}}),
    });

    await requestPinReset('+256700123456');
    await verifyForgotPinOtp('+256700123456', '123456');
    await resetPin('+256700123456', '5678');

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      expect.stringContaining('/auth/forgot-pin'),
      expect.stringContaining('/auth/verify-forgot-pin-otp'),
      expect.stringContaining('/auth/reset-pin'),
    ]);

    fetchMock.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({success: false, message: 'Invalid OTP.'}),
    });
    await expect(verifyForgotPinOtp('+256700123456', '000000')).rejects.toThrow(
      'Invalid OTP.',
    );
  });

  it('surfaces an HTTP 403 response when the browser can read it', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({
        success: false,
        message: 'Access denied.',
      }),
    });

    await expect(login('+256700123456', '1234')).rejects.toThrow(
      'Access denied.',
    );
  });

  it('propagates network failures for the sign-in screen to handle', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network unavailable.'));

    await expect(login('+256700123456', '1234')).rejects.toThrow(
      'Network unavailable.',
    );
  });
});
