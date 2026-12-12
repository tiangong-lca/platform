'use strict';

const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { classify, changedFiles, summary } = require('./routine-pr-ci.cjs');
const event = (body = '') => ({ pull_request: { base: { ref: 'dev' }, body } });

test('routine source, tests, config, static and unknown inputs require the complete gate', () => {
  for (const file of [
    'src/pages/Processes/index.tsx',
    'tests/unit/services/model.test.ts',
    'config/config.ts',
    'public/robots.txt',
    'electron/main.ts',
    'scripts/qualification/routine-pr-ci.cjs',
    'docs/plans/i18n/context.json',
    'src/README.md',
    '.docpact/config.yaml',
    'new-area/unknown.bin',
  ]) {
    assert.equal(classify(event(), ['README.md', file]).mode, 'code', file);
  }
});

test('only the explicit prose allowlist takes the cheap documentation route', () => {
  assert.equal(
    classify(event(), [
      'AGENTS.md',
      'DEV.md',
      'README_CN.md',
      'docs/agents/a.md',
      '.github/PULL_REQUEST_TEMPLATE/a.md',
    ]).mode,
    'docs',
  );
  assert.throws(() => classify(event(), []));
  assert.throws(() => classify({ pull_request: { base: { ref: 'main' } } }, ['README.md']));
});

test('only same-repository main history may select the full gate with no changed files', () => {
  const pr = event();
  pr.pull_request.base.repo = { id: 101 };
  pr.pull_request.head = { ref: 'main', repo: { id: 101 } };
  assert.deepEqual(classify(pr, []), { mode: 'code', count: 0 });
  pr.pull_request.head.repo.id = 102;
  assert.throws(() => classify(pr, []), /same-repository/u);
  pr.pull_request.head = { ref: 'other', repo: { id: 101 } };
  assert.throws(() => classify(pr, []), /same-repository/u);
});

test('dependency and workflow paths keep their existing owner, including mixed code PRs', () => {
  const workflow = fs.readFileSync(
    path.join(__dirname, '../../.github/workflows/dependency-pr.yml'),
    'utf8',
  );
  const paths = workflow
    .split('    paths:\n')[1]
    .split('  workflow_dispatch:')[0]
    .trim()
    .split('\n')
    .map((line) => line.trim().replace(/^- /u, '').replace(/\*\*$/u, 'fixture'));
  for (const file of paths) {
    assert.equal(classify(event(), ['src/app.tsx', file]).mode, 'dependency', file);
  }
});

test('a dependency path outside the trigger diff limit cannot suppress routine validation', () => {
  const paths = Array.from({ length: 3000 }, (_, i) => `src/pages/${i}.tsx`);
  assert.equal(classify(event(), [...paths, 'pnpm-lock.yaml']).mode, 'code');
});

test('release marker delegates to its exact independent owner without authorizing release', () => {
  const release = event('<!-- tiangong-next-release-automation:v2 -->');
  assert.equal(classify(release, ['package.json', 'src/app.tsx']).mode, 'release');
  assert.match(
    summary({ planResult: 'success', mode: 'release', qualityResult: 'skipped' }),
    /does not attest/u,
  );
});

test('stable summary rejects missing, failed, skipped and cancelled routine code gates', () => {
  assert.match(
    summary({ planResult: 'success', mode: 'code', qualityResult: 'success' }),
    /Canonical non-release gate and web build/u,
  );
  for (const qualityResult of ['', 'failure', 'skipped', 'cancelled']) {
    assert.throws(() => summary({ planResult: 'success', mode: 'code', qualityResult }));
  }
  for (const planResult of ['', 'failure', 'skipped', 'cancelled']) {
    assert.throws(() => summary({ planResult, mode: 'docs', qualityResult: 'skipped' }));
  }
  for (const mode of ['', 'unknown']) {
    assert.throws(() => summary({ planResult: 'success', mode, qualityResult: 'skipped' }));
  }
  for (const mode of ['docs', 'dependency', 'release']) {
    assert.match(
      summary({ planResult: 'success', mode, qualityResult: 'skipped' }),
      new RegExp(`Route: \\x60${mode}\\x60`, 'u'),
    );
    assert.throws(() => summary({ planResult: 'success', mode, qualityResult: 'success' }));
  }
});

