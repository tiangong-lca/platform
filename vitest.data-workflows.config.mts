import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@/tests': fileURLToPath(new URL('./tests', import.meta.url)),
      '@tiangong-lca/tidas-sdk/core': fileURLToPath(
        new URL('./tests/mocks/tidas-sdk-core.js', import.meta.url),
      ),
    },
  },
  test: {
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        url: 'http://localhost:8000',
      },
    },
    globals: true,
    clearMocks: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['tests/data-workflows/unit/**/*.test.{ts,tsx,js,jsx}'],
    exclude: ['node_modules', 'dist', 'docker/**', 'vendor/**', 'dist-study-report/**'],
  },
});
