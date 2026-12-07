import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

jest.mock('electron', () => {
  const loadURL = jest.fn();
  const on = jest.fn();
  return {
    app: {
      whenReady: jest.fn(() => ({ then: jest.fn() })),
      on: jest.fn(),
      quit: jest.fn(),
    },
    BrowserWindow: jest.fn().mockImplementation(() => ({
      loadURL,
      on,
    })),
    protocol: {
      registerSchemesAsPrivileged: jest.fn(),
      handle: jest.fn(),
    },
    __mockWindowInstance: { loadURL, on },
  };
});

import * as electron from 'electron';
import {
  createLocalResourceProtocolHandler,
  createWindow,
  MAIN_WINDOW_WEB_PREFERENCES,
  registerLocalResourceProtocol,
  resolveLocalResourcePath,
} from '../../../electron/main';

const mockBrowserWindow = electron.BrowserWindow as unknown as jest.Mock;
const mockProtocolHandle = electron.protocol.handle as unknown as jest.Mock;
const mockLoadURL = (electron as any).__mockWindowInstance.loadURL as jest.Mock;

describe('electron/main security and app:// protocol handler', () => {
  const originalResponse = globalThis.Response;
  let tempRoot: string;
  let distDir: string;
  let outsideSecretPath: string;

  beforeAll(() => {
    if (typeof globalThis.Response === 'undefined') {
      class MockResponse {
        status: number;
        headers: Map<string, string>;
        private body: string | Uint8Array;

        constructor(
          body: string | Uint8Array,
          init?: { status?: number; headers?: Record<string, string> },
        ) {
          this.body = body;
          this.status = init?.status ?? 200;
          this.headers = new Map(Object.entries(init?.headers ?? {}));
        }

        async text() {
          return typeof this.body === 'string'
            ? this.body
            : Buffer.from(this.body).toString('utf8');
        }
      }
      (globalThis as any).Response = MockResponse;
    }
  });

  afterAll(() => {
    (globalThis as any).Response = originalResponse;
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tiangong-electron-main-'));
    distDir = path.join(tempRoot, 'dist');
    await fs.mkdir(path.join(distDir, 'assets'), { recursive: true });
    await fs.writeFile(path.join(distDir, 'index.html'), '<html><body>app</body></html>', 'utf8');
    await fs.writeFile(path.join(distDir, 'assets', 'app.js'), 'console.log("ok");', 'utf8');
    outsideSecretPath = path.join(tempRoot, 'secret.txt');
    await fs.writeFile(outsideSecretPath, 'TOP_SECRET', 'utf8');
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it('creates BrowserWindow with isolated, sandboxed webPreferences and no preload', () => {
    createWindow();

    expect(mockBrowserWindow).toHaveBeenCalledTimes(1);
    const options = mockBrowserWindow.mock.calls[0][0];
    expect(options.webPreferences).toEqual({
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    });
    expect(options.webPreferences).toEqual(MAIN_WINDOW_WEB_PREFERENCES);
    expect('preload' in options.webPreferences).toBe(false);
    expect(mockLoadURL).toHaveBeenCalledWith('app://./');
  });

  it('serves index.html and static assets while stripping query strings', async () => {
    const handler = createLocalResourceProtocolHandler(distDir);

    const rootRes = await handler({ url: 'app://./' });
    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get('Content-Type')).toBe('text/html');
    expect(await rootRes.text()).toContain('<body>app</body>');

    const assetRes = await handler({ url: 'app://./assets/app.js?v=123#section' });
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get('Content-Type')).toBe('application/javascript');
    expect(await assetRes.text()).toBe('console.log("ok");');
  });

  it('rejects path traversal attempts outside dist with 403', async () => {
    const handler = createLocalResourceProtocolHandler(distDir);

    const traversalUrls = [
      'app://./../secret.txt',
      'app://./%2e%2e/secret.txt',
      'app://./%2e%2e%2fsecret.txt',
      'app://./..%2fsecret.txt',
      'app://./..%5csecret.txt',
      'app://./assets/../../secret.txt',
      'app://../secret.txt',
      'app://./%00index.html',
      'app://./%ZZinvalid',
      'https://example.com/index.html',
      'not-a-valid-url',
    ];

    for (const url of traversalUrls) {
      expect(resolveLocalResourcePath(url, distDir)).toBeNull();
      const response = await handler({ url });
      expect(response.status).toBe(403);
      expect(await response.text()).not.toContain('TOP_SECRET');
    }
  });

  it('returns 404 for missing non-HTML static assets instead of index.html', async () => {
    const handler = createLocalResourceProtocolHandler(distDir);

    const missingAssetRes = await handler({ url: 'app://./assets/missing.js?cache=1' });
    expect(missingAssetRes.status).toBe(404);
    expect(missingAssetRes.headers.get('Content-Type')).toBe('text/plain');

    const missingImageRes = await handler({ url: 'app://./icons/missing.png' });
    expect(missingImageRes.status).toBe(404);
  });

  it('falls back to index.html for extensionless SPA routes and registers app protocol', async () => {
    const handler = createLocalResourceProtocolHandler(distDir);

    const routeRes = await handler({ url: 'app://./welcome' });
    expect(routeRes.status).toBe(200);
    expect(routeRes.headers.get('Content-Type')).toBe('text/html');
    expect(await routeRes.text()).toContain('<body>app</body>');

    await registerLocalResourceProtocol(distDir);
    expect(mockProtocolHandle).toHaveBeenCalledWith('app', expect.any(Function));
  });
});
