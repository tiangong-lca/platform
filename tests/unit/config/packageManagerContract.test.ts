import fs from 'node:fs';
import path from 'node:path';

const repositoryRoot = path.resolve(__dirname, '../../..');
const pinnedPnpmSetup = 'uses: pnpm/setup@731dfb6463bbd11c11fd0ee11fe00ed0e36d48a1 # v3.2.0';
const expectedPnpmVersion = '11.24.0';

function read(relativePath: string): string {
  return fs.readFileSync(path.join(repositoryRoot, relativePath), 'utf8');
}

function trackedRuntimeSources(): Array<{ relativePath: string; source: string }> {
  return ['src', 'tests']
    .flatMap((directory) =>
      (fs.readdirSync(path.join(repositoryRoot, directory), { recursive: true }) as string[])
        .filter((relativePath) => /\.(?:[cm]?[jt]sx?)$/u.test(relativePath))
        .map((relativePath) => path.join(directory, relativePath)),
    )
    .map((relativePath) => ({ relativePath, source: read(relativePath) }));
}

describe('pnpm package-manager contract', () => {
  it('pins the exact Node 24 and pnpm 11 toolchain and keeps one pnpm lockfile', () => {
    const packageJson = JSON.parse(read('package.json'));
    const applicationDockerfile = read('Dockerfile.app');
    const e2eDockerfile = read('docker/e2e/Dockerfile');
    const e2eEnvironment = JSON.parse(read('docker/e2e/environment.json'));
    const workflows = fs
      .readdirSync(path.join(repositoryRoot, '.github/workflows'))
      .map((fileName) => ({ fileName, source: read(`.github/workflows/${fileName}`) }));

    expect(packageJson.packageManager).toBe(`pnpm@${expectedPnpmVersion}`);
    expect(packageJson.engines).toEqual({ node: '24.19.0', pnpm: expectedPnpmVersion });
    expect(read('.nvmrc').trim()).toBe('24.19.0');
    expect(applicationDockerfile).toMatch(/^FROM node:24\.19\.0-alpine@sha256:[a-f0-9]{64}$/mu);
    expect(applicationDockerfile).toContain(`pnpm@${expectedPnpmVersion}`);
    expect(e2eDockerfile).toMatch(
      /^ARG NODE_IMAGE=node:24\.19\.0-bookworm-slim@sha256:[a-f0-9]{64}$/mu,
    );
    expect(e2eDockerfile).toContain(`pnpm@${expectedPnpmVersion}`);
    expect(e2eEnvironment).toMatchObject({
      nodeImage:
        'node:24.19.0-bookworm-slim@sha256:a9f5f7c91a432850b2a8a7797adf5eadb6c733ceed61167806cee7ea7fbc29df',
      nodeMajor: 24,
      nodeVersion: '24.19.0',
    });
    expect(e2eDockerfile).toContain(`ARG NODE_IMAGE=${e2eEnvironment.nodeImage}`);
    for (const workflow of workflows) {
      expect(workflow).toEqual({
        fileName: workflow.fileName,
        source: expect.not.stringMatching(
          /11\.(?:22|23)\.0|node@24(?:\s|$)|node-version:\s*24(?:\s|$)/mu,
        ),
      });
    }
    for (const workflow of workflows.filter(({ source }) => source.includes('uses: pnpm/setup@'))) {
      expect(workflow.source).toContain(pinnedPnpmSetup);
      expect(workflow.source).toContain(`version: ${expectedPnpmVersion}`);
      expect(workflow.source).toContain('runtime: node@24.19.0');
    }
    for (const workflow of workflows.filter(({ source }) =>
      source.includes('uses: actions/setup-node@'),
    )) {
      expect(workflow.source).toContain('node-version: 24.19.0');
    }
    expect(packageJson.devDependencies.vitest).toBe('4.1.12');
    expect(JSON.parse(read('.ncurc.json')).reject).toContain('@types/node');
    expect(fs.existsSync(path.join(repositoryRoot, 'pnpm-lock.yaml'))).toBe(true);
    expect(fs.existsSync(path.join(repositoryRoot, 'package-lock.json'))).toBe(false);
    expect(fs.existsSync(path.join(repositoryRoot, 'yarn.lock'))).toBe(false);
  });

  it('pins the released SDK and removes its retired compiler-generation graph', () => {
    const packageJson = JSON.parse(read('package.json'));
    const lockfile = read('pnpm-lock.yaml');

    expect(packageJson.dependencies['@tiangong-lca/tidas-sdk']).toBe('0.9.0');
    expect(packageJson.devDependencies.typescript).toBe('7.0.2');
    expect(lockfile).toMatch(/^\s{2}'?@tiangong-lca\/tidas-sdk@0\.9\.0'?\s*:/mu);
    expect(lockfile).toMatch(/^\s{2}typescript@7\.0\.2\s*:/mu);
    expect(lockfile).not.toMatch(/^\s{2}typescript@[0-6]\./mu);
    expect(lockfile).not.toMatch(/^\s{2}(?:'@typescript\/vfs|ts-to-zod)@/mu);
  });

  it('uses only the reviewed isolated-linker compatibility and build policy', () => {
    const workspace = read('pnpm-workspace.yaml');

    expect(workspace).not.toContain("  - '@ant-design/*'");
    expect(workspace).toMatch(/esbuild:\s+true/u);
    expect(workspace).toMatch(/'@parcel\/watcher':\s+false/u);
    expect(workspace).toMatch(/unrs-resolver:\s+false/u);
    expect(workspace).not.toMatch(
      /set this to true or false|shamefullyHoist|dangerouslyAllowAllBuilds/u,
    );
  });

  it('pins one native React 19, Vite 8, Tailwind v4, Radix, React Flow, and Recharts SPA stack', () => {
    const packageJson = JSON.parse(read('package.json'));
    const viteConfig = read('vite.config.mts');
    const lockfile = read('pnpm-lock.yaml');

    expect(packageJson.dependencies).toMatchObject({
      '@xyflow/react': '13.0.3',
      'radix-ui': '1.6.7',
      react: '19.3.1',
      'react-dom': '19.3.1',
      'react-router': '8.5.3',
      recharts: '3.11.3',
    });
    expect(packageJson.devDependencies).toMatchObject({
      '@tailwindcss/vite': '4.3.5',
      '@types/react': '19.3.3',
      '@types/react-dom': '19.3.0',
      '@vitejs/plugin-react': '6.1.0',
      tailwindcss: '4.3.5',
      vite: '8.3.7',
    });
    for (const retiredDep of [
      'antd',
      '@ant-design/icons',
      '@ant-design/pro-components',
      '@antv/x6',
    ]) {
      expect(packageJson.dependencies).not.toHaveProperty(retiredDep);
    }
    for (const retiredDevDep of ['@umijs/max', 'umi', 'jest', '@types/jest']) {
      expect(packageJson.devDependencies).not.toHaveProperty(retiredDevDep);
    }
    expect(viteConfig).toContain('brandAssetsVitePlugin');
    expect(viteConfig).toContain('rawGzipAssetsVitePlugin');
    expect(lockfile).not.toMatch(/(?:^|\W)react(?:-dom)?@18\./mu);
  });

  it('pins the reviewed Vitest 4, DOM, and dependency-audit majors', () => {
    const packageJson = JSON.parse(read('package.json'));
    const devDependencies = packageJson.devDependencies as Record<string, string>;
    const firstPartySources = trackedRuntimeSources();

    expect(devDependencies).toMatchObject({
      '@testing-library/jest-dom': '^7.0.1',
      '@vitest/coverage-v8': '4.1.12',
      'npm-check-updates': '^23.1.0',
      vitest: '4.1.12',
    });
    expect(packageJson.scripts.ncu).toBe('ncu');
    expect(packageJson.scripts['ncu:update']).toBe('ncu -u');

    const removedJestMatcherAlias =
      /\.(?:toBeCalled|toBeCalledTimes|toBeCalledWith|lastCalledWith|nthCalledWith|toReturn|toReturnTimes|toReturnWith|lastReturnedWith|nthReturnedWith|toThrowError)\s*\(/u;
    const jestInternalDeepImport =
      /(?:from\s+|require\(\s*)['"](?:jest-[^'"]+|@jest\/[^'"]+)\/build\//u;
    for (const { relativePath, source } of firstPartySources) {
      expect({ relativePath, source }).toEqual({
        relativePath,
        source: expect.not.stringMatching(removedJestMatcherAlias),
      });
      expect({ relativePath, source }).toEqual({
        relativePath,
        source: expect.not.stringMatching(jestInternalDeepImport),
      });
      expect({ relativePath, source }).toEqual({
        relativePath,
        source: expect.not.stringMatching(/\bjest\.SpyInstance\b/u),
      });
    }
  });

  it('enforces full source-mapped branch coverage under Vitest 4', () => {
    const vitestConfig = read('vitest.config.mts');
    const coverageReportSource = read('scripts/test-coverage-report.js');
    const packageJson = JSON.parse(read('package.json'));
    const { assertRawBranchSummary, summarizeSourceMappedBranches } = require(
      path.join(repositoryRoot, 'scripts/test-coverage-report.js'),
    ) as {
      assertRawBranchSummary: (
        rawCoverage: { found: number; hit: number },
        normalizedCoverage: { rawFound: number; rawHit: number },
        filePath: string,
      ) => void;
      summarizeSourceMappedBranches: (
        entry: Record<string, unknown>,
        filePath: string,
      ) => {
        found: number;
        hit: number;
        ignoredSyntheticAlternates: number;
        pct: number;
        rawFound: number;
        rawHit: number;
      };
    };
    const sourceLocation = {
      end: { column: 8, line: 2 },
      start: { column: 0, line: 2 },
    };

    expect(vitestConfig).toContain("provider: 'v8'");
    expect(packageJson.scripts['prepush:gate']).toContain('test:coverage:assert-full');
    expect(coverageReportSource).toContain("['Branches', total.branches]");

    expect(
      summarizeSourceMappedBranches(
        {
          b: {
            0: [4, 0],
            1: [2, 3],
          },
          branchMap: {
            0: { locations: [sourceLocation, {}], type: 'if' },
            1: { locations: [sourceLocation, sourceLocation], type: 'cond-expr' },
          },
        },
        'src/example.ts',
      ),
    ).toEqual({
      found: 3,
      hit: 3,
      ignoredSyntheticAlternates: 1,
      pct: 100,
      rawFound: 4,
      rawHit: 3,
    });

    expect(
      summarizeSourceMappedBranches(
        {
          b: { 0: [1, 0] },
          branchMap: {
            0: { locations: [sourceLocation, sourceLocation], type: 'cond-expr' },
          },
        },
        'src/uncovered.ts',
      ),
    ).toMatchObject({
      found: 2,
      hit: 1,
      ignoredSyntheticAlternates: 0,
      pct: 50,
      rawFound: 2,
      rawHit: 1,
    });

    expect(() =>
      summarizeSourceMappedBranches(
        {
          b: { 0: [1, 0] },
          branchMap: {
            0: { locations: [sourceLocation, {}], type: 'cond-expr' },
          },
        },
        'src/malformed.ts',
      ),
    ).toThrow('unsupported unmapped path');

    expect(() =>
      summarizeSourceMappedBranches(
        {
          b: {},
          branchMap: {
            0: { locations: [sourceLocation, sourceLocation], type: 'cond-expr' },
          },
        },
        'src/truncated.ts',
      ),
    ).toThrow('branch map has no hit vector');

    expect(() =>
      summarizeSourceMappedBranches(
        {
          b: { 0: [] },
          branchMap: { 0: { locations: [], type: 'if' } },
        },
        'src/empty-vector.ts',
      ),
    ).toThrow('empty path vector');

    expect(() =>
      assertRawBranchSummary(
        { found: 3, hit: 2 },
        { rawFound: 2, rawHit: 2 },
        'src/truncated-summary.ts',
      ),
    ).toThrow('summary does not match its path vectors');
  });

  it('keeps the repository Web-only without retired Electron sources, configs, scripts, or CI jobs', () => {
    const buildWorkflow = read('.github/workflows/build.yml');
    const dependabotConfig = read('.github/dependabot.yml');

    for (const retiredPath of [
      'electron',
      'electron-builder.json',
      'tsconfig.electron.json',
      'icons',
      'scripts/branding/electron-builder.cjs',
      'scripts/branding/desktop.cjs',
      'scripts/branding/package-local.cjs',
    ]) {
      expect(fs.existsSync(path.join(repositoryRoot, retiredPath))).toBe(false);
    }
    expect(buildWorkflow).not.toMatch(/\b(?:ia32|armv7l|electron-builder|tsc:electron)\b/u);
    expect(dependabotConfig).not.toMatch(/\b(?:desktop-tools|electron|electron-builder)\b/u);
  });

  it('contains no Ant Design 5 patch or split ProComponents import path', () => {
    const forbiddenImport =
      /(?:from\s+|require\(\s*)['"]@ant-design\/(?:v5-patch-for-react-19|pro-(?:card|descriptions|field|form|layout|list|provider|skeleton|table|utils))['"]/u;
    const legacyAntdCommonJsImport = /(?:from\s+|require\(\s*)['"]antd\/lib\//u;
    const legacyRenderOverride = ['unstable', 'SetRender'].join('');
    const legacyComponentMembers = [
      ['Descriptions', 'Item'],
      ['Select', 'Option'],
      ['Tabs', 'TabPane'],
      ['Timeline', 'Item'],
      ['Breadcrumb', 'Item'],
      ['Mentions', 'Option'],
      ['Button', 'Group'],
      ['Input', 'Group'],
      ['Dropdown', 'Button'],
      ['Statistic', 'Countdown'],
    ].map((parts) => parts.join('.'));

    for (const sourceFile of trackedRuntimeSources()) {
      expect(sourceFile).toEqual({
        relativePath: sourceFile.relativePath,
        source: expect.not.stringMatching(forbiddenImport),
      });
      expect(sourceFile.source).not.toMatch(legacyAntdCommonJsImport);
      expect(sourceFile.source).not.toContain(legacyRenderOverride);
      for (const legacyComponentMember of legacyComponentMembers) {
        expect(sourceFile.source).not.toContain(legacyComponentMember);
      }
    }
  });

  it('contains no npm, npx, or yarn executable in active package-manager entrypoints', () => {
    const entrypoints = [
      'package.json',
      '.husky/pre-commit',
      '.husky/pre-push',
      '.dockerignore',
      'Dockerfile.app',
      'docker/e2e/Dockerfile',
      'playwright.config.ts',
      'playwright.closure-download.config.ts',
      'config/docs-capture/profile.v1.json',
      'src/locales/de-DE/pages.ts',
      'src/locales/en-US/pages.ts',
      'src/locales/fr-FR/pages.ts',
      'src/locales/zh-CN/pages.ts',
      ...fs
        .readdirSync(path.join(repositoryRoot, '.github/workflows'))
        .map((fileName) => `.github/workflows/${fileName}`),
    ];
    const legacyCommand = /(^|[\s"'`:])(?:npm|npx|yarn)(?=$|[\s"'])/mu;
    const npmStylePnpmSeparator = /\bpnpm(?: --silent)? [^\s`]+ --(?:\s|$)/u;

    for (const relativePath of entrypoints) {
      expect({ relativePath, source: read(relativePath) }).toEqual({
        relativePath,
        source: expect.not.stringMatching(legacyCommand),
      });
      expect({ relativePath, source: read(relativePath) }).toEqual({
        relativePath,
        source: expect.not.stringMatching(npmStylePnpmSeparator),
      });
    }
  });

  it('documents pnpm script arguments without the npm-only separator', () => {
    const documents = [
      'AGENTS.md',
      'DEV.md',
      ...fs
        .readdirSync(path.join(repositoryRoot, 'docs/agents'))
        .filter((fileName) => fileName.endsWith('.md'))
        .map((fileName) => `docs/agents/${fileName}`),
      'docs/plans/i18n-de-DE/README.md',
      'docs/plans/i18n-fr-FR/README.md',
    ];
    const npmStylePnpmSeparator = /\bpnpm(?: --silent)? [^\s`]+ --(?:\s|$)/u;

    for (const relativePath of documents) {
      expect({ relativePath, source: read(relativePath) }).toEqual({
        relativePath,
        source: expect.not.stringMatching(npmStylePnpmSeparator),
      });
    }
  });

  it('uses frozen installs and binds every pnpm install input in containers', () => {
    const workflows = fs
      .readdirSync(path.join(repositoryRoot, '.github/workflows'))
      .map((fileName) => read(`.github/workflows/${fileName}`))
      .join('\n');
    const appDockerfile = read('Dockerfile.app');
    const e2eDockerfile = read('docker/e2e/Dockerfile');

    expect(workflows).toContain('pnpm install --frozen-lockfile');
    expect(workflows).not.toContain('package-lock.json');
    for (const dockerfile of [appDockerfile, e2eDockerfile]) {
      expect(dockerfile).toContain('pnpm-lock.yaml');
      expect(dockerfile).toContain('pnpm-workspace.yaml');
      expect(dockerfile).toContain('pnpm install --frozen-lockfile');
    }
  });
});
