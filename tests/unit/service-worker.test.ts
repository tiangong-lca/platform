// @ts-nocheck
import type { Mock } from 'vitest';

describe('service worker bootstrap', () => {
  const originalAddEventListener = globalThis.addEventListener;
  const originalSelf = globalThis.self;
  const originalWorkbox = globalThis.workbox;

  let messageHandler: ((event: any) => void) | undefined;
  let networkFirstResult: any;
  let mockSetCacheNameDetails: Mock;
  let mockClientsClaim: Mock;
  let mockPrecacheAndRoute: Mock;
  let mockRegisterNavigationRoute: Mock;
  let mockRegisterRoute: Mock;
  let mockNetworkFirst: Mock;
  let mockSkipWaiting: Mock;

  const loadServiceWorker = async () => {
    vi.resetModules();
    await import('@/service-worker.js');
  };

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    messageHandler = undefined;
    networkFirstResult = { strategy: 'network-first' };
    mockSetCacheNameDetails = vi.fn();
    mockClientsClaim = vi.fn();
    mockPrecacheAndRoute = vi.fn();
    mockRegisterNavigationRoute = vi.fn();
    mockRegisterRoute = vi.fn();
    mockNetworkFirst = vi.fn(() => networkFirstResult);
    mockSkipWaiting = vi.fn(() => Promise.resolve());

    Object.defineProperty(globalThis, 'addEventListener', {
      configurable: true,
      value: vi.fn((type: string, handler: (event: any) => void) => {
        if (type === 'message') {
          messageHandler = handler;
        }
      }),
    });

    Object.defineProperty(globalThis, 'self', {
      configurable: true,
      value: {
        __precacheManifest: [{ url: '/runtime.js' }],
        skipWaiting: mockSkipWaiting,
      },
    });

    Object.defineProperty(globalThis, 'workbox', {
      configurable: true,
      value: {
        core: {
          setCacheNameDetails: mockSetCacheNameDetails,
        },
        clientsClaim: mockClientsClaim,
        precaching: {
          precacheAndRoute: mockPrecacheAndRoute,
        },
        routing: {
          registerNavigationRoute: mockRegisterNavigationRoute,
          registerRoute: mockRegisterRoute,
        },
        strategies: {
          networkFirst: mockNetworkFirst,
        },
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'addEventListener', {
      configurable: true,
      value: originalAddEventListener,
    });
    Object.defineProperty(globalThis, 'self', {
      configurable: true,
      value: originalSelf,
    });
    Object.defineProperty(globalThis, 'workbox', {
      configurable: true,
      value: originalWorkbox,
    });
  });

  it('registers workbox cache names, precache manifest, and runtime routes', async () => {
    await loadServiceWorker();

    expect(mockSetCacheNameDetails).toHaveBeenCalledWith({
      prefix: 'antd-pro',
      suffix: 'v5',
    });
    expect(mockClientsClaim).toHaveBeenCalledTimes(1);
    expect(mockPrecacheAndRoute).toHaveBeenCalledWith([{ url: '/runtime.js' }]);
    expect(mockRegisterNavigationRoute).toHaveBeenCalledWith('/index.html');
    expect(mockNetworkFirst).toHaveBeenCalledTimes(4);
    expect(mockRegisterRoute).toHaveBeenCalledTimes(4);
    expect(mockRegisterRoute.mock.calls[0][0]).toEqual(/\/api\//);
    expect(mockRegisterRoute.mock.calls[1][0]).toEqual(/^https:\/\/gw\.alipayobjects\.com\//);
    expect(mockRegisterRoute.mock.calls[2][0]).toEqual(/^https:\/\/cdnjs\.cloudflare\.com\//);
    expect(mockRegisterRoute.mock.calls[3][0]).toEqual(/\/color.less/);
    expect(
      mockRegisterRoute.mock.calls.every(([, strategy]) => strategy === networkFirstResult),
    ).toBe(true);
    expect(globalThis.addEventListener).toHaveBeenCalledWith('message', expect.any(Function));
  });

  it('replies after skip-waiting succeeds and ignores unrelated messages', async () => {
    await loadServiceWorker();

    expect(messageHandler).toBeDefined();

    const unrelatedWaitUntil = vi.fn();
    messageHandler?.({
      ports: [],
      data: { type: 'other-event' },
      waitUntil: unrelatedWaitUntil,
    });
    expect(unrelatedWaitUntil).not.toHaveBeenCalled();

    const postMessage = vi.fn();
    const waitUntil = vi.fn((promise: Promise<any>) => promise);

    messageHandler?.({
      ports: [{ postMessage }],
      data: { type: 'skip-waiting' },
      waitUntil,
    });

    expect(waitUntil).toHaveBeenCalledTimes(1);
    await waitUntil.mock.calls[0][0];

    expect(mockSkipWaiting).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({ error: null });
  });

  it('replies with an error when skip-waiting fails', async () => {
    const skipError = new Error('skip failed');
    mockSkipWaiting.mockRejectedValueOnce(skipError);

    await loadServiceWorker();

    const postMessage = vi.fn();
    const waitUntil = vi.fn((promise: Promise<any>) => promise);

    messageHandler?.({
      ports: [{ postMessage }],
      data: { type: 'skip-waiting' },
      waitUntil,
    });

    expect(waitUntil).toHaveBeenCalledTimes(1);
    await waitUntil.mock.calls[0][0];

    expect(postMessage).toHaveBeenCalledWith({ error: skipError });
  });
});
