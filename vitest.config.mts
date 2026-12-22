import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const reportDir = process.env.TIANGONG_TEST_LOG_DIR;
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
    reporters: reportDir ? ['default', 'json'] : ['default'],
    outputFile: reportDir ? { json: join(reportDir, 'vitest.json') } : undefined,
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        url: 'http://localhost:8000',
      },
    },
    globals: true,
    clearMocks: true,
    testTimeout: 20000,
    setupFiles: ['./vitest.setup.ts'],
    include: [
      'tests/unit/**/*.test.{ts,tsx,js,jsx}',
      'tests/integration/**/*.test.{ts,tsx,js,jsx}',
      'src/**/*.test.{ts,tsx,js,jsx}',
    ],
    exclude: ['node_modules', 'dist', 'docker/**', 'vendor/**', 'dist-study-report/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'json', 'json-summary', 'lcov', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.test.{ts,tsx}',
        'src/**/*.spec.{ts,tsx}',
        'src/main.tsx',
        'src/service-worker.js',
        'src/services/**/data.ts',
        'src/locales/{en-US,zh-CN,de-DE,fr-FR}.ts',
        'src/locales/{en-US,zh-CN,de-DE,fr-FR}/**/*.ts',
        'src/standalone/studyReport/index.ts',
        'src/standalone/studyReport/methodProtocol.mjs',
      ],
      thresholds: {
        // V8/Istanbul coverage emits source-less synthetic alternate slots for `if`
        // statements without an `else`. `pnpm test:coverage:assert-full` strips only
        // those unmapped slots and enforces 100% source-mapped branch coverage.
        statements: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
