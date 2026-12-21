describe('browser keychain adapter', () => {
  const sessionValues = new Map();
  const localValues = new Map();
  const sessionStorage = {
    getItem: jest.fn(key => sessionValues.get(key) ?? null),
    setItem: jest.fn((key, value) => sessionValues.set(key, value)),
    removeItem: jest.fn(key => sessionValues.delete(key)),
  };
  const localStorage = {
    getItem: jest.fn(key => localValues.get(key) ?? null),
    setItem: jest.fn((key, value) => localValues.set(key, value)),
    removeItem: jest.fn(key => localValues.delete(key)),
  };
  const dispatchEvent = jest.fn();

  beforeEach(() => {
    jest.resetModules();
    sessionStorage.getItem.mockReset();
    sessionStorage.setItem.mockReset();
    sessionStorage.removeItem.mockReset();
    localStorage.getItem.mockReset();
    localStorage.setItem.mockReset();
    localStorage.removeItem.mockReset();
    sessionStorage.getItem.mockImplementation(
      key => sessionValues.get(key) ?? null,
    );
    sessionStorage.setItem.mockImplementation((key, value) =>
      sessionValues.set(key, value),
    );
    sessionStorage.removeItem.mockImplementation(key =>
      sessionValues.delete(key),
    );
    localStorage.getItem.mockImplementation(
      key => localValues.get(key) ?? null,
    );
    localStorage.setItem.mockImplementation((key, value) =>
      localValues.set(key, value),
    );
    localStorage.removeItem.mockImplementation(key => localValues.delete(key));
    sessionValues.clear();
    localValues.clear();
    dispatchEvent.mockReset();
    global.window = {sessionStorage, localStorage, dispatchEvent};
  });

  afterEach(() => {
    delete global.window;
  });

  it('restores a tab session without persisting PIN fields or using localStorage', async () => {
    const keychain = require('./keychain');
    const credentials = JSON.stringify({
      token: 'test-token',
      pin: 'top-level-pin',
      user: {
        id: 'farmer-1',
        firstName: 'Test',
        pin: 'profile-pin',
        profile: {transactionPin: 'transaction-pin', district: 'Lira'},
      },
    });

    await keychain.setGenericPassword('ezyfarm', credentials, {
      service: 'ezyfarm.auth',
    });

    const serializedSession = sessionValues.get(
      '@ezyfarm/keychain/ezyfarm.auth',
    );
    expect(JSON.parse(serializedSession)).toEqual({
      username: 'ezyfarm',
      token: 'test-token',
      user: {
        id: 'farmer-1',
        firstName: 'Test',
        profile: {district: 'Lira'},
      },
    });
    expect(serializedSession).not.toContain('top-level-pin');
    expect(serializedSession).not.toContain('profile-pin');
    expect(serializedSession).not.toContain('transaction-pin');
    expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
    expect(localStorage.setItem).not.toHaveBeenCalled();

    await expect(
      keychain.getGenericPassword({service: 'ezyfarm.auth'}),
    ).resolves.toMatchObject({
      username: 'ezyfarm',
      password: JSON.stringify({
        token: 'test-token',
        user: {
          id: 'farmer-1',
          firstName: 'Test',
          profile: {district: 'Lira'},
        },
      }),
    });

    jest.resetModules();
    const reloadedKeychain = require('./keychain');
    await expect(
      reloadedKeychain.getGenericPassword({service: 'ezyfarm.auth'}),
    ).resolves.toMatchObject({
      username: 'ezyfarm',
      password: expect.stringContaining('"token":"test-token"'),
    });
    expect(dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({type: 'ezyfarm:auth-change'}),
    );
    expect(dispatchEvent.mock.calls[0][0]).not.toHaveProperty('detail');
  });

  it('notifies browser observers when authentication is removed', async () => {
    const keychain = require('./keychain');

    await keychain.resetGenericPassword({service: 'ezyfarm.auth'});

    expect(dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({type: 'ezyfarm:auth-change'}),
    );
    expect(sessionStorage.removeItem).toHaveBeenCalledWith(
      '@ezyfarm/keychain/ezyfarm.auth',
    );
    expect(localStorage.removeItem).not.toHaveBeenCalled();
  });
});
