import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const workflow = require('../../../scripts/release/release-workflow.cjs') as {
  EXIT: Record<string, number>;
  SCHEMA_VERSION: string;
  parseArguments: (args: string[], command: string) => Record<string, unknown>;
  parseStableVersion: (value: string, label: string) => { text: string; parts: number[] };
  branchHasMainSemantics: (branch: string) => boolean;
  assertReleaseCandidateScope: (
    root: string,
    baseRef: string,
    targetVersion: string,
  ) => {
    changedPaths: string[];
    reviewPaths: string[];
    qualification?: Record<string, unknown> | null;
  };
  automaticDocpactReview: (
    root: string,
    options: {
      baseSha: string;
      targetVersion: string;
      reportFile: string;
      additionalLintPaths?: string[];
    },
  ) => {
    status: string;
    reviewed_paths: string[];
    evidence_paths: string[];
    rounds: number;
  };
  humanResult: (result: Record<string, any>) => string;
  releaseLineAlignment: (root: string, mainRef: string, devRef: string) => Record<string, any>;
  versionsFromDocuments: (packageJson: Record<string, any>, source: string) => { version: string };
};

type Fixture = {
  container: string;
  root: string;
  origin: string;
  fork: string;
  bin: string;
  mainSha: string;
  devSha: string;
  packageJson: Record<string, any>;
  pnpmLock: string;
};

const sourceRoot = process.cwd();
const releaseScript = path.join(sourceRoot, 'scripts/release/release-to-dev.cjs');
const promotionScript = path.join(sourceRoot, 'scripts/release/promote-dev-to-main.cjs');
// Fixture setup cannot inherit the caller's repository or account bindings.
// runCli adds explicit test inputs after this isolation so they reach the SUT.
const LOCAL_GIT_ENVIRONMENT_KEYS = [
  'GIT_CONFIG',
  'GIT_CONFIG_COUNT',
  'GIT_CONFIG_PARAMETERS',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_OBJECT_DIRECTORY',
  'GIT_COMMON_DIR',
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_GRAFT_FILE',
  'GIT_INDEX_FILE',
  'GIT_NO_REPLACE_OBJECTS',
  'GIT_REPLACE_REF_BASE',
  'GIT_PREFIX',
  'GIT_SHALLOW_FILE',
] as const;

const isolatedEnvironment = (overrides: Record<string, string> = {}) => {
  const environment = { ...process.env, ...overrides };
  LOCAL_GIT_ENVIRONMENT_KEYS.forEach((key) => delete environment[key]);
  return environment;
};

const git = (cwd: string, args: string[]) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: isolatedEnvironment(),
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

const writeJson = (filePath: string, value: unknown) => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
};

const writeExecutable = (filePath: string, source: string) => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, source, { mode: 0o755 });
  fs.chmodSync(filePath, 0o755);
};

const versionDocuments = (version: string) => ({
  packageJson: { name: 'release-fixture', version, private: true },
  pnpmLock:
    "lockfileVersion: '9.0'\n\nsettings:\n  autoInstallPeers: true\n\nimporters:\n  .: {}\n",
});

const installFakeCommands = (fixture: Fixture) => {
  // Extensionless CommonJS executables must not inherit an ESM temporary ancestor.
  writeJson(path.join(fixture.bin, 'package.json'), { private: true, type: 'commonjs' });
  writeExecutable(
    path.join(fixture.bin, 'gh'),
    `#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const args = process.argv.slice(2);
if (process.env.FAKE_GH_LOG) fs.appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify({ args }) + '\\n');
if (args[0] === 'pr' && args[1] === 'list') {
  const head = args[args.indexOf('--head') + 1];
  if (!head || head.includes(':')) throw new Error('pr list requires a bare branch');
  const fields = args[args.indexOf('--json') + 1].split(',');
  if (!fields.includes('headRepository') || !fields.includes('headRepositoryOwner')) throw new Error('missing head identity fields');
  process.stdout.write(process.env.FAKE_GH_PR_LIST || '[]');
} else if (args[0] === 'pr' && args[1] === 'view') {
  process.stdout.write(process.env.FAKE_GH_PR_VIEW || '{}');
} else if (args[0] === 'pr' && args[1] === 'create') {
  const index = args.indexOf('--body-file');
  if (index < 0 || args.includes('--body')) throw new Error('PR body must use --body-file');
  const body = fs.readFileSync(args[index + 1], 'utf8');
  const head = args[args.indexOf('--head') + 1];
  if (head.startsWith('tiangong-lca:')) throw new Error('organization-prefixed head is unsupported');
  if (process.env.FAKE_GH_LOG) fs.appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify({ body, bodyFile: args[index + 1] }) + '\\n');
  process.stdout.write((process.env.FAKE_GH_CREATED_URL || 'https://example.test/pull/1') + '\\n');
} else if (args[0] === 'api') {
  const endpoint = args[1] || '';
  const value = endpoint.includes('pnpm-lock.yaml')
    ? process.env.FAKE_GH_PNPM_LOCK
    : process.env.FAKE_GH_PACKAGE_JSON;
  if (endpoint.includes('/git/blobs/')) {
    process.stdout.write(JSON.stringify({ encoding: 'base64', content: Buffer.from(process.env.FAKE_GH_PNPM_LOCK || '').toString('base64') }));
  } else if (endpoint.includes('pnpm-lock.yaml') && process.env.FAKE_GH_PNPM_LOCK_ENCODING_NONE === '1') {
    process.stdout.write(JSON.stringify({ encoding: 'none', content: '', sha: 'b'.repeat(40) }));
  } else {
    process.stdout.write(JSON.stringify({ encoding: 'base64', content: Buffer.from(value || '{}').toString('base64') }));
  }
} else {
  process.stderr.write('unsupported fake gh invocation: ' + JSON.stringify(args));
  process.exitCode = 91;
}
`,
  );
  writeExecutable(
    path.join(fixture.bin, 'pnpm'),
    `#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const args = process.argv.slice(2);
if (process.env.FAKE_PNPM_LOG) fs.appendFileSync(process.env.FAKE_PNPM_LOG, JSON.stringify(args) + '\\n');
if (args[0] === 'run' && args[1] === 'release:static-preflight') {
  process.exitCode = process.env.FAKE_RELEASE_PREFLIGHT_FAIL === '1' ? 12 : 0;
} else if (args[0] === 'run' && args[1] === 'push:checked') {
  const profileFlag = args[2];
  if (profileFlag !== '--gate-profile') throw new Error('missing gate profile');
  const remote = args[4];
  const ref = args[5];
  const result = spawnSync('git', ['push', '--no-verify', remote, ref], { cwd: process.cwd(), stdio: 'inherit' });
  process.exitCode = result.status || 0;
} else if (args[0] === 'run' && args[1] === 'push:retry') {
  process.exitCode = 92;
} else {
  process.stderr.write('unsupported fake pnpm invocation: ' + JSON.stringify(args));
  process.exitCode = 93;
}
`,
  );
  writeExecutable(
    path.join(fixture.bin, 'docpact'),
    `#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
const value = (flag) => args[args.indexOf(flag) + 1];
const baseSha = process.env.FAKE_DOCPACT_BASE_SHA;
const mode = process.env.FAKE_DOCPACT_MODE || 'pass';
const reviewed = (filePath) => fs.readFileSync(filePath, 'utf8').includes('lastReviewedCommit: ' + baseSha);
if (args[0] === 'lint') {
  let diagnostics = [];
  if (mode === 'unsupported') {
    diagnostics = [{ diagnostic_id: 'd001', type: 'uncovered-change', path: 'package.json', failure_reason: 'unmatched_changed_path', finding_state: 'active' }];
  } else if (mode === 'review') {
    const target = !reviewed('AGENTS.md') ? 'AGENTS.md' : !reviewed('docs/gate.md') ? 'docs/gate.md' : null;
    if (target) diagnostics = [{ diagnostic_id: 'd001', type: 'missing-review', path: target, required_mode: 'review_or_update', failure_reason: 'required_doc_not_touched', finding_state: 'active' }];
  } else if (mode === 'promotion-range-review') {
    const lintPaths = (value('--files') || '').split(',');
    if (lintPaths.includes('dev.txt') && !reviewed('docs/gate.md')) {
      diagnostics = [{ diagnostic_id: 'd001', type: 'missing-review', path: 'docs/gate.md', required_mode: 'review_or_update', failure_reason: 'required_doc_not_touched', finding_state: 'active' }];
    }
  } else if (mode === 'candidate-review-masked-by-cumulative-range') {
    const lintPaths = (value('--files') || '').split(',');
    if (lintPaths.includes('package.json') && !lintPaths.includes('dev.txt') && !reviewed('docs/gate.md')) {
      diagnostics = [{ diagnostic_id: 'd001', type: 'missing-review', path: 'docs/gate.md', required_mode: 'review_or_update', failure_reason: 'required_doc_not_touched', finding_state: 'active' }];
    }
  }
  const report = { schema_version: 'docpact.lint-report.v1', diagnostics, summary: { total_count: diagnostics.length } };
  const output = value('--output');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(report));
  process.stdout.write(JSON.stringify(report));
  process.exitCode = diagnostics.length > 0 ? 1 : 0;
} else if (args[0] === 'review' && args[1] === 'mark') {
  const commit = value('--commit');
  const paths = [];
  args.forEach((argument, index) => { if (argument === '--path') paths.push(args[index + 1]); });
  paths.forEach((filePath) => {
    const source = fs.readFileSync(filePath, 'utf8')
      .replace(/^lastReviewedAt:.*$/mu, 'lastReviewedAt: 2026-08-06')
      .replace(/^lastReviewedCommit:.*$/mu, 'lastReviewedCommit: ' + commit);
    fs.writeFileSync(filePath, source);
  });
  process.stdout.write(JSON.stringify({ paths, commit }));
} else {
  process.stderr.write('unsupported fake docpact invocation: ' + JSON.stringify(args));
  process.exitCode = 94;
}
`,
  );
};

