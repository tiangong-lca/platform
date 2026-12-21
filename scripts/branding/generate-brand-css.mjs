import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assertBrandPaletteContrast,
  createBrandThemePalette,
  renderBrandCss,
} from '../../config/brandPalette.ts';
import { resolveBrandProfile } from '../../config/brandProfile.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outputPath = path.join(rootDir, 'src/styles/brand.generated.css');

export function buildBrandCss(env = process.env) {
  const profile = resolveBrandProfile(env.APP_BRAND);
  const lightSeed = env.APP_LIGHT_PRIMARY?.trim() || profile.theme.light.colorPrimary;
  const darkSeed = env.APP_DARK_PRIMARY?.trim() || profile.theme.dark.colorPrimary;
  const lightPalette = createBrandThemePalette(lightSeed, 'light');
  const darkPalette = createBrandThemePalette(darkSeed, 'dark');
  assertBrandPaletteContrast(lightPalette, 'light');
  assertBrandPaletteContrast(darkPalette, 'dark');
  return renderBrandCss({ light: lightPalette, dark: darkPalette });
}

export async function writeBrandCss(env = process.env) {
  const css = buildBrandCss(env);
  let current = '';
  try {
    current = await readFile(outputPath, 'utf8');
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      throw error;
    }
  }
  if (current !== css) {
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, css, 'utf8');
  }
  return outputPath;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const written = await writeBrandCss();
  process.stdout.write(`Generated ${written}\n`);
}
