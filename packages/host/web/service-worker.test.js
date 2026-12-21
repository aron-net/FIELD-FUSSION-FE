const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {Request, Response} = globalThis;
const manifestPath = path.join(__dirname, 'manifest.webmanifest');
const serviceWorkerPath = path.join(__dirname, 'service-worker.js');
const iconDirectory = path.join(__dirname, 'icons');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const createServiceWorker = (initialCacheNames = []) => {
  const listeners = new Map();
  const cacheNames = new Set(initialCacheNames);
  const cacheContents = new Map();
  const deletedCaches = [];
  const indexedDB = {
    deleteDatabase: jest.fn(),
    open: jest.fn(),
  };
  const worker = {
    clients: {claim: jest.fn(async () => {})},
    indexedDB,
    registration: {scope: 'https://field-fussion.test/app/'},
    skipWaiting: jest.fn(async () => {}),
    FIELD_FUSSION_PWA_CONFIG: {
      cacheVersion: 'test-version',
      precacheAssets: [
        'index.html',
        'manifest.webmanifest',
        'offline.html',
        'icons/icon-192.png',
        'assets/main.test.js',
      ],
    },
    addEventListener: jest.fn((name, listener) => {
      listeners.set(name, listener);
    }),
  };
  const caches = {
    open: jest.fn(async name => {
      cacheNames.add(name);
      if (!cacheContents.has(name)) {
        cacheContents.set(name, new Map());
      }
      const contents = cacheContents.get(name);
      return {
        addAll: jest.fn(async requests => {
          for (const request of requests) {
            contents.set(request.url, new Response('cached shell asset'));
          }
        }),
        match: jest.fn(async request => {
          const key = typeof request === 'string' ? request : request.url;
          return contents.get(key);
        }),
      };
    }),
    keys: jest.fn(async () => [...cacheNames]),
    delete: jest.fn(async name => {
      deletedCaches.push(name);
      cacheNames.delete(name);
      return true;
    }),
  };
  const source = fs.readFileSync(serviceWorkerPath, 'utf8');

  vm.runInNewContext(source, {
    URL,
    Request,
    Response,
    caches,
    fetch: jest.fn(async () => {
      throw new Error('Network unavailable');
    }),
    indexedDB,
    self: worker,
  });

  return {
    cacheContents,
    cacheNames,
    caches,
    deletedCaches,
    indexedDB,
    listeners,
    worker,
  };
};

describe('FIELD FUSSION PWA static configuration', () => {
  it('declares a standalone FIELD FUSSION app and root-relative icons', () => {
    expect(manifest).toMatchObject({
      name: 'FIELD FUSSION',
      short_name: 'FIELD FUSSION',
      start_url: './',
      scope: './',
      display: 'standalone',
      orientation: 'any',
      theme_color: '#163D31',
      background_color: '#F5F7F1',
    });

    for (const icon of manifest.icons) {
      expect(icon.src.startsWith('./icons/')).toBe(true);
      const iconBytes = fs.readFileSync(
        path.join(iconDirectory, path.basename(icon.src)),
      );
      expect(iconBytes.readUInt32BE(16)).toBe(Number(icon.sizes.split('x')[0]));
      expect(iconBytes.readUInt32BE(20)).toBe(Number(icon.sizes.split('x')[1]));
    }
    expect(
      manifest.icons.filter(icon => icon.purpose === 'maskable'),
    ).toHaveLength(2);
  });
});

describe('FIELD FUSSION service worker', () => {
  it('precaches only the static build shell and assets during installation', async () => {
    const runtime = createServiceWorker();
    let installPromise;
    runtime.listeners.get('install')({
      waitUntil: promise => {
        installPromise = promise;
      },
    });
    await installPromise;

    const precachedUrls = [...runtime.cacheContents.values()][0];
    expect([...precachedUrls.keys()]).toEqual(
      expect.arrayContaining([
        'https://field-fussion.test/app/index.html',
        'https://field-fussion.test/app/manifest.webmanifest',
        'https://field-fussion.test/app/offline.html',
        'https://field-fussion.test/app/icons/icon-192.png',
        'https://field-fussion.test/app/assets/main.test.js',
      ]),
    );
    expect([...precachedUrls.keys()].some(url => url.includes('/api/'))).toBe(
      false,
    );
  });

  it('bypasses API, authorization-bearing, cross-origin, and unlisted requests', async () => {
    const runtime = createServiceWorker();
    const handleFetch = runtime.listeners.get('fetch');
    const dispatch = (url, options = {}) => {
      let responsePromise;
      handleFetch({
        request: {
          method: options.method || 'GET',
          url,
          mode: options.mode || 'cors',
          headers: new Headers(options.headers),
        },
        respondWith: response => {
          responsePromise = Promise.resolve(response);
        },
      });
      return responsePromise;
    };

    expect(
      dispatch('https://field-fussion.test/api/farms', {
        headers: {Authorization: 'Bearer test-token'},
      }),
    ).toBeUndefined();
    expect(
      dispatch('https://field-fussion.test/assets/private.js', {
        headers: {Authorization: 'Bearer test-token'},
      }),
    ).toBeUndefined();
    expect(dispatch('https://other.test/assets/main.test.js')).toBeUndefined();
    expect(
      dispatch('https://field-fussion.test/assets/not-pre-cached.js'),
    ).toBeUndefined();
    expect(
      dispatch('https://field-fussion.test/assets/main.test.js', {
        method: 'POST',
      }),
    ).toBeUndefined();
  });

  it('serves the cached application shell when an offline navigation fails', async () => {
    const runtime = createServiceWorker();
    let installPromise;
    runtime.listeners.get('install')({
      waitUntil: promise => {
        installPromise = promise;
      },
    });
    await installPromise;

    const responsePromise = await new Promise(resolve => {
      runtime.listeners.get('fetch')({
        request: {
          method: 'GET',
          url: 'https://field-fussion.test/app/farms',
          mode: 'navigate',
          headers: new Headers(),
        },
        respondWith: resolve,
      });
    });

    expect(await responsePromise.text()).toBe('cached shell asset');
  });

  it('cleans up only obsolete FIELD FUSSION caches and waits for explicit update approval', async () => {
    const runtime = createServiceWorker([
      'field-fussion-shell-old',
      'field-fussion-shell-test-version',
      'unrelated-app-cache',
    ]);

    let activatePromise;
    runtime.listeners.get('activate')({
      waitUntil: promise => {
        activatePromise = promise;
      },
    });
    await activatePromise;

    expect(runtime.deletedCaches).toEqual(['field-fussion-shell-old']);
    expect(runtime.cacheNames.has('field-fussion-shell-test-version')).toBe(
      true,
    );
    expect(runtime.worker.clients.claim).toHaveBeenCalledTimes(1);
    expect(runtime.indexedDB.deleteDatabase).not.toHaveBeenCalled();
    expect(runtime.indexedDB.open).not.toHaveBeenCalled();
    expect(runtime.worker.skipWaiting).not.toHaveBeenCalled();

    runtime.listeners.get('message')({data: {type: 'ACTIVATE_PWA_UPDATE'}});
    expect(runtime.worker.skipWaiting).toHaveBeenCalledTimes(1);
  });
});
