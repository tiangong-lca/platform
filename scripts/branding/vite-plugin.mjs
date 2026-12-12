import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createBrandAssets, createBrandMiddleware } = require('./assets.cjs');

/**
 * Vite plugin replacing the legacy Webpack BrandAssetsPlugin:
 * serves branded static shells in dev and emits branded manifest/shells into dist/.
 */
export function brandAssetsVitePlugin(rootDir, profile) {
  return {
    name: 'tiangong-brand-assets',
    configureServer(server) {
      server.middlewares.use(createBrandMiddleware(rootDir, profile));
    },
    generateBundle() {
      const assets = createBrandAssets(rootDir, profile);
      for (const [fileName, source] of Object.entries(assets)) {
        this.emitFile({
          type: 'asset',
          fileName,
          source,
        });
      }
    },
    transformIndexHtml(html) {
      return html
        .replace(/__APP_TITLE__/g, profile.displayName)
        .replace(/__APP_FAVICON__/g, profile.favicon)
        .replace(/__APP_BRAND__/g, profile.id);
    },
  };
}
