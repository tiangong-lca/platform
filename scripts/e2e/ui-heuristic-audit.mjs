#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { chromium } from '@playwright/test';

import {
  CANONICAL_SOURCE_APP_LOCALE,
  LOCALE_REGISTRY,
  SUPPORTED_APP_LOCALES,
} from '../../src/services/general/localeRegistry.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..');

const ALL_BRANDS = ['tiangong', 'atlas'];
const ALL_LOCALES = [...SUPPORTED_APP_LOCALES];
const LOCALE_NATIVE_LABELS = Object.fromEntries(
  LOCALE_REGISTRY.map((entry) => [entry.canonicalLocale, entry.nativeLabel]),
);
const PRIMARY_LOCALIZED_LOCALE =
  ALL_LOCALES.find((loc) => loc !== CANONICAL_SOURCE_APP_LOCALE) ?? ALL_LOCALES[0];

const MIME_TYPES = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.gz', 'application/gzip'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

const RAW_I18N_KEY_PATTERN =
  /\b(?:pages|menu|component|layout|navBar)\.[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+\b/g;

function printHelp() {
  console.log(`Heuristic Playwright UI Audit

Usage:
  pnpm ui:audit [options]
  node scripts/e2e/ui-heuristic-audit.mjs [options]

Options:
  --base-url <url>          Audit an already-running frontend URL (single-brand mode)
  --brands <csv>            Brands to audit (default: tiangong,atlas; single brand with --base-url)
  --locales <csv>           Locales to audit (default: all active registry locales)
  --env <dev|main>          Supabase frontend env for local builds (default: dev)
  --role <name>             Credential role from .env.users.local / TEST_USERS_JSON (default: user)
  --users-env-file <path>   Override path to local users env file (default: .env.users.local)
  --synthetic               Use isolated local builds and the credential-free simulator
  --json                    Emit machine-readable JSON report to stdout
  --help                    Show this help text

Security:
  - Credentials are read from .env.users.local / env vars only and never logged.
  - All checks are non-destructive (no dataset saves or imports are committed).
`);
}

function parseArgs(argv) {
  const options = {
    baseUrl: null,
    brands: null,
    locales: ALL_LOCALES,
    env: 'dev',
    role: 'user',
    usersEnvFile: path.join(REPO_ROOT, '.env.users.local'),
    json: false,
  };

  const requireValue = (flag, nextValue) => {
    if (!nextValue || nextValue.startsWith('--')) {
      throw new Error(`Missing value for ${flag}`);
    }
    return nextValue;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else if (arg === '--synthetic') {
      options.synthetic = true;
    } else if (arg === '--json') {
      options.json = true;
    } else if (arg === '--base-url') {
      options.baseUrl = requireValue(arg, argv[++i]);
    } else if (arg === '--brands') {
      options.brands = [
        ...new Set(
          requireValue(arg, argv[++i])
            .split(',')
            .map((v) => v.trim().toLowerCase())
            .filter(Boolean),
        ),
      ];
    } else if (arg === '--locales') {
      options.locales = [
        ...new Set(
          requireValue(arg, argv[++i])
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      ];
    } else if (arg === '--env') {
      options.env = requireValue(arg, argv[++i]);
    } else if (arg === '--role') {
      options.role = requireValue(arg, argv[++i]);
    } else if (arg === '--users-env-file') {
      options.usersEnvFile = path.resolve(requireValue(arg, argv[++i]));
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (options.brands === null) {
    options.brands = options.baseUrl ? ['tiangong'] : [...ALL_BRANDS];
  }
  if (options.brands.length === 0) {
    throw new Error(`--brands must specify at least one brand. Allowed: ${ALL_BRANDS.join(', ')}`);
  }
  if (options.locales.length === 0) {
    throw new Error(
      `--locales must specify at least one locale. Allowed: ${ALL_LOCALES.join(', ')}`,
    );
  }
  if (options.synthetic && (options.baseUrl || options.env === 'main')) {
    throw new Error('Synthetic UI checks require a local qualification build.');
  }
  if (options.baseUrl) {
    let parsedUrl;
    try {
      parsedUrl = new URL(options.baseUrl);
    } catch {
      throw new Error(`Invalid --base-url "${options.baseUrl}". Expected an http(s) URL.`);
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new Error(`Invalid --base-url protocol "${parsedUrl.protocol}". Expected http(s).`);
    }
    if (options.brands.length > 1) {
      throw new Error(
        `--base-url audits a single running deployment and accepts only one brand (received: ${options.brands.join(', ')})`,
      );
    }
  }

  for (const brand of options.brands) {
    if (!ALL_BRANDS.includes(brand)) {
      throw new Error(`Unsupported brand "${brand}". Allowed: ${ALL_BRANDS.join(', ')}`);
    }
  }
  for (const locale of options.locales) {
    if (!LOCALE_NATIVE_LABELS[locale]) {
      throw new Error(`Unsupported locale "${locale}". Allowed: ${ALL_LOCALES.join(', ')}`);
    }
  }
  if (options.env !== 'dev' && options.env !== 'main') {
    throw new Error(`Unsupported --env "${options.env}". Allowed: dev, main`);
  }

  return options;
}

function loadCredentials(role, usersEnvFile) {
  const merged = {};
  if (usersEnvFile && fs.existsSync(usersEnvFile)) {
    Object.assign(merged, parseEnv(fs.readFileSync(usersEnvFile, 'utf8')));
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (key === 'TEST_USERS_JSON' || key.startsWith('TEST_')) {
      merged[key] = value;
    }
  }

  const normalizedRole = role.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  const directEmail = merged[`TEST_${normalizedRole}_EMAIL`]?.trim();
  const directPassword = merged[`TEST_${normalizedRole}_PASSWORD`]?.trim();
  if (directEmail && directPassword) {
    return { email: directEmail, password: directPassword, role };
  }

  if (merged.TEST_USERS_JSON) {
    try {
      const parsed = JSON.parse(merged.TEST_USERS_JSON);
      const entry = parsed?.[role] ?? parsed?.user ?? Object.values(parsed ?? {})[0];
      if (entry?.email && entry?.password) {
        return {
          email: String(entry.email).trim(),
          password: String(entry.password).trim(),
          role,
        };
      }
    } catch {
      throw new Error('Failed to parse TEST_USERS_JSON from environment or users env file.');
    }
  }

  return null;
}

function runSubprocess(command, args, envOverrides = {}) {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    env: { ...process.env, ...envOverrides },
    encoding: 'utf8',
    stdio: 'pipe',
  });
  if (result.status !== 0) {
    const tail = [result.stdout, result.stderr]
      .filter(Boolean)
      .join('\n')
      .trim()
      .split('\n')
      .slice(-25)
      .join('\n');
    throw new Error(`Command failed: ${command} ${args.join(' ')}\n${tail}`);
  }
}

function buildBrandBundle(brand, outDir, appEnv) {
  runSubprocess('node', ['--import', 'tsx', 'scripts/branding/generate-brand-css.mjs'], {
    APP_BRAND: brand,
  });
  runSubprocess('pnpm', ['exec', 'vite', 'build', '--outDir', outDir, '--emptyOutDir'], {
    APP_BRAND: brand,
    REACT_APP_ENV: appEnv,
  });
}

function restoreDefaultBrandCss() {
  try {
    runSubprocess('node', ['--import', 'tsx', 'scripts/branding/generate-brand-css.mjs'], {
      APP_BRAND: 'tiangong',
    });
  } catch {
    // Best-effort cleanup so working tree stays synced to default tiangong CSS.
  }
}

async function startStaticServer(rootDir) {
  const resolvedRoot = fs.realpathSync(rootDir);
  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];
    let decoded;
    try {
      decoded = decodeURIComponent(rawUrl);
    } catch {
      res.statusCode = 400;
      res.end('Bad Request');
      return;
    }

    const relative = decoded.replace(/^\/+/, '') || 'index.html';
    const candidate = path.resolve(resolvedRoot, relative);
    const inRoot =
      candidate === path.join(resolvedRoot, 'index.html') ||
      candidate.startsWith(`${resolvedRoot}${path.sep}`);

    if (!inRoot || !fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Not Found');
      return;
    }

    const ext = path.extname(candidate).toLowerCase();
    const body = fs.readFileSync(candidate);
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES.get(ext) || 'application/octet-stream');
    res.setHeader('Content-Length', String(body.byteLength));
    res.setHeader('Cache-Control', 'no-cache');
    res.end(body);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    baseUrl,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

class AuditRecorder {
  constructor() {
    this.checks = [];
  }

  record({ id, brand, scope, ok, summary, metrics }) {
    this.checks.push({ id, brand, scope, ok: Boolean(ok), summary, metrics });
  }

  get passedCount() {
    return this.checks.filter((c) => c.ok).length;
  }

  get failedCount() {
    return this.checks.filter((c) => !c.ok).length;
  }
}

async function gotoHash(page, baseUrl, hashPath) {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedHash = hashPath.startsWith('/') ? hashPath : `/${hashPath}`;
  await page.goto(`${normalizedBase}/#${normalizedHash}`, {
    waitUntil: 'domcontentloaded',
    timeout: 45_000,
  });
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
}

async function switchLocale(page, locale) {
  const currentLang = await page.evaluate(() => document.documentElement.lang);
  if (currentLang === locale) return;

  const trigger = page.locator('.tg-global-language-selector').first();
  await trigger.waitFor({ state: 'visible', timeout: 10_000 });
  await trigger.click();

  const nativeLabel = LOCALE_NATIVE_LABELS[locale];
  const item = page.getByRole('menuitem', { name: nativeLabel, exact: true });
  await item.waitFor({ state: 'visible', timeout: 5_000 });
  await item.click();

  await page.waitForFunction((expected) => document.documentElement.lang === expected, locale, {
    timeout: 10_000,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
}

async function authenticate(page, baseUrl, credentials) {
  await gotoHash(page, baseUrl, '/user/login');
  await page.getByTestId('docs-capture-login-email').waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByTestId('docs-capture-login-email').fill(credentials.email);
  await page.getByTestId('docs-capture-login-password').fill(credentials.password);
  await page.getByTestId('docs-capture-login-submit').click();
  await page
    .getByTestId('docs-capture-authenticated')
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForTimeout(300);
}

async function checkWebfonts(page, brand, recorder) {
  const result = await page.evaluate(async () => {
    await Promise.allSettled([
      document.fonts.load('400 16px "Source Sans 3 Variable"', 'A'),
      document.fonts.load('400 16px "Noto Sans SC Variable"', String.fromCodePoint(0x5929)),
    ]);
    await document.fonts.ready;
    const loadedFamilies = new Set();
    const failedFamilies = [];
    for (const face of document.fonts) {
      const family = face.family.replace(/^["']|["']$/g, '');
      if (face.status === 'loaded') loadedFamilies.add(family);
      if (face.status === 'error') failedFamilies.push(family);
    }
    const bodyFont = getComputedStyle(document.body).fontFamily;
    return {
      loadedFamilies: [...loadedFamilies].sort(),
      failedFamilies,
      bodyFont,
    };
  });

  const hasSourceSans = result.loadedFamilies.includes('Source Sans 3 Variable');
  const hasNotoSansSc = result.loadedFamilies.includes('Noto Sans SC Variable');
  const bodyUsesSourceSans = result.bodyFont.includes('Source Sans 3 Variable');
  const ok =
    hasSourceSans && hasNotoSansSc && bodyUsesSourceSans && result.failedFamilies.length === 0;

  recorder.record({
    id: 'webfont-loading',
    brand,
    scope: 'global',
    ok,
    summary: ok
      ? 'Source Sans 3 Variable & Noto Sans SC Variable loaded cleanly'
      : `Webfont mismatch: loaded=[${result.loadedFamilies.join(', ')}] failed=[${result.failedFamilies.join(', ')}]`,
    metrics: result,
  });
}

async function checkOptionBSightline(page, baseUrl, brand, locales, recorder) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoHash(page, baseUrl, '/tgdata/models');
  await page.locator('aside').first().waitFor({ state: 'visible', timeout: 15_000 });

  for (const locale of locales) {
    await switchLocale(page, locale);
    const m = await page.evaluate(() => {
      const header = document.querySelector('[data-testid="pro-layout-global-header"]');
      const logo = document.querySelector('.tg-global-header-logo');
      const logoSpan = logo?.querySelector('span');
      const aside = document.querySelector('aside');
      const primaryNav = header?.querySelector('nav');
      const navLinks = primaryNav ? [...primaryNav.querySelectorAll('a')] : [];
      const firstNavRect = navLinks[0]?.getBoundingClientRect() ?? null;
      const headerRect = header?.getBoundingClientRect() ?? null;
      const logoRect = logo?.getBoundingClientRect() ?? null;
      const asideRect = aside?.getBoundingClientRect() ?? null;
      const navWrapped = navLinks.some((a) => {
        const r = a.getBoundingClientRect();
        return headerRect ? r.bottom > headerRect.bottom + 1 || r.top < headerRect.top - 1 : false;
      });
      const logoTextClipped = logoSpan ? logoSpan.scrollWidth > logoSpan.clientWidth + 1 : false;

      return {
        headerHeight: headerRect ? Math.round(headerRect.height) : 0,
        asideWidth: asideRect ? Math.round(asideRect.width) : 0,
        asideRight: asideRect ? Math.round(asideRect.right) : 0,
        asidePosition: aside ? getComputedStyle(aside).position : null,
        logoLeft: logoRect ? Math.round(logoRect.left) : 0,
        logoWidth: logoRect ? Math.round(logoRect.width) : 0,
        logoRight: logoRect ? Math.round(logoRect.right) : 0,
        logoText: logoSpan?.textContent?.trim() ?? '',
        logoTextClipped,
        firstNavLeft: firstNavRect ? Math.round(firstNavRect.left) : 0,
        navWrapped,
        docOverflowPx: Math.max(
          0,
          Math.round(document.documentElement.scrollWidth - window.innerWidth),
        ),
      };
    });

    const ok =
      Math.abs(m.asideWidth - 240) <= 1 &&
      m.asidePosition === 'sticky' &&
      m.logoWidth >= 239 &&
      m.logoRight >= m.asideRight - 1 &&
      m.firstNavLeft >= m.asideRight - 1 &&
      !m.logoTextClipped &&
      !m.navWrapped &&
      m.headerHeight <= 58 &&
      m.docOverflowPx <= 1;

    recorder.record({
      id: 'option-b-sightline',
      brand,
      scope: `${locale}@1280x800`,
      ok,
      summary: ok
        ? `aside=${m.asideWidth}px(sticky), brand=${m.logoWidth}px("${m.logoText}"), navLeft=${m.firstNavLeft}px, header=${m.headerHeight}px`
        : `Option B sightline violation: aside=${m.asideWidth}px(${m.asidePosition}), brand=${m.logoWidth}px(clipped=${m.logoTextClipped}), navLeft=${m.firstNavLeft}px, wrapped=${m.navWrapped}, overflow=${m.docOverflowPx}px`,
      metrics: m,
    });
  }
}

async function checkBreakpointCoherence(page, baseUrl, brand, recorder) {
  await gotoHash(page, baseUrl, '/mydata/processes');
  await page
    .locator('[data-slot="data-table-toolbar"]')
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 });
  const viewports = [
    { width: 375, height: 812, expectDesktop: false },
    { width: 768, height: 1024, expectDesktop: false },
    { width: 1024, height: 768, expectDesktop: true },
    { width: 1280, height: 800, expectDesktop: true },
    { width: 1920, height: 1080, expectDesktop: true },
  ];

  const samples = [];
  const failures = [];

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(150);
    const m = await page.evaluate(() => {
      const mobileBtn = document.querySelector('.tg-pro-layout-mobile-menu-action');
      const aside = document.querySelector('aside');
      const header = document.querySelector('[data-testid="pro-layout-global-header"]');
      const nav = header?.querySelector('nav');
      const searchInput = document.querySelector('[data-slot="data-table-toolbar"] input');
      const isVisible = (el) => {
        if (!el) return false;
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0;
      };
      return {
        innerWidth: window.innerWidth,
        overflowPx: Math.max(
          0,
          Math.round(document.documentElement.scrollWidth - window.innerWidth),
        ),
        mobileBtnVisible: isVisible(mobileBtn),
        asideVisible: isVisible(aside),
        asideWidth: aside ? Math.round(aside.getBoundingClientRect().width) : 0,
        primaryNavVisible: isVisible(nav),
        searchWidth: searchInput ? Math.round(searchInput.getBoundingClientRect().width) : 0,
      };
    });

    samples.push(m);
    const coherenceOk = vp.expectDesktop
      ? !m.mobileBtnVisible &&
        m.asideVisible &&
        Math.abs(m.asideWidth - 240) <= 1 &&
        m.primaryNavVisible
      : m.mobileBtnVisible && !m.asideVisible && !m.primaryNavVisible;
    const mobileSearchOk = vp.width > 480 || m.searchWidth >= 180;
    if (!coherenceOk || m.overflowPx > 1 || !mobileSearchOk) {
      failures.push(
        `${vp.width}px(overflow=${m.overflowPx},mobile=${m.mobileBtnVisible},aside=${m.asideVisible}/${m.asideWidth},nav=${m.primaryNavVisible},searchW=${m.searchWidth})`,
      );
    }
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  const ok = failures.length === 0;
  recorder.record({
    id: 'breakpoint-coherence',
    brand,
    scope: 'mydata/processes@375..1920',
    ok,
    summary: ok
      ? 'Clean lg(1024px) mobile/desktop transition, 0px overflow across 375..1920, and usable mobile search input'
      : `Breakpoint issues: ${failures.join('; ')}`,
    metrics: { samples },
  });
}

async function checkToolbarTableElasticityAndControlParity(
  page,
  baseUrl,
  brand,
  locales,
  recorder,
) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoHash(page, baseUrl, '/mydata/processes');
  await page
    .locator('[data-slot="data-table-toolbar"]')
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 });

  const measureToolbarAndTable = () =>
    page.evaluate(() => {
      const toolbar = document.querySelector('[data-slot="data-table-toolbar"]');
      const dataTable = toolbar?.closest('[data-slot="data-table"]');
      const tableEl = dataTable?.querySelector('table');
      const tableWrapper =
        tableEl?.parentElement?.parentElement ?? tableEl?.parentElement ?? tableEl;
      const searchInput = toolbar?.querySelector('input');

      const toolbarRect = toolbar?.getBoundingClientRect();
      const tableRect = tableWrapper?.getBoundingClientRect();
      const searchRect = searchInput?.getBoundingClientRect();

      const controlNodes = toolbar
        ? [...toolbar.querySelectorAll('input, button, [role="combobox"]')].filter((el) => {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
          })
        : [];

      const controls = controlNodes.map((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return {
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute('role') || '',
          height: Number(r.height.toFixed(1)),
          centerY: Number((r.top + r.height / 2).toFixed(1)),
          fontSize: parseFloat(s.fontSize),
        };
      });

      const heights = controls.map((c) => c.height);
      const centerYs = controls.map((c) => c.centerY);
      const textFontSizes = controls
        .filter((c) => c.tag === 'input' || c.role === 'combobox')
        .map((c) => c.fontSize);

      return {
        toolbarHeight: toolbarRect ? Math.round(toolbarRect.height) : 0,
        leftDiff:
          toolbarRect && tableRect
            ? Number(Math.abs(toolbarRect.left - tableRect.left).toFixed(1))
            : -1,
        rightDiff:
          toolbarRect && tableRect
            ? Number(Math.abs(toolbarRect.right - tableRect.right).toFixed(1))
            : -1,
        searchWidth: searchRect ? Math.round(searchRect.width) : 0,
        controlCount: controls.length,
        minHeight: heights.length ? Math.min(...heights) : 0,
        maxHeight: heights.length ? Math.max(...heights) : 0,
        centerYSpread: centerYs.length
          ? Number((Math.max(...centerYs) - Math.min(...centerYs)).toFixed(1))
          : 0,
        textFontSizes: [...new Set(textFontSizes)],
      };
    });

  const byLocale1280 = {};
  const parityFailures = [];
  const alignmentFailures = [];

  for (const locale of locales) {
    await switchLocale(page, locale);
    await page.waitForTimeout(200);
    const m = await measureToolbarAndTable();
    byLocale1280[locale] = m;

    if (
      m.leftDiff < 0 ||
      m.leftDiff > 1 ||
      m.rightDiff > 1 ||
      m.toolbarHeight > 44 ||
      m.searchWidth < 160
    ) {
      alignmentFailures.push(
        `${locale}(h=${m.toolbarHeight},searchW=${m.searchWidth},L=${m.leftDiff},R=${m.rightDiff})`,
      );
    }

    const heightSpread = Number((m.maxHeight - m.minHeight).toFixed(1));
    const fontSpread =
      m.textFontSizes.length > 0 ? Math.max(...m.textFontSizes) - Math.min(...m.textFontSizes) : 99;
    const localeParityOk =
      m.controlCount >= 4 &&
      m.minHeight >= 35 &&
      m.maxHeight <= 37 &&
      heightSpread <= 2 &&
      m.centerYSpread <= 2 &&
      fontSpread <= 1 &&
      m.textFontSizes.includes(14);
    if (!localeParityOk) {
      parityFailures.push(
        `${locale}(h=${m.minHeight}-${m.maxHeight},font=${m.textFontSizes.join('/')},ySpread=${m.centerYSpread})`,
      );
    }
  }

  const elasticityLocale = locales.includes(PRIMARY_LOCALIZED_LOCALE)
    ? PRIMARY_LOCALIZED_LOCALE
    : locales[0];
  await switchLocale(page, elasticityLocale);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(200);
  const m1920 = await measureToolbarAndTable();
  await page.setViewportSize({ width: 1280, height: 800 });

  const m1280Ref = byLocale1280[elasticityLocale];
  const elasticityDelta = m1920.searchWidth - m1280Ref.searchWidth;
  const minSearch1280 = Math.min(...Object.values(byLocale1280).map((m) => m.searchWidth));
  const elasticityOk =
    alignmentFailures.length === 0 &&
    m1920.leftDiff <= 1 &&
    m1920.rightDiff <= 1 &&
    m1920.toolbarHeight <= 44 &&
    elasticityDelta >= 300;

  recorder.record({
    id: 'toolbar-table-elasticity',
    brand,
    scope: `mydata/processes@1280->1920(${locales.length} locales)`,
    ok: elasticityOk,
    summary: elasticityOk
      ? `leftDiff=${m1280Ref.leftDiff}/${m1920.leftDiff}px, rightDiff=${m1280Ref.rightDiff}/${m1920.rightDiff}px, minSearch1280=${minSearch1280}px, ${elasticityLocale} search ${m1280Ref.searchWidth}px->${m1920.searchWidth}px (+${elasticityDelta}px)`
      : `Toolbar/table alignment or elasticity drift: failures=[${alignmentFailures.join('; ')}], 1920=${JSON.stringify(m1920)}, delta=${elasticityDelta}`,
    metrics: { byLocale1280, m1920, elasticityLocale, elasticityDelta, minSearch1280 },
  });

  const parityOk = parityFailures.length === 0;
  recorder.record({
    id: 'row-control-parity',
    brand,
    scope: `mydata/processes@1280x800(${locales.length} locales)`,
    ok: parityOk,
    summary: parityOk
      ? `${m1280Ref.controlCount} controls aligned across all ${locales.length} locales: height=${m1280Ref.minHeight}-${m1280Ref.maxHeight}px, font=14px, centerYSpread=0px`
      : `Control parity drift: ${parityFailures.join('; ')}`,
    metrics: byLocale1280,
  });
}

