#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');

// Keep these aligned with dependency-pr.yml's PR path filter. That workflow,
// including its browser qualification, remains the owner for mixed dependency PRs.
const dependencyFiles = new Set([
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.npmrc',
  '.nvmrc',
  '.github/dependabot.yml',
]);
const isDependencyPath = (file) =>
  dependencyFiles.has(file) || file.startsWith('patches/') || file.startsWith('.github/workflows/');
const isDocumentationPath = (file) =>
  /^(?:AGENTS|DEV|README(?:_CN)?)\.md$/u.test(file) ||
  (file.startsWith('docs/') && file.endsWith('.md')) ||
  /^\.github\/PULL_REQUEST_TEMPLATE\/[^/]+\.md$/u.test(file);

function classify(event, files) {
  assert.equal(event.pull_request?.base?.ref, 'dev', 'Only Dev pull requests are eligible');
  assert.ok(Array.isArray(files), 'A complete diff is required');
  if (files.length === 0) {
    const { head, base } = event.pull_request;
    assert.ok(
      head?.ref === 'main' && base.repo?.id && head.repo?.id === base.repo.id,
      'Only a verified same-repository main backmerge may have an empty diff',
    );
    // Keep the entire code gate for a history-only backmerge.
    return { mode: 'code', count: 0 };
  }
  assert.ok(files.every((file) => typeof file === 'string' && file.length > 0));
  // This is routing only. Release Readiness independently verifies the marker's
  // exact candidate/lineage; a claimed marker never becomes release proof here.
  if ((event.pull_request.body || '').includes('tiangong-next-release-automation:v2')) {
    return { mode: 'release', count: files.length };
  }
  // The independent workflow has an event-level path filter. GitHub may
  // truncate its path list, so do not delegate an oversized change set.
  if (files.length <= 3000 && files.some(isDependencyPath)) {
    return { mode: 'dependency', count: files.length };
  }
  return {
    mode: files.every(isDocumentationPath) ? 'docs' : 'code',
    count: files.length,
  };
}

function changedFiles(event, cwd = process.cwd()) {
  const base = event.pull_request?.base?.sha;
  const head = event.pull_request?.head?.sha;
  for (const revision of [base, head]) assert.match(revision || '', /^[a-f0-9]{40}$/u);
  const git = (args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  assert.equal(git(['rev-parse', 'HEAD']).trim(), head, 'Checkout must be the exact PR head');
  const mergeBase = git(['merge-base', base, head]).trim();
  assert.match(mergeBase, /^[a-f0-9]{40}$/u);
  // Disable rename folding so BOTH the deleted source and added destination
  // participate. NUL separation preserves spaces/newlines without shell parsing.
  const output = git(['diff', '--name-only', '-z', '--no-renames', mergeBase, head, '--']);
  if (output === '') {
    const tree = (sha) => git(['rev-parse', sha + '^{tree}']).trim();
    assert.equal(tree(head), tree(base), 'History-only backmerge must preserve the dev tree');
    return [];
  }
  assert.ok(output.endsWith('\0'), 'Incomplete change list');
  return output.slice(0, -1).split('\0');
}

function summary({ planResult, mode, qualityResult }) {
  assert.equal(planResult, 'success', 'Change classification did not succeed');
  const descriptions = {
    code: 'Canonical non-release gate and web build',
    docs: 'Documentation only; product dependency installation and aggregate omitted',
    dependency: 'Delegated to Dependency PR validation; inspect its independent results',
    release: 'Delegated to Release Readiness; inspect its exact candidate gate',
  };
  assert.ok(Object.hasOwn(descriptions, mode), 'Unknown or missing validation route');
  assert.equal(
    qualityResult,
    mode === 'code' ? 'success' : 'skipped',
    'Unexpected routine quality result',
  );
  return `### Routine Dev validation\n\n${descriptions[mode]}.\n\nRoute: \`${mode}\`; routine quality: \`${qualityResult}\`.\n\nDelegation does not attest the other workflow, release, browser or production proof.\n`;
}

function main(args, env = process.env) {
  if (args[0] === 'plan' && args.length === 1) {
    const event = JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
    const result = classify(event, changedFiles(event));
    fs.appendFileSync(env.GITHUB_OUTPUT, `mode=${result.mode}\ncount=${result.count}\n`);
    console.log(`Routine Dev route: ${result.mode}; changed paths: ${result.count}`);
    return;
  }
  assert.deepEqual(args, ['summary'], 'Expected plan or summary');
  const report = summary({
    planResult: env.PLAN_RESULT,
    mode: env.VALIDATION_MODE,
    qualityResult: env.QUALITY_RESULT,
  });
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY, report);
  console.log(report);
}

module.exports = { classify, changedFiles, summary };
if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    if (process.argv[2] === 'summary' && process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        '### Routine Dev validation\n\nValidation failed: classification or the selected quality job did not complete as required. Inspect the plan and quality jobs.\n',
      );
    }
    process.exitCode = 1;
  }
}
