const AUTH_SERVICE = 'ezyfarm.auth';
const memoryCredentials = new Map();
const sessionKey = service => `@ezyfarm/keychain/${service}`;

const getService = options => options?.service || 'default';

const isRecord = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isSensitiveProfileField = fieldName => {
  const normalizedName = fieldName.replace(/[^a-z]/gi, '').toLowerCase();
  return (
    normalizedName.startsWith('pin') ||
    normalizedName.endsWith('pin') ||
    normalizedName.includes('password') ||
    normalizedName.includes('passcode')
  );
};

const sanitizeProfile = value => {
  if (Array.isArray(value)) {
    return value.map(sanitizeProfile);
  }
  if (!isRecord(value)) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([fieldName]) => !isSensitiveProfileField(fieldName))
      .map(([fieldName, fieldValue]) => [
        fieldName,
        sanitizeProfile(fieldValue),
      ]),
  );
};

const normalizeAuthPayload = value => {
  if (!isRecord(value) || typeof value.token !== 'string' || !value.token) {
    throw new Error('Browser auth session is invalid.');
  }

  return {
    token: value.token,
    user: isRecord(value.user) ? sanitizeProfile(value.user) : null,
  };
};

const parseAuthPassword = password => {
  let authPayload;
  try {
    authPayload = JSON.parse(password);
  } catch {
    throw new Error('Browser auth credentials are invalid.');
  }
  return normalizeAuthPayload(authPayload);
};

const notifyAuthChange = () => {
  if (
    typeof window !== 'undefined' &&
    typeof window.dispatchEvent === 'function' &&
    typeof Event === 'function'
  ) {
    window.dispatchEvent(new Event('ezyfarm:auth-change'));
  }
};

export const getGenericPassword = async options => {
  const service = getService(options);
  if (service === AUTH_SERVICE) {
    const memoryCredential = memoryCredentials.get(service);
    if (memoryCredential) {
      return memoryCredential;
    }

    const serializedAuth = window.sessionStorage.getItem(sessionKey(service));
    if (!serializedAuth) {
      return false;
    }

    let storedAuth;
    try {
      storedAuth = normalizeAuthPayload(JSON.parse(serializedAuth));
    } catch (error) {
      window.sessionStorage.removeItem(sessionKey(service));
      throw error;
    }

    const credentials = {
      username: 'ezyfarm',
      password: JSON.stringify(storedAuth),
      service,
    };
    memoryCredentials.set(service, credentials);
    return credentials;
  }

  const stored = window.sessionStorage.getItem(sessionKey(service));
  return stored ? JSON.parse(stored) : false;
};

export const setGenericPassword = async (username, password, options) => {
  const service = getService(options);
  const credentials = {username, password, service};

  if (service === AUTH_SERVICE) {
    const storedAuth = parseAuthPassword(password);
    const safeCredentials = {
      ...credentials,
      password: JSON.stringify(storedAuth),
    };
    window.sessionStorage.setItem(
      sessionKey(service),
      JSON.stringify({username, ...storedAuth}),
    );
    memoryCredentials.set(service, safeCredentials);
    notifyAuthChange();
  } else {
    window.sessionStorage.setItem(
      sessionKey(service),
      JSON.stringify(credentials),
    );
  }

  return true;
};

export const resetGenericPassword = async options => {
  const service = getService(options);
  if (service === AUTH_SERVICE) {
    memoryCredentials.delete(service);
    window.sessionStorage.removeItem(sessionKey(service));
    notifyAuthChange();
  } else {
    window.sessionStorage.removeItem(sessionKey(service));
  }

  return true;
};
