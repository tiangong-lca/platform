import type { Plugin } from 'vite';
import type { BrandProfile } from '../../config/brandProfile';

export function brandAssetsVitePlugin(
  rootDir: string,
  profile: BrandProfile,
  options?: { inlineManifest?: boolean },
): Plugin;
