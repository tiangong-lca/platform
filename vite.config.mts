import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

import { resolveBrandProfile } from './config/brandProfile';
import { esbuildTargets } from './config/browserSupport';
import { applySupabaseFrontendEnv } from './config/supabaseEnv';
import { brandAssetsVitePlugin } from './scripts/branding/vite-plugin.mjs';
import { LOCALE_REGISTRY } from './src/services/general/localeRegistry';

function buildEnvDefines(brandId: string): Record<string, string> {
  const keys = [
    'SUPABASE_URL',
    'SUPABASE_PUBLISHABLE_KEY',
    'APP_LIGHT_PRIMARY',
    'APP_DARK_PRIMARY',
    'APP_LIGHT_LOGO',
    'APP_DARK_LOGO',
    'APP_FAVICON',
    'APP_LAYOUT',
    'APP_RUNTIME_CONFIG_ENABLED',
    ...LOCALE_REGISTRY.flatMap(({ environment }) => [
      environment.titleKey,
      environment.loginSubtitleKey,
    ]),
  ];

  const defines: Record<string, string> = {
    'process.env.APP_BRAND': JSON.stringify(brandId),
  };

  for (const key of keys) {
    defines[`process.env.${key}`] = JSON.stringify(process.env[key] ?? '');
  }

  return defines;
}

const RAW_GZIP_ASSET_PREFIXES = ['/classifications/', '/locations/', '/lciamethods/'];

function publicJsonImportsVitePlugin(rootDir: string): Plugin {
  const publicDir = resolve(rootDir, 'public');
  const prefix = '\0virtual:public-json:';
  const suffix = '.mjs';
  return {
    name: 'platform-public-json-imports',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || !source.endsWith('.json')) return null;
      const resolved = resolve(join(importer, '..'), source);
      if (resolved.startsWith(`${publicDir}/`) && existsSync(resolved)) {
        return `${prefix}${resolved}${suffix}`;
      }
      return null;
    },
    load(id) {
      if (!id.startsWith(prefix) || !id.endsWith(suffix)) return null;
      const filePath = id.slice(prefix.length, -suffix.length);
      return `export default ${readFileSync(filePath, 'utf8')};`;
    },
  };
}

function rawGzipAssetsVitePlugin(rootDir: string): Plugin {
  const attachMiddleware = (
    middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void },
    assetBaseDir: string,
  ) => {
    const resolvedBase = resolve(assetBaseDir);
    middlewares.use((req, res, next) => {
      const rawUrl = typeof req.url === 'string' ? req.url.split('?')[0] : '';
      if (
        !rawUrl.endsWith('.gz') ||
        !RAW_GZIP_ASSET_PREFIXES.some((prefix) => rawUrl.startsWith(prefix))
      ) {
        next();
        return;
      }
      const candidate = resolve(resolvedBase, rawUrl.replace(/^\/+/, ''));
      if (!candidate.startsWith(`${resolvedBase}/`) || !existsSync(candidate)) {
        next();
        return;
      }
      const body = readFileSync(candidate);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('Content-Length', String(body.byteLength));
      res.setHeader('Cache-Control', 'no-cache');
      res.end(body);
    });
  };

  return {
    name: 'platform-raw-gzip-assets',
    configureServer(server) {
      attachMiddleware(server.middlewares, join(rootDir, 'public'));
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares, join(rootDir, 'dist'));
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const rootDir = fileURLToPath(new URL('.', import.meta.url));
  const appEnv =
    process.env.E2E_QUALIFICATION === 'true'
      ? 'qualification'
      : process.env.REACT_APP_ENV || (mode === 'development' ? 'dev' : 'main');
  applySupabaseFrontendEnv(rootDir, appEnv);
  const brand = resolveBrandProfile(process.env.APP_BRAND);

  return {
    base: '/',
    plugins: [
      publicJsonImportsVitePlugin(rootDir),
      rawGzipAssetsVitePlugin(rootDir),
      react(),
      tailwindcss(),
      brandAssetsVitePlugin(rootDir, brand, {
        inlineManifest: command === 'build' && appEnv === 'dev',
      }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    define: buildEnvDefines(brand.id),
    server: {
      host: process.env.HOST || '127.0.0.1',
      port: Number(process.env.PORT || 8000),
      strictPort: false,
    },
    preview: {
      host: process.env.HOST || '127.0.0.1',
      port: Number(process.env.PORT || 8000),
    },
    build: {
      outDir: 'dist',
      target: esbuildTargets,
      sourcemap: false,
    },
  };
});
