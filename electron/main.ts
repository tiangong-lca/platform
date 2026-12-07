import { app, BrowserWindow, protocol } from 'electron';
import * as fs from 'fs/promises';
import * as path from 'path';

let mainWindow: BrowserWindow | null;

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { secure: true, standard: true } },
]);

export const MAIN_WINDOW_WEB_PREFERENCES = {
  nodeIntegration: false,
  contextIsolation: true,
  sandbox: true,
} as const;

export function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    webPreferences: {
      ...MAIN_WINDOW_WEB_PREFERENCES,
    },
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:8000');
  } else {
    // 使用自定义协议加载应用
    mainWindow.loadURL('app://./');
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const mimeTypes: { [key: string]: string } = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.gz': 'application/gzip',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function hasRootEscapingRawPath(requestUrl: string): boolean {
  const withoutFragmentAndQuery = requestUrl.split(/[?#]/, 1)[0];
  const schemeMatch = /^app:\/\/[^/]*/i.exec(withoutFragmentAndQuery);
  if (!schemeMatch) {
    return true;
  }
  const rawPath = withoutFragmentAndQuery.slice(schemeMatch[0].length);
  let depth = 0;
  for (const segment of rawPath.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') {
      continue;
    }
    let decodedSegment: string;
    try {
      decodedSegment = decodeURIComponent(segment);
    } catch {
      return true;
    }
    if (decodedSegment === '..') {
      depth -= 1;
      if (depth < 0) {
        return true;
      }
    } else {
      depth += 1;
    }
  }
  return false;
}

export function resolveLocalResourcePath(requestUrl: string, distDir: string): string | null {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(requestUrl);
  } catch {
    return null;
  }

  if (parsedUrl.protocol !== 'app:' || (parsedUrl.hostname !== '.' && parsedUrl.hostname !== '')) {
    return null;
  }

  if (hasRootEscapingRawPath(requestUrl)) {
    return null;
  }

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    return null;
  }

  if (decodedPathname.includes('\0')) {
    return null;
  }

  const normalizedRelative = decodedPathname.replace(/\\/g, '/').replace(/^\/+/, '');
  const relativePath = normalizedRelative || 'index.html';
  const resolvedDist = path.resolve(distDir);
  const candidatePath = path.resolve(resolvedDist, relativePath);
  const relativeToDist = path.relative(resolvedDist, candidatePath);

  if (relativeToDist.startsWith('..') || path.isAbsolute(relativeToDist)) {
    return null;
  }

  return relativeToDist === '' ? path.join(resolvedDist, 'index.html') : candidatePath;
}

async function getFileResponse(filePath: string, defaultPath: string): Promise<Response> {
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      throw new Error('Not a file');
    }
    const data = await fs.readFile(filePath);
    const extension = path.extname(filePath).toLowerCase();
    const mimeType = mimeTypes[extension] || 'application/octet-stream';

    return new Response(new Uint8Array(data), {
      headers: { 'Content-Type': mimeType },
    });
  } catch {
    const extension = path.extname(filePath).toLowerCase();
    if (extension && extension !== '.html') {
      return new Response('Not Found', {
        status: 404,
        headers: { 'Content-Type': 'text/plain' },
      });
    }
    try {
      const data = await fs.readFile(defaultPath);
      return new Response(new Uint8Array(data), {
        headers: { 'Content-Type': 'text/html' },
      });
    } catch {
      return new Response('Not Found', {
        status: 404,
        headers: { 'Content-Type': 'text/plain' },
      });
    }
  }
}

export function createLocalResourceProtocolHandler(
  distDir: string = path.resolve(__dirname, '../dist'),
) {
  const resolvedDist = path.resolve(distDir);
  const defaultPath = path.join(resolvedDist, 'index.html');

  return async (request: { url: string }): Promise<Response> => {
    const filePath = resolveLocalResourcePath(request.url, resolvedDist);
    if (!filePath) {
      return new Response('Forbidden', {
        status: 403,
        headers: { 'Content-Type': 'text/plain' },
      });
    }

    return getFileResponse(filePath, defaultPath);
  };
}

export async function registerLocalResourceProtocol(
  distDir: string = path.resolve(__dirname, '../dist'),
) {
  protocol.handle('app', createLocalResourceProtocolHandler(distDir));
}

app.whenReady().then(async () => {
  if (process.env.NODE_ENV !== 'development') {
    await registerLocalResourceProtocol();
  }
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