const createFixture = (devVersion = '1.0.0', temporaryRoot = os.tmpdir()): Fixture => {
  const container = fs.mkdtempSync(path.join(temporaryRoot, 'release-workflow-'));
  const root = path.join(container, 'repo');
  const origin = path.join(container, 'origin.git');
  const fork = path.join(container, 'fork.git');
  const bin = path.join(container, 'bin');
  fs.mkdirSync(root);
  fs.mkdirSync(bin);
  git(root, ['init', '-b', 'main']);
  git(root, ['config', 'user.name', 'Release Test']);
  git(root, ['config', 'user.email', 'release@example.test']);
  git(container, ['init', '--bare', origin]);
  git(container, ['init', '--bare', fork]);

  const mainDocuments = versionDocuments('1.0.0');
  writeJson(path.join(root, 'package.json'), mainDocuments.packageJson);
  fs.writeFileSync(path.join(root, 'pnpm-lock.yaml'), mainDocuments.pnpmLock);
  fs.writeFileSync(path.join(root, '.gitignore'), '.local/\n');
  fs.writeFileSync(
    path.join(root, 'AGENTS.md'),
    '---\nlastReviewedAt: 2026-01-01\nlastReviewedCommit: 0000000000000000000000000000000000000000\n---\n\n# Fixture contract\n',
  );
  fs.mkdirSync(path.join(root, 'docs'));
  fs.writeFileSync(
    path.join(root, 'docs/gate.md'),
    '---\nlastReviewedAt: 2026-01-01\nlastReviewedCommit: 0000000000000000000000000000000000000000\n---\n\n# Fixture gate\n',
  );
  git(root, ['add', '.']);
  git(root, ['commit', '-m', 'main baseline']);
  const mainSha = git(root, ['rev-parse', 'HEAD']);
  git(root, ['remote', 'add', 'origin', origin]);
  // Raw canonical fork identity: the strict owner derivation reads this value, while
  // a repo-local insteadOf rewrite keeps the real transport on the local bare fork.
  const forkOwnerRepository = 'https://github.com/test-owner/tiangong-lca-next.git';
  git(root, ['remote', 'add', 'fork', forkOwnerRepository]);
  git(root, ['config', `url.${fork}.insteadOf`, forkOwnerRepository]);
  git(root, ['push', '--no-verify', 'origin', 'main']);
  git(root, ['push', '--no-verify', 'fork', 'main']);

  git(root, ['switch', '-c', 'dev']);
  if (devVersion !== '1.0.0') {
    const devDocuments = versionDocuments(devVersion);
    writeJson(path.join(root, 'package.json'), devDocuments.packageJson);
  }
  fs.writeFileSync(path.join(root, 'dev.txt'), 'dev\n');
  git(root, ['add', '.']);
  git(root, ['commit', '-m', 'dev baseline']);
  const devSha = git(root, ['rev-parse', 'HEAD']);
  git(root, ['push', '--no-verify', 'origin', 'dev']);
  git(root, ['switch', 'main']);
  git(root, ['fetch', 'origin', 'main', 'dev']);

  const fixture = {
    container,
    root,
    origin,
    fork,
    bin,
    mainSha,
    devSha,
    packageJson: versionDocuments(devVersion).packageJson,
    pnpmLock: versionDocuments(devVersion).pnpmLock,
  };
  installFakeCommands(fixture);
  return fixture;
};

