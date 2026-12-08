import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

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

export default defineConfig(({ mode }) => {
  const rootDir = fileURLToPath(new URL('.', import.meta.url));
  const appEnv = process.env.REACT_APP_ENV || (mode === 'development' ? 'dev' : 'main');
  applySupabaseFrontendEnv(rootDir, appEnv);
  const brand = resolveBrandProfile(process.env.APP_BRAND);

  return {
    base: '/',
    plugins: [react(), tailwindcss(), brandAssetsVitePlugin(rootDir, brand)],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    define: buildEnvDefines(brand.id),
    server: {
      port: Number(process.env.PORT || 8000),
      strictPort: false,
    },
    preview: {
      port: Number(process.env.PORT || 8000),
    },
    build: {
      outDir: 'dist',
      target: esbuildTargets,
      sourcemap: false,
    },
  };
});