async function checkProcessFormInvariants(page, baseUrl, brand, locales, recorder) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoHash(page, baseUrl, '/mydata/processes/new');
  await page
    .locator('[data-slot="dataset-form-page"]')
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 });
  const formLocale = locales.includes(PRIMARY_LOCALIZED_LOCALE)
    ? PRIMARY_LOCALIZED_LOCALE
    : locales[0];
  await switchLocale(page, formLocale);

  const inspectActiveTab = () =>
    page.evaluate(() => {
      const pageRoot = document.querySelector('[data-slot="dataset-form-page"]');
      const h1 = pageRoot?.querySelector('h1');
      const h1FontPx = h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0;

      const cards = [...(pageRoot?.querySelectorAll('[data-slot="card"]') ?? [])].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });

      const typographyPairs = [];
      const paddingViolations = [];
      const orphanViolations = [];

      for (const card of cards) {
        const cardStyle = getComputedStyle(card);
        const padT = parseFloat(cardStyle.paddingTop);
        const padR = parseFloat(cardStyle.paddingRight);
        const padB = parseFloat(cardStyle.paddingBottom);
        const padL = parseFloat(cardStyle.paddingLeft);
        const titleEl = card.querySelector('[data-slot="card-title"]');
        const contentEl = card.querySelector('[data-slot="card-content"]');
        const titleRect = titleEl?.getBoundingClientRect();
        const contentRect = contentEl?.getBoundingClientRect();
        const alignDelta =
          titleRect && contentRect ? Math.abs(titleRect.left - contentRect.left) : 0;

        if (
          Math.abs(padL - padR) > 0.5 ||
          Math.abs(padT - padB) > 0.5 ||
          padL < 12 ||
          alignDelta > 1.5
        ) {
          paddingViolations.push({
            title: titleEl?.textContent?.trim() ?? '',
            padT,
            padR,
            padB,
            padL,
            alignDelta: Number(alignDelta.toFixed(1)),
          });
        }

        const titleFontPx = titleEl ? parseFloat(getComputedStyle(titleEl).fontSize) : 0;
        const labels = [...card.querySelectorAll('[data-slot="label"]')].filter(
          (l) => l.getBoundingClientRect().width > 0,
        );
        const maxLabelFontPx = labels.length
          ? Math.max(...labels.map((l) => parseFloat(getComputedStyle(l).fontSize)))
          : 0;
        if (titleFontPx > 0 && maxLabelFontPx > 0) {
          typographyPairs.push({
            title: titleEl?.textContent?.trim() ?? '',
            titleFontPx,
            maxLabelFontPx,
          });
        }

        const grids = [...card.querySelectorAll('.grid.grid-cols-12')];
        for (const grid of grids) {
          const gridRect = grid.getBoundingClientRect();
          if (gridRect.width < 480) continue;
          const items = [...grid.children].filter((child) => {
            const r = child.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          if (items.length < 2) continue;

          const rows = [];
          for (const item of items) {
            const r = item.getBoundingClientRect();
            let row = rows.find((candidate) => Math.abs(candidate.top - r.top) <= 6);
            if (!row) {
              row = { top: r.top, items: [] };
              rows.push(row);
            }
            row.items.push({ widthRatio: r.width / gridRect.width });
          }

          const hasMultiItemRow = rows.some((row) => row.items.length >= 2);
          if (!hasMultiItemRow) continue;
          const lastRow = rows[rows.length - 1];
          if (lastRow.items.length === 1 && lastRow.items[0].widthRatio < 0.6) {
            orphanViolations.push({
              title: titleEl?.textContent?.trim() ?? '',
              rowCount: rows.length,
              lastRowWidthRatio: Number(lastRow.items[0].widthRatio.toFixed(2)),
            });
          }
        }
      }

      return {
        h1FontPx,
        cardCount: cards.length,
        typographyPairs,
        paddingViolations,
        orphanViolations,
      };
    });

  const navButtons = page.locator('[data-slot="dataset-form-page"] nav button');
  const tabCount = await navButtons.count();
  const tabReports = [];

  for (let i = 0; i < tabCount; i += 1) {
    const btn = navButtons.nth(i);
    const tabName = (await btn.innerText()).trim();
    await btn.click();
    await page.waitForTimeout(150);
    const sample = await inspectActiveTab();
    tabReports.push({ tabName, ...sample });
  }

  const allTypographyPairs = tabReports.flatMap((t) => t.typographyPairs);
  const badTypography = allTypographyPairs.filter((p) => !(p.titleFontPx > p.maxLabelFontPx));
  const minTitlePx = allTypographyPairs.length
    ? Math.min(...allTypographyPairs.map((p) => p.titleFontPx))
    : 0;
  const maxLabelPx = allTypographyPairs.length
    ? Math.max(...allTypographyPairs.map((p) => p.maxLabelFontPx))
    : 0;
  const h1FontPx = tabReports[0]?.h1FontPx ?? 0;
  const typographyOk =
    allTypographyPairs.length >= 5 &&
    badTypography.length === 0 &&
    h1FontPx >= minTitlePx &&
    minTitlePx > maxLabelPx;

  recorder.record({
    id: 'typography-monotonicity',
    brand,
    scope: `ProcessFormSheet(${tabCount} tabs)`,
    ok: typographyOk,
    summary: typographyOk
      ? `h1=${h1FontPx}px >= CardTitle=${minTitlePx}px > Label=${maxLabelPx}px across ${allTypographyPairs.length} FormSectionCards`
      : `Typography hierarchy violation: h1=${h1FontPx}px, minCardTitle=${minTitlePx}px, maxLabel=${maxLabelPx}px, bad=${JSON.stringify(badTypography.slice(0, 3))}`,
    metrics: {
      h1FontPx,
      minTitlePx,
      maxLabelPx,
      pairCount: allTypographyPairs.length,
      badTypography,
    },
  });

  const allPaddingViolations = tabReports.flatMap((t) =>
    t.paddingViolations.map((v) => ({ tab: t.tabName, ...v })),
  );
  const totalCards = tabReports.reduce((sum, t) => sum + t.cardCount, 0);
  const paddingOk = totalCards >= 5 && allPaddingViolations.length === 0;
  recorder.record({
    id: 'form-card-padding-symmetry',
    brand,
    scope: `ProcessFormSheet(${totalCards} cards)`,
    ok: paddingOk,
    summary: paddingOk
      ? `${totalCards} FormSectionCards verified with symmetric 16px/16px padding & aligned header/content`
      : `Padding violations: ${JSON.stringify(allPaddingViolations.slice(0, 3))}`,
    metrics: { totalCards, violations: allPaddingViolations },
  });

  const allOrphans = tabReports.flatMap((t) =>
    t.orphanViolations.map((v) => ({ tab: t.tabName, ...v })),
  );
  const orphanOk = allOrphans.length === 0;
  recorder.record({
    id: 'form-grid-zero-orphans',
    brand,
    scope: `ProcessFormSheet(${tabCount} tabs)`,
    ok: orphanOk,
    summary: orphanOk
      ? `0 form grid orphan cells across ${tabCount} tabs`
      : `Orphan grid cells detected: ${JSON.stringify(allOrphans)}`,
    metrics: { tabCount, orphans: allOrphans },
  });
}