const runCli = (
  fixture: Fixture,
  script: string,
  args: string[],
  environment: Record<string, string> = {},
  cwd = fixture.root,
) => {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      ...isolatedEnvironment(),
      PATH: `${fixture.bin}${path.delimiter}${process.env.PATH}`,
      FAKE_GH_PACKAGE_JSON: JSON.stringify(fixture.packageJson),
      FAKE_GH_PNPM_LOCK: fixture.pnpmLock,
      FAKE_DOCPACT_BASE_SHA: fixture.devSha,
      RELEASE_AUTOMATION_DOCPACT_BIN: path.join(fixture.bin, 'docpact'),
      ...environment,
    },
  });
  if (result.status === workflow.EXIT.external) {
    const boundedText = (value: unknown, maximum = 2000) => {
      const text = String(value ?? '');
      return { text: text.slice(0, maximum), truncated: text.length > maximum };
    };
    let cliError: Record<string, any> | undefined;
    try {
      cliError = JSON.parse(result.stdout)?.error;
    } catch {
      // Preserve malformed CLI output below without hiding the original test failure.
    }
    // Only this controlled fixture's CLI output is logged; never include its environment.
    // JSON escaping keeps control characters inert, and every output field is bounded.
    process.stderr.write(
      `${JSON.stringify({
        event: 'release-workflow-fixture-external-failure',
        fixture: path.basename(fixture.container),
        script: path.basename(script),
        status: result.status,
        error: {
          code: boundedText(cliError?.code, 200),
          command: boundedText(JSON.stringify(cliError?.details?.command)),
          exit_code: boundedText(cliError?.details?.exit_code, 100),
          stderr: boundedText(cliError?.details?.stderr),
        },
        stdout: boundedText(result.stdout, 4000),
        stderr: boundedText(result.stderr),
      })}\n`,
    );
  }
  return result;
};

const promotionPr = (fixture: Fixture, mergeSha = fixture.devSha) =>
  JSON.stringify({
    number: 42,
    url: 'https://example.test/pull/42',
    state: 'MERGED',
    mergedAt: '2026-08-06T00:00:00Z',
    mergeCommit: { oid: mergeSha },
    baseRefName: 'dev',
    baseRefOid: fixture.mainSha,
    headRefName: 'codex/version',
    headRefOid: mergeSha,
    body: `<!-- tiangong-next-release-automation:v2 issue=778 version=1.0.1 dev-base=${fixture.mainSha} main-base=${fixture.mainSha} candidate=${mergeSha} -->`,
    title: 'chore: prepare v1.0.1 on dev',
  });