test('real complete Git diff handles more than 3000 files, deletion, rename and merge-base semantics', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'routine-pr-ci-'));
  // Isolate tests from inherited linked-worktree bindings and developer hooks.
  const gitEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: os.devNull };
  for (const key of [
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_COMMON_DIR',
    'GIT_CONFIG_COUNT',
  ])
    delete gitEnv[key];
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, env: gitEnv, encoding: 'utf8' }).trim();
  const saved = {};
  for (const key of [
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_COMMON_DIR',
    'GIT_CONFIG_COUNT',
  ]) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  try {
    git('init', '--quiet');
    git('config', 'user.name', 'CI test');
    git('config', 'user.email', 'ci@example.invalid');
    git('config', 'core.hooksPath', os.devNull);
    fs.mkdirSync(path.join(root, 'src'));
    fs.writeFileSync(path.join(root, 'src/deleted.ts'), 'removed');
    fs.writeFileSync(path.join(root, 'src/renamed.ts'), 'retained');
    git('add', '.');
    git('commit', '--quiet', '-m', 'base');
    const common = git('rev-parse', 'HEAD');
    const history = event();
    history.pull_request.base.sha = common;
    git('commit', '--quiet', '--allow-empty', '-m', 'history only');
    history.pull_request.head = { sha: git('rev-parse', 'HEAD') };
    assert.deepEqual(changedFiles(history, root), []);
    git('checkout', '--quiet', '-b', 'candidate');
    fs.mkdirSync(path.join(root, 'docs'));
    fs.renameSync(path.join(root, 'src/renamed.ts'), path.join(root, 'docs/renamed.md'));
    fs.rmSync(path.join(root, 'src/deleted.ts'));
    for (let i = 0; i < 3001; i += 1) fs.writeFileSync(path.join(root, `docs/${i}.md`), 'doc');
    fs.writeFileSync(path.join(root, 'docs/space\nand newline.md'), 'doc');
    git('add', '.');
    git('commit', '--quiet', '-m', 'candidate');
    const head = git('rev-parse', 'HEAD');
    git('checkout', '--quiet', '-b', 'base-advanced', common);
    fs.writeFileSync(path.join(root, 'base-only.ts'), 'base');
    git('add', '.');
    git('commit', '--quiet', '-m', 'base advances independently');
    const base = git('rev-parse', 'HEAD');
    git('checkout', '--quiet', history.pull_request.head.sha);
    history.pull_request.base.sha = base;
    assert.throws(() => changedFiles(history, root), /preserve the dev tree/u);
    git('checkout', '--quiet', 'candidate');
    const pr = event();
    Object.assign(pr.pull_request.base, { sha: base });
    pr.pull_request.head = { sha: head };
    const files = changedFiles(pr, root);
    assert.equal(files.length, 3005);
    assert.ok(files.includes('src/renamed.ts'));
    assert.ok(files.includes('src/deleted.ts'));
    assert.ok(files.includes('docs/space\nand newline.md'));
    assert.ok(!files.includes('base-only.ts'));
    assert.equal(classify(pr, files).mode, 'code');
    const eventPath = path.join(root, 'event.json');
    const outputPath = path.join(root, 'outputs');
    fs.writeFileSync(eventPath, JSON.stringify(pr));
    const plan = spawnSync(process.execPath, [path.join(__dirname, 'routine-pr-ci.cjs'), 'plan'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...gitEnv, GITHUB_EVENT_PATH: eventPath, GITHUB_OUTPUT: outputPath },
    });
    assert.equal(plan.status, 0, plan.stderr);
    assert.equal(fs.readFileSync(outputPath, 'utf8'), 'mode=code\ncount=3005\n');
    pr.pull_request.head.sha = base;
    assert.throws(() => changedFiles(pr, root), /exact PR head/u);
    pr.pull_request.head.sha = '--bad';
    assert.throws(() => changedFiles(pr, root));
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('workflow always exposes its summary, pins exact heads and preserves read-only boundaries', () => {
  const workflow = fs.readFileSync(
    path.join(__dirname, '../../.github/workflows/routine-pr.yml'),
    'utf8',
  );
  assert.match(workflow, /branches: \[dev\]/u);
  assert.doesNotMatch(
    workflow,
    /paths:|paths-ignore:|pull_request_target|secrets\.|e2e:|release:|deploy|contents: write/u,
  );
  assert.match(workflow, /permissions:\n  contents: read/u);
  assert.equal(workflow.match(/ref: \$\{\{ github.event.pull_request.head.sha \}\}/gu).length, 3);
  assert.equal(workflow.match(/persist-credentials: false/gu).length, 3);
  assert.match(workflow, /needs: \[plan, quality\]\n    if: always\(\)/u);
  assert.match(workflow, /if: needs.plan.outputs.mode == 'code'/u);
  for (const value of [
    'PLAN_RESULT: ${{ needs.plan.result }}',
    'QUALITY_RESULT: ${{ needs.quality.result }}',
    'run: pnpm prepush:gate',
    'run: pnpm build',
    'pnpm install --frozen-lockfile',
  ])
    assert.ok(workflow.includes(value));
});

test('summary command exits nonzero and leaves an explicit failure summary for missing code evidence', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'routine-pr-summary-'));
  try {
    const report = path.join(root, 'summary.md');
    const result = spawnSync(
      process.execPath,
      [path.join(__dirname, 'routine-pr-ci.cjs'), 'summary'],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          PLAN_RESULT: 'success',
          VALIDATION_MODE: 'code',
          QUALITY_RESULT: 'skipped',
          GITHUB_STEP_SUMMARY: report,
        },
      },
    );
    assert.equal(result.status, 1);
    assert.match(fs.readFileSync(report, 'utf8'), /Validation failed/u);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
