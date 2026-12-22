import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createBrandAssets, createBrandMiddleware } = require('./assets.cjs');

// Cookie-gated previews cannot rely on WebKit sending the session on a manifest request.
// Use only the origin for relative paths so signed preview parameters never enter the manifest.
function previewManifest(source) {
  const json = source.trim().replaceAll('<', '\\u003c');
  return `<script>
    (() => {
      const manifest = ${json};
      const base = location.origin + '/';
      manifest.start_url = new URL(manifest.start_url, base).href;
      if (manifest.scope) manifest.scope = new URL(manifest.scope, base).href;
      for (const icon of manifest.icons) icon.src = new URL(icon.src, base).href;
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifest));
      document.head.append(link);
    })();
  </script>`;
}

/**
 * Vite plugin replacing the legacy Webpack BrandAssetsPlugin:
 * serves branded static shells in dev and emits branded manifest/shells into dist/.
 */
export function brandAssetsVitePlugin(rootDir, profile, { inlineManifest = false } = {}) {
  const assets = createBrandAssets(rootDir, profile);
  return {
    name: 'tiangong-brand-assets',
    configureServer(server) {
      server.middlewares.use(createBrandMiddleware(rootDir, profile));
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(assets)) {
        this.emitFile({
          type: 'asset',
          fileName,
          source,
        });
      }
    },
    transformIndexHtml(html) {
      const branded = html
        .replace(/__APP_TITLE__/g, profile.displayName)
        .replace(/__APP_FAVICON__/g, profile.favicon)
        .replace(/__APP_BRAND__/g, profile.id);
      if (!inlineManifest) return branded;
      return branded.replace(/<link\s+rel="manifest"[^>]*>/, () =>
        previewManifest(assets['manifest.json']),
      );
    },
  };
}