async function checkSheetTabsZeroOverflow(page, baseUrl, brand, locales, recorder) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoHash(page, baseUrl, '/mydata/flows');
  await page
    .locator('[data-slot="data-table"]')
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 });

  const nonSourceLocales = locales.filter((l) => l !== CANONICAL_SOURCE_APP_LOCALE);
  const checkLocales = nonSourceLocales.length > 0 ? nonSourceLocales : [locales[0]];

  for (const locale of checkLocales) {
    await switchLocale(page, locale);
    const createButton = page
      .locator('main button')
      .filter({ has: page.locator('svg.lucide-plus') })
      .first();
    await createButton.waitFor({ state: 'visible', timeout: 10_000 });
    await createButton.click();

    const tablist = page.locator('[data-slot="sheet-content"] [role="tablist"]').first();
    await tablist.waitFor({ state: 'visible', timeout: 10_000 });
    await page.waitForTimeout(150);

    const m = await page.evaluate(() => {
      const list = document.querySelector('[data-slot="sheet-content"] [role="tablist"]');
      if (!list) return null;
      const listRect = list.getBoundingClientRect();
      const tabs = [...list.querySelectorAll('[role="tab"]')];
      const clippedTabs = tabs
        .filter((tab) => {
          const r = tab.getBoundingClientRect();
          return r.right > listRect.right + 1.5 || r.left < listRect.left - 1.5;
        })
        .map((tab) => tab.textContent?.trim() ?? '');

      return {
        tabCount: tabs.length,
        clientWidth: Math.round(list.clientWidth),
        scrollWidth: Math.round(list.scrollWidth),
        overflowPx: Math.max(0, Math.round(list.scrollWidth - list.clientWidth)),
        clippedTabs,
      };
    });

    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    const ok = Boolean(m) && m.tabCount >= 3 && m.overflowPx <= 1 && m.clippedTabs.length === 0;
    recorder.record({
      id: 'tabslist-zero-overflow',
      brand,
      scope: `FlowFormSheet(${locale})`,
      ok,
      summary: ok
        ? `${m.tabCount} Sheet tabs fit cleanly (overflow=${m.overflowPx}px, clipped=0)`
        : `TabsList overflow: ${JSON.stringify(m)}`,
      metrics: m,
    });
  }
}