const installExactPromotionBaseline = (
  fixture: Fixture,
  options: { advanceDev?: boolean; changePromotionTree?: boolean } = {},
) => {
  git(fixture.root, ['switch', 'main']);
  git(fixture.root, ['merge', '--no-ff', 'dev', '-m', 'promote dev to main']);
  if (options.changePromotionTree) {
    fs.writeFileSync(path.join(fixture.root, 'main-only.txt'), 'unsafe promotion delta\n');
    git(fixture.root, ['add', 'main-only.txt']);
    git(fixture.root, ['commit', '--amend', '--no-edit']);
  }
  fixture.mainSha = git(fixture.root, ['rev-parse', 'HEAD']);
  git(fixture.root, ['push', '--no-verify', '--force', 'origin', 'main']);

  if (options.advanceDev !== false) {
    git(fixture.root, ['switch', 'dev']);
    fs.appendFileSync(path.join(fixture.root, 'dev.txt'), 'after promotion\n');
    git(fixture.root, ['add', 'dev.txt']);
    git(fixture.root, ['commit', '-m', 'advance dev after promotion']);
    fixture.devSha = git(fixture.root, ['rev-parse', 'HEAD']);
    git(fixture.root, ['push', '--no-verify', 'origin', 'dev']);
  }

  git(fixture.root, ['switch', 'main']);
  git(fixture.root, ['fetch', 'origin', 'main', 'dev']);
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('release automation public contracts', () => {
  it('runs CommonJS fixture commands beneath an explicit ESM ancestor', () => {
    const ancestor = fs.mkdtempSync(path.join(os.tmpdir(), 'release-workflow-esm-'));
    writeJson(path.join(ancestor, 'package.json'), { private: true, type: 'module' });
    try {
      const fixture = createFixture('1.0.0', ancestor);
      const commands = [
        {
          name: 'gh',
          args: [
            'pr',
            'list',
            '--head',
            'codex/fixture',
            '--json',
            'headRepository,headRepositoryOwner',
          ],
          output: [],
        },
        { name: 'pnpm', args: ['run', 'release:static-preflight'], output: '' },
        {
          name: 'docpact',
          args: ['lint', '--output', path.join(fixture.container, 'docpact-report.json')],
          output: {
            schema_version: 'docpact.lint-report.v1',
            diagnostics: [],
            summary: { total_count: 0 },
          },
        },
      ];
      const execute = (command: (typeof commands)[number]) =>
        spawnSync(path.join(fixture.bin, command.name), command.args, {
          cwd: fixture.root,
          encoding: 'utf8',
          env: isolatedEnvironment({
            PATH: `${fixture.bin}${path.delimiter}${process.env.PATH}`,
            FAKE_GH_PR_LIST: '[]',
            FAKE_RELEASE_PREFLIGHT_FAIL: '0',
            FAKE_DOCPACT_MODE: 'pass',
          }),
        });

      commands.forEach((command) => {
        const result = execute(command);
        expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
        const output = result.stdout === '' ? '' : JSON.parse(result.stdout);
        expect(output).toEqual(command.output);
      });

      fs.unlinkSync(path.join(fixture.bin, 'package.json'));
      commands.forEach((command) => {
        const result = execute(command);
        expect(result.status).toBe(1);
        expect(result.stdout).toBe('');
        expect(result.stderr).toContain(
          'ReferenceError: require is not defined in ES module scope',
        );
      });
    } finally {
      fs.rmSync(ancestor, { recursive: true, force: true });
    }
  });

  it.each(['release-to-dev', 'promote-dev-to-main'])(
    '%s requires apply for prepare-only',
    (command) => {
      const args = command === 'release-to-dev' ? ['--version', '1.0.1'] : ['--release-pr', '42'];
      expect(() =>
        workflow.parseArguments([...args, '--issue', '778', '--prepare-only'], command),
      ).toThrow('requires --apply');
      expect(
        workflow.parseArguments([...args, '--issue', '778', '--apply', '--prepare-only'], command),
      ).toMatchObject({ apply: true, prepareOnly: true });
    },
  );

  it.each(['personal', 'canonical', 'canonical-separate-push'])(
    'prepares an exact release for %s without PR creation',
    (transport) => {
      const fixture = createFixture();
      const ghLog = path.join(fixture.container, 'gh.jsonl');
      const pnpmLog = path.join(fixture.container, 'pnpm.log');
      if (transport !== 'personal') {
        const url = 'https://github.com/tiangong-lca/platform.git';
        git(fixture.root, ['remote', 'set-url', 'fork', url]);
        git(fixture.root, ['config', '--add', `url.${fixture.fork}.insteadOf`, url]);
        if (transport === 'canonical-separate-push') {
          const ssh = 'git@github.com:tiangong-lca/platform.git';
          git(fixture.root, ['config', 'remote.fork.pushurl', ssh]);
          git(fixture.root, ['config', '--add', `url.${fixture.fork}.insteadOf`, ssh]);
        }
      }
      const result = runCli(
        fixture,
        releaseScript,
        ['--version', '1.0.1', '--issue', '778', '--apply', '--prepare-only'],
        { FAKE_GH_LOG: ghLog, FAKE_PNPM_LOG: pnpmLog },
      );
      expect({ status: result.status, error: result.stdout }).toMatchObject({ status: 0 });
      const output = JSON.parse(result.stdout);
      const branch = 'codex/issue-778-version-v1.0.1';
      expect(output).toMatchObject({
        status: 'ready_for_submission',
        pull_request: null,
        next_action: 'submit_prepared_pull_request',
        pr_proposal: {
          repository: 'tiangong-lca/platform',
          base: 'dev',
          head: transport === 'personal' ? `test-owner:${branch}` : branch,
          head_repository:
            transport === 'personal' ? 'test-owner/tiangong-lca-next' : 'tiangong-lca/platform',
          expected_head: output.candidate_sha,
        },
      });
      expect(output.pr_proposal.body).toContain(`candidate=${output.candidate_sha}`);
      expect(output.pr_proposal.body).toContain(`dev-base=${fixture.devSha}`);
      expect(git(fixture.fork, ['rev-parse', `refs/heads/${branch}`])).toBe(output.candidate_sha);
      expect(git(fixture.root, ['show', 'HEAD:pnpm-lock.yaml'])).toBe(
        git(fixture.root, ['show', `${fixture.devSha}:pnpm-lock.yaml`]),
      );
      const calls = fs
        .readFileSync(ghLog, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
      expect(calls.some((call) => call.args?.[0] === 'pr' && call.args[1] === 'create')).toBe(
        false,
      );
      expect(fs.readFileSync(pnpmLog, 'utf8')).toContain('release-candidate');
    },
  );

  it('prepares the exact immutable promotion without creating a PR', () => {
    const fixture = createFixture('1.0.1');
    const ghLog = path.join(fixture.container, 'gh.jsonl');
    const result = runCli(
      fixture,
      promotionScript,
      ['--release-pr', '42', '--issue', '778', '--apply', '--prepare-only'],
      { FAKE_GH_PR_VIEW: promotionPr(fixture), FAKE_GH_LOG: ghLog },
    );
    expect({ status: result.status, error: result.stdout }).toMatchObject({ status: 0 });
    const output = JSON.parse(result.stdout);
    expect(output).toMatchObject({
      status: 'ready_for_submission',
      pull_request: null,
      pr_proposal: { base: 'main', expected_head: fixture.devSha },
    });
    expect(output.pr_proposal.body).toContain(fixture.devSha);
    expect(git(fixture.fork, ['rev-parse', `refs/heads/${output.branch}`])).toBe(fixture.devSha);
    expect(fs.readFileSync(ghLog, 'utf8')).not.toContain('"pr","create"');
  });

  it('prepare-only retains a failed static gate without pushing or proposing', () => {
    const fixture = createFixture();
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--apply', '--prepare-only'],
      { FAKE_RELEASE_PREFLIGHT_FAIL: '1' },
    );
    expect(result.status).toBe(workflow.EXIT.gate);
    expect(JSON.parse(result.stdout)).toMatchObject({
      error: { code: 'release_preflight_failed' },
    });
    expect(JSON.parse(result.stdout).pr_proposal).toBeUndefined();
    expect(
      git(fixture.root, [
        'ls-remote',
        '--refs',
        'fork',
        'refs/heads/codex/issue-778-version-v1.0.1',
      ]),
    ).toBe('');
  });

  it.each(['personal', 'canonical'])(
    'creates a %s PR with exact multiline body-file contents',
    (transport) => {
      const fixture = createFixture();
      const ghLog = path.join(fixture.container, 'gh.jsonl');
      if (transport === 'canonical') {
        const url = 'https://github.com/tiangong-lca/platform.git';
        git(fixture.root, ['remote', 'set-url', 'fork', url]);
        git(fixture.root, ['config', '--add', `url.${fixture.fork}.insteadOf`, url]);
      }
      const result = runCli(
        fixture,
        releaseScript,
        ['--version', '1.0.1', '--issue', '778', '--apply'],
        { FAKE_GH_LOG: ghLog },
      );
      expect({ status: result.status, error: result.stdout }).toMatchObject({ status: 0 });
      const calls = fs
        .readFileSync(ghLog, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
      const create = calls.find((call) => call.args?.[1] === 'create').args;
      const body = calls.find((call) => call.body !== undefined);
      const branch = 'codex/issue-778-version-v1.0.1';
      expect(create[create.indexOf('--head') + 1]).toBe(
        transport === 'canonical' ? branch : `test-owner:${branch}`,
      );
      expect(body.body).toContain('\n\n');
      expect(body.body).toContain(`candidate=${JSON.parse(result.stdout).candidate_sha}`);
      expect(body.body).toContain('issue=778');
      expect(fs.existsSync(body.bodyFile)).toBe(false);
    },
  );

  it('filters another fork before reusing the selected owner and repository', () => {
    const fixture = createFixture();
    const candidateSha = 'a'.repeat(40);
    const matched = {
      number: 52,
      url: 'https://example.test/pull/52',
      state: 'OPEN',
      headRefOid: candidateSha,
      baseRefName: 'dev',
      headRefName: 'codex/issue-778-version-v1.0.1',
      headRepositoryOwner: { login: 'test-owner' },
      headRepository: { nameWithOwner: 'test-owner/tiangong-lca-next' },
      body: `<!-- tiangong-next-release-automation:v2 issue=778 version=1.0.1 dev-base=${fixture.devSha} main-base=${fixture.mainSha} candidate=${candidateSha} -->`,
    };
    const other = {
      ...matched,
      number: 51,
      headRepositoryOwner: { login: 'another-owner' },
      headRepository: { nameWithOwner: 'another-owner/platform' },
    };
    const wrongRepo = {
      ...matched,
      number: 50,
      headRepository: { nameWithOwner: 'test-owner/unrelated' },
    };
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--apply'],
      {
        FAKE_GH_PR_LIST: JSON.stringify([other, wrongRepo, matched]),
        FAKE_GH_PACKAGE_JSON: JSON.stringify(versionDocuments('1.0.1').packageJson),
      },
    );
    expect({ status: result.status, error: result.stdout }).toMatchObject({ status: 0 });
    expect(JSON.parse(result.stdout)).toMatchObject({ reused: true, pull_request: { number: 52 } });
    expect(git(fixture.root, ['rev-parse', 'HEAD'])).toBe(fixture.mainSha);
  });

  it.each(['missing', 'bounded'])('rejects %s PR identity evidence before mutation', (kind) => {
    const fixture = createFixture();
    const prs =
      kind === 'missing' ? [{ number: 1 }] : Array.from({ length: 100 }, () => ({ number: 1 }));
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--apply'],
      { FAKE_GH_PR_LIST: JSON.stringify(prs) },
    );
    expect(result.status).not.toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      error: { code: kind === 'missing' ? 'pr_head_identity_missing' : 'pr_lookup_incomplete' },
    });
    expect(git(fixture.root, ['rev-parse', 'HEAD'])).toBe(fixture.mainSha);
  });

  it.each([
    'owner',
    'multiple-fetch',
    'multiple-push',
    'different-push',
    'same-owner-wrong-repo',
    'opaque-canonical',
  ])('rejects ambiguous %s before preparation', (kind) => {
    const fixture = createFixture();
    const args = ['--version', '1.0.1', '--issue', '778', '--apply'];
    let expected = 'ambiguous_push_remote';
    if (kind === 'owner') {
      args.push('--head-owner', 'other-owner');
      expected = 'head_owner_mismatch';
    }
    if (kind === 'multiple-fetch')
      git(fixture.root, [
        'config',
        '--add',
        'remote.fork.url',
        'https://github.com/test-owner/second.git',
      ]);
    if (kind === 'multiple-push') {
      git(fixture.root, [
        'config',
        '--add',
        'remote.fork.pushurl',
        'https://github.com/test-owner/tiangong-lca-next.git',
      ]);
      git(fixture.root, [
        'config',
        '--add',
        'remote.fork.pushurl',
        'https://github.com/test-owner/second.git',
      ]);
    }
    if (kind === 'different-push')
      git(fixture.root, [
        'config',
        'remote.fork.pushurl',
        'https://github.com/test-owner/second.git',
      ]);
    if (kind === 'same-owner-wrong-repo') {
      git(fixture.root, ['remote', 'set-url', 'fork', 'https://github.com/tiangong-lca/other.git']);
      expected = 'ambiguous_head_repository';
    }
    if (kind === 'opaque-canonical') {
      git(fixture.root, ['remote', 'set-url', 'fork', fixture.fork]);
      args.push('--head-owner', 'tiangong-lca');
      expected = 'ambiguous_head_repository';
    }
    const result = runCli(fixture, releaseScript, args);
    expect(JSON.parse(result.stdout)).toMatchObject({ error: { code: expected } });
    expect(result.status).not.toBe(0);
    expect(git(fixture.root, ['rev-parse', 'HEAD'])).toBe(fixture.mainSha);
    expect(git(fixture.fork, ['for-each-ref', '--format=%(refname)', 'refs/heads/codex/'])).toBe(
      '',
    );
  });

  it('retains an explicit personal owner for opaque local transport', () => {
    const fixture = createFixture();
    git(fixture.root, ['remote', 'set-url', 'fork', fixture.fork]);
    const result = runCli(fixture, releaseScript, [
      '--version',
      '1.0.1',
      '--issue',
      '778',
      '--head-owner',
      'test-owner',
      '--apply',
      '--prepare-only',
    ]);
    expect({ status: result.status, error: result.stdout }).toMatchObject({ status: 0 });
    expect(JSON.parse(result.stdout).pr_proposal).toMatchObject({
      head: 'test-owner:codex/issue-778-version-v1.0.1',
      head_repository: null,
    });
  });

  it('release push preserves runtime account config and strips foreign repository bindings', () => {
    const fixture = createFixture('1.0.0');
    git(fixture.root, ['config', '--unset-all', `url.${fixture.fork}.insteadOf`]);
    git(fixture.root, ['config', 'protocol.https.allow', 'never']);
    fs.mkdirSync(path.join(fixture.root, 'docs'), { recursive: true });
    // Workspace accounts runner contract: GIT_CONFIG_COUNT injects the account URL
    // rewrite and commit author. Foreign repository bindings (GIT_DIR, GIT_COMMON_DIR,
    // foreign GIT_WORK_TREE, runtime core.bare) must not redirect managed operations.
    const runtimeAccount = {
      GIT_CONFIG_COUNT: '4',
      GIT_CONFIG_KEY_0: `url.${fixture.fork}.insteadOf`,
      GIT_CONFIG_VALUE_0: 'https://github.com/test-owner/tiangong-lca-next.git',
      GIT_CONFIG_KEY_1: 'user.name',
      GIT_CONFIG_VALUE_1: 'Runtime Author',
      GIT_CONFIG_KEY_2: 'user.email',
      GIT_CONFIG_VALUE_2: 'runtime-author@example.test',
      GIT_CONFIG_KEY_3: 'core.bare',
      GIT_CONFIG_VALUE_3: 'true',
    };
    const foreignBindings = {
      GIT_DIR: fixture.origin,
      GIT_COMMON_DIR: path.join(fixture.origin, 'objects'),
      GIT_WORK_TREE: fixture.origin,
      // Foreign core.worktree smuggled through the git subprocess-parameter channel:
      // the SUT's explicit GIT_WORK_TREE must override it for known-root operations.
      GIT_CONFIG_PARAMETERS: `'core.worktree=${fixture.origin.replace(/'/g, "'\\''")}'`,
    };
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '2.0.0', '--issue', '778', '--apply'],
      { ...runtimeAccount, ...foreignBindings },
      // Layout discovery must find the repository root from a subdirectory.
      path.join(fixture.root, 'docs'),
    );
    expect(result.status).toBe(0);

    const branchRef = 'refs/heads/codex/issue-778-version-v2.0.0';
    const pushed = git(fixture.fork, ['rev-parse', branchRef]);
    expect(pushed).toBe(git(fixture.root, ['rev-parse', 'HEAD']));
    const author = git(fixture.fork, ['log', '-1', '--format=%an <%ae>', branchRef]);
    expect(author).toBe('Runtime Author <runtime-author@example.test>');
    // The candidate commit lives in the root repository, not redirected into the
    // foreign GIT_DIR/GIT_COMMON_DIR/core.worktree bindings.
    expect(git(fixture.root, ['cat-file', '-t', pushed])).toBe('commit');
    // The local HTTPS prohibition makes a lost runtime rewrite fail before network
    // access; the commit must land only in the intended fork, not the foreign repo.
    const originProbe = spawnSync('git', ['rev-parse', '--verify', '--quiet', branchRef], {
      cwd: fixture.origin,
      env: isolatedEnvironment(),
      encoding: 'utf8',
    });
    expect(originProbe.status).not.toBe(0);
  });

  it.each([
    'git@github.com:test-owner/tiangong-lca-next.git',
    'ssh://git@github.com/test-owner/tiangong-lca-next.git',
  ])('derives the fork owner from canonical SSH identity %s', (remote) => {
    const fixture = createFixture('1.0.0');
    git(fixture.root, ['remote', 'set-url', 'fork', remote]);
    git(fixture.root, ['config', `url.${fixture.fork}.insteadOf`, remote]);
    const result = runCli(fixture, releaseScript, ['--version', '2.0.0', '--issue', '778']);
    expect(result.status).toBe(0);
  });

  it.each([
    'https://private-token@github.com/test-owner/tiangong-lca-next.git',
    'https://untrusted.example/github.com/test-owner/tiangong-lca-next.git',
  ])('rejects ambiguous remote identity without disclosing its value', (remote) => {
    const fixture = createFixture('1.0.0');
    git(fixture.root, ['remote', 'set-url', 'fork', remote]);
    const result = runCli(fixture, releaseScript, ['--version', '2.0.0', '--issue', '778']);
    expect(result.status).not.toBe(0);
    expect(result.stdout + result.stderr).not.toContain(remote);
    expect(result.stdout + result.stderr).not.toContain('private-token');
  });

  it('parses stable versions and rejects ambiguous mutation modes', () => {
    expect(workflow.parseStableVersion('1.2.3', 'version')).toEqual({
      text: '1.2.3',
      parts: [1, 2, 3],
    });
    expect(() => workflow.parseStableVersion('v1.2.3', 'version')).toThrow(
      'must be a stable x.y.z version',
    );
    expect(() =>
      workflow.parseArguments(
        ['--version', '1.2.3', '--issue', '7', '--apply', '--dry-run'],
        'release-to-dev',
      ),
    ).toThrow('--apply and --dry-run cannot be combined');
    expect(workflow.branchHasMainSemantics('codex/promote-v1.2.3-dev-to-main')).toBe(true);
    expect(workflow.branchHasMainSemantics('codex/issue-7-version-v1.2.3')).toBe(false);
    expect(
      workflow.humanResult({
        command: 'release-to-dev',
        status: 'ready_for_review',
        version: '1.2.3',
        candidate_sha: 'a'.repeat(40),
        branch: 'codex/issue-7-version-v1.2.3',
        docpact_review: {
          status: 'completed',
          reviewed_paths: ['AGENTS.md'],
          evidence_paths: ['AGENTS.md'],
        },
        next_action: 'merge_release_pr',
      }),
    ).toContain('Docpact review: completed (1 evidence path)');
  });

  it('fails closed when package.json has no version', () => {
    expect(() => workflow.versionsFromDocuments({}, 'fixture')).toThrow(
      'The package version is missing',
    );
  });

  it('rejects a dev release branch name that would select the main gate', () => {
    const fixture = createFixture();
    const result = runCli(fixture, releaseScript, [
      '--version',
      '1.0.1',
      '--issue',
      '778',
      '--branch',
      'codex/promote-not-a-dev-release',
      '--head-owner',
      'test-owner',
    ]);

    expect(result.status).toBe(workflow.EXIT.usage);
    expect(JSON.parse(result.stdout)).toMatchObject({
      complete: false,
      error: { code: 'release_branch_has_main_semantics' },
    });
  });

  it('returns a pure, non-mutating release plan by default', () => {
    const fixture = createFixture();
    const beforeBranch = git(fixture.root, ['branch', '--show-current']);
    const beforeHead = git(fixture.root, ['rev-parse', 'HEAD']);
    const result = runCli(fixture, releaseScript, [
      '--version',
      '1.0.1',
      '--issue',
      '778',
      '--head-owner',
      'test-owner',
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const output = JSON.parse(result.stdout);
    expect(output).toMatchObject({
      schema_version: workflow.SCHEMA_VERSION,
      command: 'release-to-dev',
      mode: 'dry-run',
      status: 'planned',
      version: '1.0.1',
      base_sha: fixture.devSha,
      main_sha: fixture.mainSha,
      qualification: {
        status: 'required_by_dev_release_candidate_gate',
        action: 'no_tracked_proof_mutation',
      },
      next_action: 'rerun_with_apply',
    });
    expect(git(fixture.root, ['branch', '--show-current'])).toBe(beforeBranch);
    expect(git(fixture.root, ['rev-parse', 'HEAD'])).toBe(beforeHead);
    expect(git(fixture.root, ['status', '--porcelain'])).toBe('');
  });

  it('accepts a tree-identical two-parent main promotion after dev advances', () => {
    const fixture = createFixture();
    installExactPromotionBaseline(fixture);

    expect(workflow.releaseLineAlignment(fixture.root, 'origin/main', 'origin/dev')).toMatchObject({
      aligned: true,
      mode: 'exact_two_parent_promotion',
      main_sha: fixture.mainSha,
      dev_sha: fixture.devSha,
    });

    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      { FAKE_GH_CREATED_URL: 'https://example.test/pull/56' },
    );

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      status: 'ready_for_review',
      release_line_alignment: {
        aligned: true,
        mode: 'exact_two_parent_promotion',
        main_sha: fixture.mainSha,
        dev_sha: fixture.devSha,
      },
    });
  });

  it('rejects a two-parent main merge that changes the promoted candidate tree', () => {
    const fixture = createFixture();
    installExactPromotionBaseline(fixture, { changePromotionTree: true });

    const result = runCli(fixture, releaseScript, [
      '--version',
      '1.0.1',
      '--issue',
      '778',
      '--head-owner',
      'test-owner',
      '--apply',
    ]);

    expect(result.status).toBe(workflow.EXIT.drift);
    expect(JSON.parse(result.stdout)).toMatchObject({
      complete: false,
      error: {
        code: 'release_main_not_ancestor_of_dev',
        details: {
          aligned: false,
          reason: 'promotion_merge_changed_the_candidate_tree',
          main_sha: fixture.mainSha,
          dev_sha: fixture.devSha,
        },
      },
    });
  });

  it('rejects single-parent main-only drift', () => {
    const fixture = createFixture();
    git(fixture.root, ['switch', 'main']);
    fs.writeFileSync(path.join(fixture.root, 'main-only.txt'), 'main-only drift\n');
    git(fixture.root, ['add', 'main-only.txt']);
    git(fixture.root, ['commit', '-m', 'main-only drift']);

    expect(workflow.releaseLineAlignment(fixture.root, 'main', 'dev')).toMatchObject({
      aligned: false,
      reason: 'main_is_not_an_exact_two_parent_promotion',
      main_parent_count: 1,
    });
  });

  it('rejects a two-parent main merge whose candidate is absent from dev history', () => {
    const fixture = createFixture();
    git(fixture.root, ['switch', '-c', 'unrelated-candidate', 'main']);
    fs.writeFileSync(path.join(fixture.root, 'unrelated.txt'), 'unrelated candidate\n');
    git(fixture.root, ['add', 'unrelated.txt']);
    git(fixture.root, ['commit', '-m', 'unrelated candidate']);
    git(fixture.root, ['switch', 'main']);
    git(fixture.root, [
      'merge',
      '--no-ff',
      'unrelated-candidate',
      '-m',
      'merge unrelated candidate',
    ]);

    expect(workflow.releaseLineAlignment(fixture.root, 'main', 'dev')).toMatchObject({
      aligned: false,
      reason: 'promotion_candidate_is_not_in_dev_history',
    });
  });

  it('reads a large lockfile through the Git blob fallback', () => {
    const fixture = createFixture();
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--head-owner', 'test-owner'],
      { FAKE_GH_PNPM_LOCK_ENCODING_NONE: '1' },
    );

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      status: 'planned',
      current_version: '1.0.0',
    });
  });

  it('applies the release once, uses checked push, and creates the dev PR', () => {
    const fixture = createFixture();
    const pnpmLog = path.join(fixture.container, 'pnpm.log');
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      {
        FAKE_PNPM_LOG: pnpmLog,
        FAKE_GH_CREATED_URL: 'https://example.test/pull/51',
        FAKE_DOCPACT_MODE: 'review',
      },
    );

    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output).toMatchObject({
      status: 'ready_for_review',
      reused: false,
      version: '1.0.1',
      pull_request: { url: 'https://example.test/pull/51' },
      docpact_review: {
        status: 'completed',
        reviewed_paths: ['AGENTS.md', 'docs/gate.md'],
        rounds: 3,
      },
      qualification: {
        status: 'required_by_dev_release_candidate_gate',
        action: 'no_tracked_proof_mutation',
        preflight_status: 'passed',
      },
      gate: { status: 'passed' },
    });
    expect(git(fixture.root, ['branch', '--show-current'])).toBe('codex/issue-778-version-v1.0.1');
    expect(git(fixture.root, ['show', 'HEAD:package.json'])).toContain('"version": "1.0.1"');
    expect(git(fixture.root, ['show', 'HEAD:pnpm-lock.yaml'])).toBe(
      git(fixture.root, ['show', `${fixture.devSha}:pnpm-lock.yaml`]),
    );
    expect(git(fixture.root, ['show', 'HEAD:AGENTS.md'])).toContain(
      `lastReviewedCommit: ${fixture.devSha}`,
    );
    expect(
      git(fixture.root, [
        'ls-remote',
        '--refs',
        'fork',
        'refs/heads/codex/issue-778-version-v1.0.1',
      ]),
    ).toContain(output.candidate_sha);
    const pnpmInvocations = fs.readFileSync(pnpmLog, 'utf8');
    expect(pnpmInvocations).not.toContain('e2e:qualification:check');
    expect(pnpmInvocations).not.toContain('e2e:qualify');
    expect(pnpmInvocations).toContain('release:static-preflight');
    expect(pnpmInvocations).toContain('push:checked');
    expect(pnpmInvocations).toContain('release-candidate');

    const previousBinary = process.env.RELEASE_AUTOMATION_DOCPACT_BIN;
    const previousMode = process.env.FAKE_DOCPACT_MODE;
    const previousBase = process.env.FAKE_DOCPACT_BASE_SHA;
    process.env.RELEASE_AUTOMATION_DOCPACT_BIN = path.join(fixture.bin, 'docpact');
    process.env.FAKE_DOCPACT_MODE = 'review';
    process.env.FAKE_DOCPACT_BASE_SHA = fixture.devSha;
    try {
      const repeated = workflow.automaticDocpactReview(fixture.root, {
        baseSha: fixture.devSha,
        targetVersion: '1.0.1',
        reportFile: path.join(fixture.root, '.local/repeated-docpact.json'),
      });
      expect(repeated).toMatchObject({
        status: 'previously_completed',
        reviewed_paths: [],
        evidence_paths: ['AGENTS.md', 'docs/gate.md'],
        rounds: 1,
      });
      expect(git(fixture.root, ['rev-parse', 'HEAD'])).toBe(output.candidate_sha);
    } finally {
      if (previousBinary === undefined) delete process.env.RELEASE_AUTOMATION_DOCPACT_BIN;
      else process.env.RELEASE_AUTOMATION_DOCPACT_BIN = previousBinary;
      if (previousMode === undefined) delete process.env.FAKE_DOCPACT_MODE;
      else process.env.FAKE_DOCPACT_MODE = previousMode;
      if (previousBase === undefined) delete process.env.FAKE_DOCPACT_BASE_SHA;
      else process.env.FAKE_DOCPACT_BASE_SHA = previousBase;
    }
  });

  it('never runs browser qualification or writes a tracked proof from release-to-dev', () => {
    const fixture = createFixture();
    const pnpmLog = path.join(fixture.container, 'pnpm.log');
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      {
        FAKE_PNPM_LOG: pnpmLog,
        FAKE_GH_CREATED_URL: 'https://example.test/pull/54',
      },
    );

    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output).toMatchObject({
      status: 'ready_for_review',
      qualification: {
        status: 'required_by_dev_release_candidate_gate',
        action: 'no_tracked_proof_mutation',
        preflight_status: 'passed',
      },
      pull_request: { url: 'https://example.test/pull/54' },
    });
    const pnpmInvocations = fs.readFileSync(pnpmLog, 'utf8');
    expect(pnpmInvocations).not.toContain('e2e:qualification:check');
    expect(pnpmInvocations).not.toContain('e2e:qualify');
    expect(
      git(fixture.root, [
        'ls-tree',
        '-r',
        '--name-only',
        'HEAD',
        '--',
        'docs/plans/i18n/semantic-harness-qualification-receipt.json',
      ]),
    ).toBe('');
  });

  it('fails before push when the composed release candidate fails preflight', () => {
    const fixture = createFixture();
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      { FAKE_RELEASE_PREFLIGHT_FAIL: '1' },
    );

    expect(result.status).toBe(workflow.EXIT.gate);
    expect(JSON.parse(result.stdout)).toMatchObject({
      complete: false,
      error: { code: 'release_preflight_failed' },
    });
    expect(
      git(fixture.root, [
        'ls-remote',
        '--refs',
        'fork',
        'refs/heads/codex/issue-778-version-v1.0.1',
      ]),
    ).toBe('');
  });

  it('preflights cumulative main-to-dev Docpact obligations before opening the release PR', () => {
    const fixture = createFixture();
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      {
        FAKE_GH_CREATED_URL: 'https://example.test/pull/52',
        FAKE_DOCPACT_MODE: 'promotion-range-review',
      },
    );

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      status: 'ready_for_review',
      main_sha: fixture.mainSha,
      docpact_review: {
        status: 'completed',
        reviewed_paths: ['docs/gate.md'],
        rounds: 2,
      },
    });
    expect(git(fixture.root, ['show', 'HEAD:docs/gate.md'])).toContain(
      `lastReviewedCommit: ${fixture.devSha}`,
    );
  });

  it('checks the version candidate separately so cumulative paths cannot mask its review', () => {
    const fixture = createFixture();
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      {
        FAKE_GH_CREATED_URL: 'https://example.test/pull/53',
        FAKE_DOCPACT_MODE: 'candidate-review-masked-by-cumulative-range',
      },
    );

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      status: 'ready_for_review',
      docpact_review: {
        status: 'completed',
        reviewed_paths: ['docs/gate.md'],
        rounds: 2,
      },
    });
    expect(git(fixture.root, ['show', 'HEAD:docs/gate.md'])).toContain(
      `lastReviewedCommit: ${fixture.devSha}`,
    );
  });

  it('refuses to auto-review a non-review Docpact finding', () => {
    const fixture = createFixture();
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      { FAKE_DOCPACT_MODE: 'unsupported' },
    );

    expect(result.status).toBe(workflow.EXIT.gate);
    expect(JSON.parse(result.stdout)).toMatchObject({
      complete: false,
      error: { code: 'docpact_review_requires_manual_action' },
    });
    expect(
      git(fixture.root, [
        'ls-remote',
        '--refs',
        'fork',
        'refs/heads/codex/issue-778-version-v1.0.1',
      ]),
    ).toBe('');
  });

  it('rejects package semantics beyond package.json.version', () => {
    const fixture = createFixture();
    git(fixture.root, ['switch', 'dev']);
    const documents = versionDocuments('1.0.1');
    writeJson(path.join(fixture.root, 'package.json'), {
      ...documents.packageJson,
      description: 'not a release-only change',
    });

    const previousIndex = process.env.GIT_INDEX_FILE;
    process.env.GIT_INDEX_FILE = path.join(fixture.container, 'unrelated-hook-index');
    try {
      expect(() =>
        workflow.assertReleaseCandidateScope(fixture.root, fixture.devSha, '1.0.1'),
      ).toThrow('beyond its version field');
    } finally {
      if (previousIndex === undefined) delete process.env.GIT_INDEX_FILE;
      else process.env.GIT_INDEX_FILE = previousIndex;
    }
  });

  it('rejects any pnpm-lock.yaml drift in a release candidate', () => {
    const fixture = createFixture();
    git(fixture.root, ['switch', 'dev']);
    const documents = versionDocuments('1.0.1');
    writeJson(path.join(fixture.root, 'package.json'), documents.packageJson);
    fs.appendFileSync(path.join(fixture.root, 'pnpm-lock.yaml'), '# dependency drift\n');

    expect(() =>
      workflow.assertReleaseCandidateScope(fixture.root, fixture.devSha, '1.0.1'),
    ).toThrow('pnpm-lock.yaml byte-for-byte unchanged');
  });

  it('rejects a governed document body change disguised as review evidence', () => {
    const fixture = createFixture();
    git(fixture.root, ['switch', 'dev']);
    const documents = versionDocuments('1.0.1');
    writeJson(path.join(fixture.root, 'package.json'), documents.packageJson);
    fs.writeFileSync(
      path.join(fixture.root, 'AGENTS.md'),
      `---\nlastReviewedAt: 2026-08-06\nlastReviewedCommit: ${fixture.devSha}\n---\n\n# Changed contract body\n`,
    );

    expect(() =>
      workflow.assertReleaseCandidateScope(fixture.root, fixture.devSha, '1.0.1'),
    ).toThrow('may update only lastReviewedAt and lastReviewedCommit');
  });

  it('rejects arbitrary JSON in a release candidate', () => {
    const fixture = createFixture();
    git(fixture.root, ['switch', 'dev']);
    const documents = versionDocuments('1.0.1');
    writeJson(path.join(fixture.root, 'package.json'), documents.packageJson);
    writeJson(path.join(fixture.root, 'unexpected.json'), { release: true });

    expect(() =>
      workflow.assertReleaseCandidateScope(fixture.root, fixture.devSha, '1.0.1'),
    ).toThrow('non-document change outside the version files');
  });

  it('reuses an existing exact release PR without mutating the repository', () => {
    const fixture = createFixture();
    const candidateSha = 'a'.repeat(40);
    const existing = [
      {
        number: 52,
        url: 'https://example.test/pull/52',
        state: 'OPEN',
        headRefOid: candidateSha,
        baseRefName: 'dev',
        headRefName: 'codex/issue-778-version-v1.0.1',
        headRepositoryOwner: { login: 'test-owner' },
        headRepository: { nameWithOwner: 'test-owner/tiangong-lca-next' },
        body: `<!-- tiangong-next-release-automation:v2 issue=778 version=1.0.1 dev-base=${fixture.devSha} main-base=${fixture.mainSha} candidate=${candidateSha} -->`,
      },
    ];
    const candidateDocuments = versionDocuments('1.0.1');
    const result = runCli(
      fixture,
      releaseScript,
      ['--version', '1.0.1', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      {
        FAKE_GH_PR_LIST: JSON.stringify(existing),
        FAKE_GH_PACKAGE_JSON: JSON.stringify(candidateDocuments.packageJson),
        FAKE_GH_PNPM_LOCK: candidateDocuments.pnpmLock,
      },
    );

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      status: 'ready_for_review',
      reused: true,
      pull_request: { number: 52 },
    });
    expect(git(fixture.root, ['branch', '--show-current'])).toBe('main');
    expect(git(fixture.root, ['status', '--porcelain'])).toBe('');
  });

  it('creates an immutable promotion branch from the exact merged dev SHA', () => {
    const fixture = createFixture('1.0.1');
    const pnpmLog = path.join(fixture.container, 'pnpm.log');
    const result = runCli(
      fixture,
      promotionScript,
      ['--release-pr', '42', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      {
        FAKE_GH_PR_VIEW: promotionPr(fixture),
        FAKE_GH_CREATED_URL: 'https://example.test/pull/53',
        FAKE_PNPM_LOG: pnpmLog,
      },
    );

    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output).toMatchObject({
      command: 'promote-dev-to-main',
      status: 'ready_for_review',
      version: '1.0.1',
      dev_merge_sha: fixture.devSha,
      candidate_sha: fixture.devSha,
      pull_request: { url: 'https://example.test/pull/53' },
      qualification: { status: 'proved_by_dev_release_candidate_gate' },
      gate: { status: 'passed' },
    });
    expect(git(fixture.root, ['branch', '--show-current'])).toBe(
      'codex/promote-v1.0.1-dev-to-main-issue-778',
    );
    expect(git(fixture.root, ['rev-parse', 'HEAD'])).toBe(fixture.devSha);
    expect(fs.readFileSync(pnpmLog, 'utf8')).toContain('push:checked');
    expect(fs.readFileSync(pnpmLog, 'utf8')).toContain('immutable-promotion');
  });

  it('promotes after an earlier tree-identical two-parent main promotion', () => {
    const fixture = createFixture('1.0.1');
    installExactPromotionBaseline(fixture);
    const result = runCli(
      fixture,
      promotionScript,
      ['--release-pr', '42', '--issue', '778', '--head-owner', 'test-owner', '--apply'],
      {
        FAKE_GH_PR_VIEW: promotionPr(fixture),
        FAKE_GH_CREATED_URL: 'https://example.test/pull/57',
      },
    );

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      status: 'ready_for_review',
      release_line_alignment: {
        aligned: true,
        mode: 'exact_two_parent_promotion',
        main_sha: fixture.mainSha,
        dev_sha: fixture.devSha,
      },
    });
  });

  it('fails closed when dev advances after the merged Release PR', () => {
    const fixture = createFixture('1.0.1');
    const releaseSha = fixture.devSha;
    git(fixture.root, ['switch', 'dev']);
    fs.appendFileSync(path.join(fixture.root, 'dev.txt'), 'advanced\n');
    git(fixture.root, ['add', 'dev.txt']);
    git(fixture.root, ['commit', '-m', 'advance dev']);
    git(fixture.root, ['push', '--no-verify', 'origin', 'dev']);
    git(fixture.root, ['switch', 'main']);

    const result = runCli(
      fixture,
      promotionScript,
      ['--release-pr', '42', '--issue', '778', '--head-owner', 'test-owner'],
      { FAKE_GH_PR_VIEW: promotionPr(fixture, releaseSha) },
    );

    expect(result.status).toBe(workflow.EXIT.drift);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toMatchObject({
      complete: false,
      status: 'failed',
      error: { code: 'dev_advanced_after_release' },
    });
  });

  it('rejects a merged dev PR without a release automation identity', () => {
    const fixture = createFixture('1.0.1');
    const pr = JSON.parse(promotionPr(fixture));
    pr.body = 'ordinary merged PR';
    const result = runCli(
      fixture,
      promotionScript,
      ['--release-pr', '42', '--issue', '778', '--head-owner', 'test-owner'],
      { FAKE_GH_PR_VIEW: JSON.stringify(pr) },
    );

    expect(result.status).toBe(workflow.EXIT.drift);
    expect(JSON.parse(result.stdout)).toMatchObject({
      complete: false,
      error: { code: 'release_pr_identity_missing' },
    });
  });
});