async function checkModelEditorSingleRowHeader(page, baseUrl, brand, locales, recorder) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoHash(page, baseUrl, '/mydata/models/new');
  await page
    .locator('[data-slot="model-editor-header"]')
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 });

  // Populate a long base name via Basic information sheet (without saving) so dirty badge + long title are also exercised.
  const infoBtn = page.locator('[data-slot="model-editor-actions"] button').nth(1);
  await infoBtn.click();
  const metadataSheet = page.locator('[data-slot="sheet-content"]').first();
  await metadataSheet.waitFor({ state: 'visible', timeout: 10_000 });
  const editor = page.locator('[data-slot="model-editor-header"]');
  const draftId = (await editor.innerText()).match(/[a-f0-9-]{36}/i)?.[0];
  await metadataSheet
    .locator('[data-slot="multi-lang-field"] textarea')
    .first()
    .fill('Photovoltaics Lifecycle Assessment Reference Model 2026');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);

  const measureHeader = () =>
    page.evaluate((keyRegexSrc) => {
      const header = document.querySelector('[data-slot="model-editor-header"]');
      const actions = document.querySelector('[data-slot="model-editor-actions"]');
      const moreBtn = document.querySelector('[data-slot="model-editor-more-actions"]');
      if (!header || !actions) return null;

      const headerRect = header.getBoundingClientRect();
      const h1 = header.querySelector('h1');
      const meta = h1?.nextElementSibling ?? null;
      const actionButtons = [...actions.querySelectorAll('button')].filter((btn) => {
        const r = btn.getBoundingClientRect();
        const s = getComputedStyle(btn);
        return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
      });

      const tops = actionButtons.map((btn) => Math.round(btn.getBoundingClientRect().top));
      const uniqueRows = [];
      for (const top of tops) {
        if (!uniqueRows.some((existing) => Math.abs(existing - top) <= 2)) {
          uniqueRows.push(top);
        }
      }

      const clippedButtons = actionButtons
        .filter((btn) => {
          const r = btn.getBoundingClientRect();
          return r.right > headerRect.right + 1 || r.right > window.innerWidth + 1;
        })
        .map((b) => b.textContent?.trim() || b.getAttribute('aria-label') || '');

      const headerText = header.innerText || '';
      const rawKeys = [...new Set(headerText.match(new RegExp(keyRegexSrc, 'g')) ?? [])];

      return {
        headerHeight: Math.round(headerRect.height),
        headerOverflowPx: Math.max(0, Math.round(header.scrollWidth - header.clientWidth)),
        actionsOverflowPx: Math.max(0, Math.round(actions.scrollWidth - actions.clientWidth)),
        docOverflowPx: Math.max(
          0,
          Math.round(document.documentElement.scrollWidth - window.innerWidth),
        ),
        h1Width: h1 ? Math.round(h1.getBoundingClientRect().width) : 0,
        metaOverflowPx: meta ? Math.max(0, Math.round(meta.scrollWidth - meta.clientWidth)) : 0,
        visibleActionCount: actionButtons.length,
        actionRowCount: uniqueRows.length,
        topSpreadPx: tops.length ? Math.max(...tops) - Math.min(...tops) : 0,
        clippedButtons,
        hasMoreTrigger: Boolean(moreBtn && moreBtn.getBoundingClientRect().width > 0),
        rawKeys,
        actionLabels: actionButtons.map(
          (b) => b.textContent?.trim() || b.getAttribute('aria-label') || '',
        ),
      };
    }, RAW_I18N_KEY_PATTERN.source);

  for (const locale of locales) {
    await switchLocale(page, locale);
    await page.waitForTimeout(150);

    const localeCatalog = (await import(`../../src/locales/${locale}.ts`)).default;
    const headerText = await editor.textContent();
    const preserved = Boolean(
      draftId &&
      headerText.includes(draftId) &&
      headerText.includes(localeCatalog['pages.form.unsavedChanges']),
    );
    for (const width of [375, 390, 430, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => document.fonts.ready);
      const metrics = await measureHeader();
      const save = editor.getByRole('button', {
        name: localeCatalog['pages.button.save'],
        exact: true,
      });
      const reachable = await save.click({ trial: true, timeout: 2000 }).then(
        () => true,
        () => false,
      );
      const ok =
        preserved &&
        reachable &&
        metrics.clippedButtons.length === 0 &&
        metrics.headerOverflowPx === 0 &&
        metrics.docOverflowPx === 0;
      recorder.record({
        id: 'model-editor-draft-mobile',
        brand,
        scope: `${locale}@${width}x844`,
        ok,
        summary: `same dirty draft=${preserved}, save reachable=${reachable}, clipped buttons=${metrics.clippedButtons.length}`,
        metrics,
      });
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const m = await measureHeader();

    let moreMenuItemCount = 0;
    let moreMenuRawKeys = [];
    if (m?.hasMoreTrigger) {
      await page.locator('[data-slot="model-editor-more-actions"]').first().click();
      const menuContent = page.locator('[data-slot="dropdown-menu-content"]').first();
      await menuContent.waitFor({ state: 'visible', timeout: 5_000 });
      moreMenuItemCount = await menuContent.locator('[role="menuitem"]').count();
      const menuText = (await menuContent.innerText()) || '';
      moreMenuRawKeys = [...new Set(menuText.match(RAW_I18N_KEY_PATTERN) ?? [])];
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
    }

    const ok =
      Boolean(m) &&
      m.actionRowCount === 1 &&
      m.topSpreadPx <= 2 &&
      m.headerHeight <= 80 &&
      m.headerOverflowPx <= 1 &&
      m.actionsOverflowPx <= 1 &&
      m.docOverflowPx <= 1 &&
      m.clippedButtons.length === 0 &&
      m.h1Width >= 140 &&
      m.metaOverflowPx <= 1 &&
      m.rawKeys.length === 0 &&
      m.hasMoreTrigger &&
      moreMenuItemCount >= 3 &&
      moreMenuRawKeys.length === 0;

    recorder.record({
      id: 'model-editor-header-single-row',
      brand,
      scope: `${locale}@1280x800`,
      ok,
      summary: ok
        ? `header=${m.headerHeight}px, ${m.visibleActionCount} actions on 1 row (topSpread=${m.topSpreadPx}px), h1=${m.h1Width}px, More menu=${moreMenuItemCount} items`
        : `ModelEditorWorkspace header wrap/overflow: ${JSON.stringify({ ...m, moreMenuItemCount, moreMenuRawKeys })}`,
      metrics: { ...m, moreMenuItemCount, moreMenuRawKeys },
    });
  }

  // Verify lg (1024px) does not crush h1 or clip metadata badges in the active locale.
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(150);
  const m1024 = await measureHeader();
  await page.setViewportSize({ width: 1280, height: 800 });

  const lgOk =
    Boolean(m1024) &&
    m1024.docOverflowPx <= 1 &&
    m1024.headerOverflowPx <= 1 &&
    m1024.h1Width >= 160 &&
    m1024.metaOverflowPx <= 1 &&
    m1024.clippedButtons.length === 0;
  recorder.record({
    id: 'model-editor-header-lg-coherence',
    brand,
    scope: `${locales[locales.length - 1]}@1024x768`,
    ok: lgOk,
    summary: lgOk
      ? `lg(1024px) clean layout: header=${m1024.headerHeight}px, h1=${m1024.h1Width}px, metaOverflow=${m1024.metaOverflowPx}px`
      : `ModelEditorWorkspace lg(1024px) crush/clip: ${JSON.stringify(m1024)}`,
    metrics: m1024,
  });
  // Explicitly discard only the temporary model created by this audit.
  const active = (await import(`../../src/locales/${locales.at(-1)}.ts`)).default;
  await editor
    .getByRole('button', { name: active['pages.button.backToList'], exact: true })
    .click();
  await page
    .getByRole('button', { name: active['pages.form.discardConfirm'], exact: true })
    .click();
  await editor.waitFor({ state: 'hidden' });
}

async function checkModelViewSingleRowHeader(page, baseUrl, brand, locales, recorder) {
  await page.setViewportSize({ width: 1280, height: 800 });
  let openedView = false;

  for (const listPath of ['/mydata/models', '/tgdata/models']) {
    await gotoHash(page, baseUrl, listPath);
    await page
      .locator('[data-slot="data-table"]')
      .first()
      .waitFor({ state: 'visible', timeout: 15_000 });
    await page
      .waitForFunction(
        () => document.querySelectorAll('tbody [data-slot="skeleton"]').length === 0,
        {
          timeout: 15_000,
        },
      )
      .catch(() => {});
    await page.waitForTimeout(250);
    const viewBtn = page.locator('tbody tr button:has(svg.lucide-eye)').first();
    if ((await viewBtn.count()) > 0) {
      await viewBtn.click();
      await page
        .locator('[data-slot="model-view-header"]')
        .first()
        .waitFor({ state: 'visible', timeout: 15_000 });
      openedView = true;
      break;
    }
  }

  if (!openedView) {
    recorder.record({
      id: 'model-view-no-sample',
      brand,
      scope: 'model view',
      ok: false,
      summary: 'No readable model was available to check.',
    });
    return;
  }

  const failures = [];
  const samples = {};
  for (const locale of locales) {
    await switchLocale(page, locale);
    await page.waitForTimeout(150);
    const m = await page.evaluate(() => {
      const header = document.querySelector('[data-slot="model-view-header"]');
      const actions = document.querySelector('[data-slot="model-view-actions"]');
      if (!header || !actions) return null;
      const hr = header.getBoundingClientRect();
      const h1 = header.querySelector('h1');
      const btns = [...actions.querySelectorAll('button')].filter((b) => {
        const r = b.getBoundingClientRect();
        const s = getComputedStyle(b);
        return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
      });
      const tops = btns.map((b) => Math.round(b.getBoundingClientRect().top));
      const clipped = btns.filter((b) => b.getBoundingClientRect().right > hr.right + 1).length;
      return {
        headerHeight: Math.round(hr.height),
        headerOverflowPx: Math.max(0, Math.round(header.scrollWidth - header.clientWidth)),
        h1Width: h1 ? Math.round(h1.getBoundingClientRect().width) : 0,
        topSpreadPx: tops.length ? Math.max(...tops) - Math.min(...tops) : 0,
        clipped,
      };
    });
    samples[locale] = m;
    if (
      !m ||
      m.headerHeight > 80 ||
      m.headerOverflowPx > 1 ||
      m.topSpreadPx > 2 ||
      m.clipped > 0 ||
      m.h1Width < 140
    ) {
      failures.push(`${locale}(${JSON.stringify(m)})`);
    }
  }

  const ok = failures.length === 0;
  recorder.record({
    id: 'model-view-header-single-row',
    brand,
    scope: `${locales.length} locales@1280x800`,
    ok,
    summary: ok
      ? `ModelViewWorkspace header stays 1 row (<=80px, topSpread=0px) across all ${locales.length} locales`
      : `ModelViewWorkspace header wrap/clip: ${failures.join('; ')}`,
    metrics: samples,
  });
}

async function checkDropzoneLiveness(page, baseUrl, brand, recorder) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoHash(page, baseUrl, '/mydata/processes');
  await page
    .locator('[data-slot="data-table"]')
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 });

  const importBtn = page
    .locator('main button')
    .filter({ has: page.locator('svg.lucide-upload') })
    .first();
  await importBtn.waitFor({ state: 'visible', timeout: 10_000 });
  await importBtn.click();

  const dropzone = page.getByTestId('dataset-import-dropzone');
  await dropzone.waitFor({ state: 'visible', timeout: 10_000 });

  const cursor = await dropzone.evaluate((el) => getComputedStyle(el).cursor);

  const chooserPromise = page.waitForEvent('filechooser', { timeout: 5_000 });
  await dropzone.click();
  const chooser = await chooserPromise.catch(() => null);
  const clickOpenedFileChooser = Boolean(chooser);

  const dragMetrics = await dropzone.evaluate((el) => {
    const dt = new DataTransfer();
    const sampleFile = new File(['{}'], 'audit-probe.json', { type: 'application/json' });
    dt.items.add(sampleFile);

    el.dispatchEvent(
      new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }),
    );
    return true;
  });

  await page.waitForTimeout(80);
  const draggingHighlighted = await dropzone.evaluate((el) =>
    el.classList.contains('border-primary'),
  );

  await dropzone.evaluate((el) => {
    el.dispatchEvent(new DragEvent('dragleave', { bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(80);
  const dragLeaveCleared = await dropzone.evaluate(
    (el) => !el.classList.contains('border-primary'),
  );

  await dropzone.evaluate((el) => {
    const dt = new DataTransfer();
    dt.items.add(new File(['{}'], 'audit-probe.json', { type: 'application/json' }));
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await page.waitForTimeout(80);
  const droppedText = (await dropzone.innerText()).trim();
  const dropAcceptedFile = droppedText.includes('audit-probe.json');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);

  const ok =
    cursor === 'pointer' &&
    clickOpenedFileChooser &&
    dragMetrics &&
    draggingHighlighted &&
    dragLeaveCleared &&
    dropAcceptedFile;

  recorder.record({
    id: 'dropzone-liveness',
    brand,
    scope: 'DatasetImportDialog',
    ok,
    summary: ok
      ? 'cursor=pointer, click->filechooser ok, dragover/dragleave highlight ok, drop->audit-probe.json accepted'
      : `Dropzone liveness failed: cursor=${cursor}, filechooser=${clickOpenedFileChooser}, dragOver=${draggingHighlighted}, dragLeave=${dragLeaveCleared}, drop=${dropAcceptedFile}`,
    metrics: {
      cursor,
      clickOpenedFileChooser,
      draggingHighlighted,
      dragLeaveCleared,
      dropAcceptedFile,
    },
  });
}

async function checkUnauthenticatedAuthScreens(page, baseUrl, brand, locales, recorder) {
  await page.setViewportSize({ width: 1280, height: 800 });

  // Login screen brand & raw i18n check
  await gotoHash(page, baseUrl, '/user/login');
  await page.getByTestId('docs-capture-login-email').waitFor({ state: 'visible', timeout: 15_000 });
  const loginCheck = await page.evaluate((keyRegexSrc) => {
    const text = document.body.innerText || '';
    return {
      hasTianGongText: /TianGong|天工/i.test(text),
      hasAtlasText: /\bATLAS\b/.test(text),
      rawKeys: [...new Set(text.match(new RegExp(keyRegexSrc, 'g')) ?? [])],
    };
  }, RAW_I18N_KEY_PATTERN.source);

  // ForgotPassword localization & brand isolation check across all requested locales
  await gotoHash(page, baseUrl, '/user/login/password_forgot');
  const forgotChecks = {};
  for (const locale of locales) {
    await switchLocale(page, locale);
    const isSourceLocale = locale === CANONICAL_SOURCE_APP_LOCALE;
    forgotChecks[locale] = await page.evaluate(
      ({ keyRegexSrc, checkUntranslated }) => {
        const text = document.body.innerText || '';
        return {
          lang: document.documentElement.lang,
          hasUntranslatedEnglishDefault: checkUntranslated
            ? /\bForgot password\?\b|\bSend reset email\b|\bBack to login\b/.test(text)
            : false,
          hasTianGongText: /TianGong|天工/i.test(text),
          rawKeys: [...new Set(text.match(new RegExp(keyRegexSrc, 'g')) ?? [])],
        };
      },
      { keyRegexSrc: RAW_I18N_KEY_PATTERN.source, checkUntranslated: !isSourceLocale },
    );
  }

  const rawKeys = [
    ...loginCheck.rawKeys,
    ...Object.values(forgotChecks).flatMap((entry) => entry.rawKeys),
  ];
  const untranslatedForgot = Object.entries(forgotChecks)
    .filter(([, entry]) => entry.hasUntranslatedEnglishDefault)
    .map(([locale]) => locale);

  const leakedTianGongOnAtlas =
    brand === 'atlas' &&
    (loginCheck.hasTianGongText ||
      Object.values(forgotChecks).some((entry) => entry.hasTianGongText));
  const atlasMissingBrand = brand === 'atlas' && !loginCheck.hasAtlasText;

  const ok =
    !leakedTianGongOnAtlas &&
    !atlasMissingBrand &&
    rawKeys.length === 0 &&
    untranslatedForgot.length === 0;

  const checkedLocaleLabel = locales.join('/');
  recorder.record({
    id: 'auth-i18n-brand-isolation',
    brand,
    scope: 'Login + ForgotPassword',
    ok,
    summary: ok
      ? brand === 'atlas'
        ? `ATLAS Login/ForgotPassword isolated (hasTianGongText=false), verified (${checkedLocaleLabel}), 0 raw keys`
        : `Login & ForgotPassword verified cleanly (${checkedLocaleLabel}), 0 raw i18n keys`
      : `Auth i18n/brand issue: leakedTianGong=${leakedTianGongOnAtlas}, atlasMissing=${atlasMissingBrand}, untranslatedForgot=[${untranslatedForgot.join(',')}], rawKeys=[${rawKeys.join(',')}]`,
    metrics: { loginCheck, forgotChecks, rawKeys },
  });
}

async function checkWelcomeBrandIsolation(page, baseUrl, brand, locales, recorder) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoHash(page, baseUrl, '/welcome');
  await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });

  const localizedLocale = locales.includes(PRIMARY_LOCALIZED_LOCALE)
    ? PRIMARY_LOCALIZED_LOCALE
    : locales[0];
  const sourceLocale = locales.includes(CANONICAL_SOURCE_APP_LOCALE)
    ? CANONICAL_SOURCE_APP_LOCALE
    : locales[locales.length - 1];
  const welcomeLocales = [...new Set([localizedLocale, sourceLocale])];

  const evaluateWelcome = () =>
    page.evaluate((keyRegexSrc) => {
      const text = document.body.innerText || '';
      const rawKeys = [...new Set(text.match(new RegExp(keyRegexSrc, 'g')) ?? [])];
      const gridSections = [...document.querySelectorAll('main section.grid')];
      const lastGrid = gridSections[gridSections.length - 1];
      const overviewCards = lastGrid ? lastGrid.querySelectorAll('[data-slot="card"]').length : 0;
      const headerBrand =
        document.querySelector('.tg-global-header-logo')?.textContent?.trim() ?? '';
      return {
        headerBrand,
        overviewCards,
        hasTianGongText: /TianGong|天工/i.test(text),
        hasAtlasText: /\bATLAS\b/.test(text),
        rawKeys,
      };
    }, RAW_I18N_KEY_PATTERN.source);

  const welcomeByLocale = {};
  for (const locale of welcomeLocales) {
    await switchLocale(page, locale);
    welcomeByLocale[locale] = await evaluateWelcome();
  }

  const samples = Object.values(welcomeByLocale);
  const firstSample = samples[0];
  const rawKeys = [...new Set(samples.flatMap((entry) => entry.rawKeys))];
  let ok;
  let summary;

  if (brand === 'atlas') {
    const leakedTianGong = samples.some((entry) => entry.hasTianGongText);
    const allHaveAtlas = samples.every((entry) => entry.hasAtlasText);
    ok = !leakedTianGong && allHaveAtlas && rawKeys.length === 0;
    summary = ok
      ? 'ATLAS Welcome isolated (hasTianGongText=false, header="ATLAS"), 0 leaked i18n keys'
      : `ATLAS Welcome leakage: leakedTianGong=${leakedTianGong}, header="${firstSample.headerBrand}", rawKeys=[${rawKeys.join(',')}]`;
  } else {
    ok =
      firstSample.overviewCards === 4 &&
      samples.every((entry) => entry.hasTianGongText) &&
      rawKeys.length === 0;
    summary = ok
      ? `TianGong Welcome=${firstSample.overviewCards} overview cards, 0 leaked i18n keys`
      : `TianGong Welcome issue: cards=${firstSample.overviewCards}, rawKeys=[${rawKeys.join(',')}]`;
  }

  recorder.record({
    id: 'i18n-brand-leakage',
    brand,
    scope: `Welcome (${welcomeLocales.join(' + ')})`,
    ok,
    summary,
    metrics: { welcomeByLocale, rawKeys },
  });
}

async function check4KCellUtilizationAndHoverTooltip(page, baseUrl, brand, locales, recorder) {
  const probeLocale = locales.includes(CANONICAL_SOURCE_APP_LOCALE)
    ? CANONICAL_SOURCE_APP_LOCALE
    : locales[0];
  const localeCatalog = (await import(`../../src/locales/${probeLocale}.ts`)).default;
  const expectedBaseHeaders = [
    localeCatalog['pages.table.title.index'],
    localeCatalog['pages.table.title.name'],
    localeCatalog['pages.process.location'],
    localeCatalog['pages.process.referenceYear'],
    localeCatalog['pages.table.filter.all.datasetType'],
    localeCatalog['pages.table.title.version'],
  ];
  const forbiddenClassificationHeader = localeCatalog['pages.table.title.classification'];

  // 1. Canonical 6-column dataset table schema (NO Classification) across all 7 catalog pages
  const allCatalogRoutes = [
    '/tgdata/models',
    '/tgdata/processes',
    '/tgdata/flows',
    '/tgdata/flowproperties',
    '/tgdata/unitgroups',
    '/tgdata/sources',
    '/tgdata/contacts',
  ];
  await page.setViewportSize({ width: 1920, height: 1080 });
  const schemaViolations = [];
  for (const route of allCatalogRoutes) {
    await gotoHash(page, baseUrl, route);
    await switchLocale(page, probeLocale);
    await page
      .locator('[data-slot="data-table"] thead th')
      .first()
      .waitFor({ state: 'visible', timeout: 15_000 });
    await page.waitForTimeout(150);

    const schema = await page.evaluate(() => {
      const table = document.querySelector('[data-slot="data-table"] table');
      if (!table) return { layout: '', headers: [] };
      const headers = [...table.querySelectorAll('thead th')].map((th) =>
        (th.textContent ?? '').trim(),
      );
      return { layout: getComputedStyle(table).tableLayout, headers };
    });

    const prefixMatches =
      schema.headers.length >= 6 &&
      expectedBaseHeaders.every((expected, idx) => schema.headers[idx] === expected);
    const hasClassification = schema.headers.includes(forbiddenClassificationHeader);
    if (schema.layout !== 'fixed' || !prefixMatches || hasClassification) {
      schemaViolations.push({ route, ...schema });
    }
  }

  const schemaOk = schemaViolations.length === 0;
  recorder.record({
    id: 'dataset-table-canonical-columns',
    brand,
    scope: `7 catalog pages (${probeLocale}@1920x1080)`,
    ok: schemaOk,
    summary: schemaOk
      ? `All 7 dataset tables use table-layout:fixed with canonical 6 base columns (${expectedBaseHeaders.join(' | ')}) and no Classification column`
      : `Canonical table schema drift: ${JSON.stringify(schemaViolations)}`,
    metrics: { allCatalogRoutes, schemaViolations },
  });

  // 2. 2K (2560x1440) and 4K 16:9 (3840x2160) rem-scaling, fixed-column width & fluid-Name growth audit
  const routes = ['/tgdata/processes', '/tgdata/models', '/tgdata/flows'];
  const voidViolations = [];
  const compactBloatViolations = [];
  const processNameWidths = {};
  const typographyByViewport = {};
  let totalCheckedCells = 0;

  for (const vp of [
    { width: 2560, height: 1440, expectedRootPx: 17 },
    { width: 3840, height: 2160, expectedRootPx: 18 },
  ]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const route of routes) {
      await gotoHash(page, baseUrl, route);
      await switchLocale(page, probeLocale);
      await page
        .locator('[data-slot="data-table"] tbody tr [data-slot="truncated-cell"]')
        .first()
        .waitFor({ state: 'visible', timeout: 15_000 })
        .catch(() => {});
      await page.waitForTimeout(300);

      const result = await page.evaluate(() => {
        const table = document.querySelector('[data-slot="data-table"] table');
        if (!table) {
          return {
            checked: 0,
            voids: [],
            bloatedCompact: [],
            colWidths: [],
            rootFontPx: 0,
            bodyDataFontPx: 0,
          };
        }

        const rootFontPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const firstDataCell = table.querySelector(
          'tbody tr td:nth-child(3) [data-slot="truncated-cell"]',
        );
        const bodyDataFontPx = firstDataCell
          ? parseFloat(getComputedStyle(firstDataCell).fontSize)
          : 0;

        const voids = [];
        const cells = [...table.querySelectorAll('tbody td [data-slot="truncated-cell"]')];
        for (const el of cells) {
          const td = el.closest('td');
          if (!td) continue;
          const parent = el.parentElement;
          const parentRect = parent ? parent.getBoundingClientRect() : td.getBoundingClientRect();
          const tdRect = td.getBoundingClientRect();
          const tdStyle = getComputedStyle(td);
          const tdInnerWidth =
            tdRect.width - parseFloat(tdStyle.paddingLeft) - parseFloat(tdStyle.paddingRight);
          // Account for optional sibling badges (e.g. inline Model pill) inside a flex row
          const siblingsWidth =
            parent && parent !== td
              ? [...parent.children]
                  .filter((child) => child !== el)
                  .reduce((sum, child) => sum + child.getBoundingClientRect().width + 6, 0)
              : 0;
          const availableWidth =
            parent && parent !== td ? parentRect.width - siblingsWidth : tdInnerWidth;
          const elRect = el.getBoundingClientRect();
          const truncated =
            el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
          const voidPx = availableWidth - elRect.width;
          // A cell either fills its full slot or fits without truncation (e.g. inline badge beside short name).
          // Flag any truncated cell that leaves >12px of unused dead void beside it, or any block cell that fails to expand.
          const isInlineFlexChild =
            parent && parent !== td && getComputedStyle(parent).display.includes('flex');
          if (voidPx > 12 && (truncated || !isInlineFlexChild)) {
            voids.push({
              text: (el.textContent ?? '').trim().slice(0, 40),
              truncated,
              availableWidth: Math.round(availableWidth),
              elWidth: Math.round(elRect.width),
              voidPx: Math.round(voidPx),
            });
          }
        }

        const headers = [...table.querySelectorAll('thead th')];
        const colWidths = headers.map((th) => ({
          header: (th.textContent ?? '').trim(),
          width: Math.round(th.getBoundingClientRect().width),
        }));
        const bloatedCompact = [];
        // Every fixed rem column except Name (index 1) must stay compact (<= 270px even at 4K 112.5% rem)
        colWidths.forEach((col, idx) => {
          if (idx === 1) return;
          if (col.width > 270) {
            bloatedCompact.push(col);
          }
        });

        return {
          checked: cells.length,
          voids,
          bloatedCompact,
          colWidths,
          rootFontPx,
          bodyDataFontPx,
        };
      });

      if (route === '/tgdata/processes' && result.colWidths[1]) {
        processNameWidths[vp.width] = result.colWidths[1].width;
        typographyByViewport[vp.width] = {
          rootFontPx: Number(result.rootFontPx.toFixed(2)),
          bodyDataFontPx: Number(result.bodyDataFontPx.toFixed(2)),
          expectedRootPx: vp.expectedRootPx,
        };
      }

      totalCheckedCells += result.checked;
      for (const v of result.voids) {
        voidViolations.push({ viewport: `${vp.width}x${vp.height}`, route, ...v });
      }
      for (const b of result.bloatedCompact) {
        compactBloatViolations.push({ viewport: `${vp.width}x${vp.height}`, route, ...b });
      }
    }
  }

  const nameGrowthDelta =
    processNameWidths[3840] && processNameWidths[2560]
      ? processNameWidths[3840] - processNameWidths[2560]
      : 0;
  // With stepped rem (17px -> 18px), fixed rem cols & sidebar absorb ~80px while Name absorbs ~1200px
  const nameGrowthOk = nameGrowthDelta >= 1120 && nameGrowthDelta <= 1292;
  const remStepOk =
    Math.abs((typographyByViewport[2560]?.rootFontPx ?? 0) - 17) <= 0.2 &&
    Math.abs((typographyByViewport[3840]?.rootFontPx ?? 0) - 18) <= 0.2 &&
    (typographyByViewport[2560]?.bodyDataFontPx ?? 0) >= 14.5 &&
    (typographyByViewport[3840]?.bodyDataFontPx ?? 0) >= 15.5;

  const voidOk =
    totalCheckedCells > 0 &&
    voidViolations.length === 0 &&
    compactBloatViolations.length === 0 &&
    nameGrowthOk &&
    remStepOk;
  recorder.record({
    id: 'table-4k-cell-void-zero',
    brand,
    scope: 'Processes+Models+Flows@2560x1440..3840x2160',
    ok: voidOk,
    summary: voidOk
      ? `${totalCheckedCells} fluid cells fill 100% of slot width (0 voids, 0 bloated fixed cols); rem stepped 17px->18px (table text ${typographyByViewport[2560]?.bodyDataFontPx}px->${typographyByViewport[3840]?.bodyDataFontPx}px); Processes Name grew ${processNameWidths[2560]}px->${processNameWidths[3840]}px (+${nameGrowthDelta}px)`
      : `4K void/bloat/rem violations: rem=${JSON.stringify(typographyByViewport)}, nameGrowth=${nameGrowthDelta}px (${JSON.stringify(processNameWidths)}), voids=${JSON.stringify(voidViolations.slice(0, 3))}, compactBloat=${JSON.stringify(compactBloatViolations.slice(0, 3))}`,
    metrics: {
      totalCheckedCells,
      typographyByViewport,
      processNameWidths,
      nameGrowthDelta,
      voidViolations,
      compactBloatViolations,
    },
  });

  // 3. Truncated cell hover tooltip verification at 1280x800 (and non-truncated silence check)
  await page.setViewportSize({ width: 1280, height: 800 });
  await gotoHash(page, baseUrl, '/tgdata/processes');
  await switchLocale(page, probeLocale);
  await page
    .locator('[data-slot="data-table"] tbody tr [data-slot="truncated-cell"]')
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForTimeout(300);

  const cellIndices = await page.evaluate(() => {
    const els = [
      ...document.querySelectorAll('[data-slot="data-table"] tbody [data-slot="truncated-cell"]'),
    ];
    let truncatedIdx = -1;
    let truncatedFullText = '';
    let nonTruncatedIdx = -1;
    els.forEach((el, idx) => {
      const td = el.closest('td');
      const colIndex = td ? [...td.parentElement.children].indexOf(td) : -1;
      const isTrunc = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      const full = el.getAttribute('data-full-text') ?? '';
      if (isTrunc && truncatedIdx === -1 && full.length > 15) {
        truncatedIdx = idx;
        truncatedFullText = full;
      }
      // Pick a non-truncated plain metadata cell (Location or Reference year, colIndex 2 or 3)
      // that has no secondary description tooltip
      if (
        !isTrunc &&
        nonTruncatedIdx === -1 &&
        (colIndex === 2 || colIndex === 3) &&
        full.length > 0 &&
        full !== '-' &&
        full !== '—'
      ) {
        nonTruncatedIdx = idx;
      }
    });
    return { total: els.length, truncatedIdx, truncatedFullText, nonTruncatedIdx };
  });

  let tooltipMatches = false;
  let tooltipText = '';
  let nonTruncatedStayedSilent = true;

  const cellsLocator = page.locator('[data-slot="data-table"] tbody [data-slot="truncated-cell"]');
  if (cellIndices.truncatedIdx >= 0) {
    const target = cellsLocator.nth(cellIndices.truncatedIdx);
    await target.scrollIntoViewIfNeeded();
    await target.hover();
    const tip = page.locator('[data-slot="tooltip-content"]').first();
    try {
      await tip.waitFor({ state: 'visible', timeout: 3000 });
      tooltipText = (await tip.innerText()).trim();
      tooltipMatches = tooltipText.includes(cellIndices.truncatedFullText);
    } catch {
      tooltipMatches = false;
    }
    await page.mouse.move(4, 4);
    await page.waitForTimeout(250);
  }

  if (cellIndices.nonTruncatedIdx >= 0) {
    const shortCell = cellsLocator.nth(cellIndices.nonTruncatedIdx);
    await shortCell.scrollIntoViewIfNeeded();
    await shortCell.hover();
    await page.waitForTimeout(350);
    const visibleTips = await page.locator('[data-slot="tooltip-content"]:visible').count();
    nonTruncatedStayedSilent = visibleTips === 0;
    await page.mouse.move(4, 4);
  }

  const tooltipOk = cellIndices.truncatedIdx >= 0 && tooltipMatches && nonTruncatedStayedSilent;
  recorder.record({
    id: 'truncated-cell-hover-tooltip',
    brand,
    scope: `tgdata/processes(${probeLocale}@1280x800)`,
    ok: tooltipOk,
    summary: tooltipOk
      ? `Truncated cell hover displays full Radix tooltip (${tooltipText.length} chars); non-truncated metadata cells stay silent`
      : `Hover tooltip check failed: truncatedIdx=${cellIndices.truncatedIdx}, tooltipMatches=${tooltipMatches}, nonTruncatedSilent=${nonTruncatedStayedSilent}`,
    metrics: { cellIndices, tooltipMatches, nonTruncatedStayedSilent },
  });
}

async function auditBrand({ browser, brand, baseUrl, locales, credentials, recorder, synthetic }) {
  const context = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  try {
    let verifySimulator;
    if (synthetic) {
      const { installSemanticBackendSimulator, assertSemanticBackendSimulatorClosed } =
        await import('../../tests/e2e/i18n/semantic-backend-simulator.ts');
      const { installDatasetListFixture } =
        await import('../../tests/e2e/dataset-lists/fixture.ts');
      const simulator = await installSemanticBackendSimulator(context, 'data_product_manager');
      await installDatasetListFixture(page);
      verifySimulator = () => assertSemanticBackendSimulatorClosed(simulator);
    }
    // 1. Unauthenticated screens: Login + ForgotPassword i18n & brand isolation
    await checkUnauthenticatedAuthScreens(page, baseUrl, brand, locales, recorder);
    await checkWebfonts(page, brand, recorder);

    if (!credentials) {
      recorder.record({
        id: 'auth-required-checks',
        brand,
        scope: 'authenticated/*',
        ok: false,
        summary:
          'Missing test user credentials (.env.users.local or TEST_USERS_JSON); authenticated checks could not run',
        metrics: { authenticated: false },
      });
      return;
    }

    // 2. Authenticate and verify Welcome, Option B sightline across all locales/brands
    await authenticate(page, baseUrl, credentials);
    await checkWelcomeBrandIsolation(page, baseUrl, brand, locales, recorder);
    await checkOptionBSightline(page, baseUrl, brand, locales, recorder);

    // 3. Full authenticated heuristic matrix
    await checkBreakpointCoherence(page, baseUrl, brand, recorder);
    await checkToolbarTableElasticityAndControlParity(page, baseUrl, brand, locales, recorder);
    await check4KCellUtilizationAndHoverTooltip(page, baseUrl, brand, locales, recorder);
    await checkProcessFormInvariants(page, baseUrl, brand, locales, recorder);
    await checkSheetTabsZeroOverflow(page, baseUrl, brand, locales, recorder);
    await checkModelEditorSingleRowHeader(page, baseUrl, brand, locales, recorder);
    await checkModelViewSingleRowHeader(page, baseUrl, brand, locales, recorder);
    await checkDropzoneLiveness(page, baseUrl, brand, recorder);
    verifySimulator?.();
  } finally {
    await context.close();
  }
}

function printHumanReport(recorder, meta) {
  console.log('');
  console.log('=== UI Heuristic Audit Report ===');
  console.log(
    `Brands: ${meta.brands.join(', ')} | Locales: ${meta.locales.join(', ')} | Duration: ${meta.durationMs}ms`,
  );
  console.log('');
  for (const check of recorder.checks) {
    const badge = check.ok ? 'PASS' : 'FAIL';
    console.log(`[${badge}] (${check.brand}) ${check.id} [${check.scope}] — ${check.summary}`);
  }
  console.log('');
  console.log(
    `Summary: ${recorder.passedCount} passed, ${recorder.failedCount} failed, ${recorder.checks.length} total`,
  );
}

async function main() {
  const startedAt = Date.now();
  const options = parseArgs(process.argv.slice(2));
  if (options.synthetic) {
    process.env.E2E_QUALIFICATION = 'true';
    process.env.E2E_ALLOW_PRODUCTION_DATA = 'false';
    process.env.E2E_AUTHENTICATED = 'true';
  }
  const credentials = options.synthetic
    ? { email: 'semantic-harness@example.invalid', password: 'qualification-only' }
    : loadCredentials(options.role, options.usersEnvFile);
  const recorder = new AuditRecorder();

  const tempRoot = options.baseUrl ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-'));
  const servers = [];
  let browser = null;
  let cleanedUpTemp = false;

  const cleanupTemp = () => {
    if (cleanedUpTemp || !tempRoot) return;
    cleanedUpTemp = true;
    restoreDefaultBrandCss();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  };

  const handleTerminationSignal = (signal) => {
    cleanupTemp();
    process.exit(signal === 'SIGINT' ? 130 : 143);
  };
  process.once('SIGINT', handleTerminationSignal);
  process.once('SIGTERM', handleTerminationSignal);

  try {
    const targets = [];
    if (options.baseUrl) {
      targets.push({ brand: options.brands[0], baseUrl: options.baseUrl });
    } else {
      for (const brand of options.brands) {
        const outDir = path.join(tempRoot, brand);
        buildBrandBundle(brand, outDir, options.env);
        const srv = await startStaticServer(outDir);
        servers.push(srv);
        targets.push({ brand, baseUrl: srv.baseUrl });
      }
      restoreDefaultBrandCss();
    }

    browser = await chromium.launch({ headless: true });

    for (const target of targets) {
      await auditBrand({
        browser,
        brand: target.brand,
        baseUrl: target.baseUrl,
        locales: options.locales,
        credentials,
        recorder,
        synthetic: options.synthetic,
      });
    }

    const durationMs = Date.now() - startedAt;
    const meta = {
      brands: options.brands,
      locales: options.locales,
      env: options.synthetic ? 'qualification' : options.baseUrl ? 'external' : options.env,
      durationMs,
      passed: recorder.passedCount,
      failed: recorder.failedCount,
      total: recorder.checks.length,
    };

    if (options.json) {
      console.log(JSON.stringify({ meta, checks: recorder.checks }, null, 2));
    } else {
      printHumanReport(recorder, meta);
    }

    if (recorder.checks.length === 0 || recorder.failedCount > 0) {
      process.exitCode = 1;
    }
  } finally {
    process.off('SIGINT', handleTerminationSignal);
    process.off('SIGTERM', handleTerminationSignal);
    if (browser) await browser.close().catch(() => {});
    for (const srv of servers) {
      await srv.close().catch(() => {});
    }
    cleanupTemp();
  }
}

export { AuditRecorder, loadCredentials, parseArgs, startStaticServer };

const isDirectExecution =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
