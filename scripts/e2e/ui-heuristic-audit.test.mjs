import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { SUPPORTED_APP_LOCALES } from '../../src/services/general/localeRegistry.ts';
import {
  AuditRecorder,
  loadCredentials,
  parseArgs,
  startStaticServer,
} from './ui-heuristic-audit.mjs';

function httpGetRaw(port, rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: rawPath, method: 'GET' }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () =>
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        }),
      );
    });
    req.on('error', reject);
    req.end();
  });
}

test('parseArgs returns dual-brand and full-locale defaults', () => {
  const opts = parseArgs([]);
  assert.deepEqual(opts.brands, ['tiangong', 'atlas']);
  assert.deepEqual(opts.locales, [...SUPPORTED_APP_LOCALES]);
  assert.equal(opts.baseUrl, null);
  assert.equal(opts.env, 'dev');
  assert.equal(opts.role, 'user');
  assert.equal(opts.json, false);
});

test('parseArgs deduplicates flags and handles single-brand --base-url + --json', () => {
  const firstLocale = SUPPORTED_APP_LOCALES[0];
  const opts = parseArgs([
    '--base-url',
    'https://preview.example.com',
    '--brands',
    'ATLAS,atlas',
    '--locales',
    `${firstLocale},${firstLocale}`,
    '--env',
    'main',
    '--role',
    'reviewer',
    '--json',
  ]);
  assert.equal(opts.baseUrl, 'https://preview.example.com');
  assert.deepEqual(opts.brands, ['atlas']);
  assert.deepEqual(opts.locales, [firstLocale]);
  assert.equal(opts.env, 'main');
  assert.equal(opts.role, 'reviewer');
  assert.equal(opts.json, true);
});

test('parseArgs fails closed on empty, invalid, or contradictory CLI options', () => {
  assert.throws(() => parseArgs(['--brands']), /Missing value/);
  assert.throws(() => parseArgs(['--brands', ',']), /at least one brand/);
  assert.throws(() => parseArgs(['--locales', ',']), /at least one locale/);
  assert.throws(() => parseArgs(['--brands', 'unknown']), /Unsupported brand/);
  assert.throws(() => parseArgs(['--locales', 'xx-YY']), /Unsupported locale/);
  assert.throws(() => parseArgs(['--env', 'staging']), /Unsupported --env/);
  assert.throws(() => parseArgs(['--unknown']), /Unknown option/);
  assert.throws(() => parseArgs(['--base-url', 'not-a-url']), /Invalid --base-url/);
  assert.throws(() => parseArgs(['--base-url', 'file:///etc/passwd']), /protocol/);
  assert.throws(
    () => parseArgs(['--base-url', 'https://example.com', '--brands', 'tiangong,atlas']),
    /only one brand/,
  );
});

test('loadCredentials reads direct env keys, TEST_USERS_JSON, and handles missing/malformed inputs', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-creds-'));
  const savedEnv = { ...process.env };

  try {
    for (const key of Object.keys(process.env)) {
      if (key === 'TEST_USERS_JSON' || key.startsWith('TEST_')) {
        delete process.env[key];
      }
    }

    const directFile = path.join(tmpDir, 'direct.env');
    fs.writeFileSync(
      directFile,
      'TEST_USER_EMAIL=tester@example.com\nTEST_USER_PASSWORD=secret-value\n',
    );
    assert.deepEqual(loadCredentials('user', directFile), {
      email: 'tester@example.com',
      password: 'secret-value',
      role: 'user',
    });

    const jsonFile = path.join(tmpDir, 'json.env');
    fs.writeFileSync(
      jsonFile,
      `TEST_USERS_JSON=${JSON.stringify({ admin: { email: 'admin@example.com', password: 'pw' } })}\n`,
    );
    assert.deepEqual(loadCredentials('admin', jsonFile), {
      email: 'admin@example.com',
      password: 'pw',
      role: 'admin',
    });

    const badJsonFile = path.join(tmpDir, 'bad.env');
    fs.writeFileSync(badJsonFile, 'TEST_USERS_JSON={not-json\n');
    assert.throws(() => loadCredentials('user', badJsonFile), /Failed to parse TEST_USERS_JSON/);

    assert.equal(loadCredentials('user', path.join(tmpDir, 'missing.env')), null);
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, savedEnv);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('startStaticServer serves assets with .gz MIME type and blocks path traversal / malformed URI', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-srv-'));
  const rootDir = path.join(tmpDir, 'public');
  fs.mkdirSync(rootDir, { recursive: true });
  fs.writeFileSync(path.join(rootDir, 'index.html'), '<h1>ok</h1>');
  fs.writeFileSync(path.join(rootDir, 'data.json.gz'), 'gz-bytes');
  fs.writeFileSync(path.join(tmpDir, 'secret.txt'), 'outside-root');

  const srv = await startStaticServer(rootDir);
  const port = Number(new URL(srv.baseUrl).port);

  try {
    const indexRes = await httpGetRaw(port, '/');
    assert.equal(indexRes.statusCode, 200);
    assert.match(indexRes.headers['content-type'], /text\/html/);
    assert.equal(indexRes.body, '<h1>ok</h1>');

    const gzRes = await httpGetRaw(port, '/data.json.gz');
    assert.equal(gzRes.statusCode, 200);
    assert.equal(gzRes.headers['content-type'], 'application/gzip');
    assert.equal(gzRes.body, 'gz-bytes');

    const traversalRes = await httpGetRaw(port, '/../secret.txt');
    assert.equal(traversalRes.statusCode, 404);

    const encodedTraversalRes = await httpGetRaw(port, '/%2e%2e/secret.txt');
    assert.equal(encodedTraversalRes.statusCode, 404);

    const malformedRes = await httpGetRaw(port, '/%E0%A4%A');
    assert.equal(malformedRes.statusCode, 400);
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('AuditRecorder tallies pass and fail counts accurately', () => {
  const recorder = new AuditRecorder();
  recorder.record({ id: 'a', brand: 'tiangong', scope: 's', ok: true, summary: 'ok', metrics: {} });
  recorder.record({ id: 'b', brand: 'atlas', scope: 's', ok: false, summary: 'no', metrics: {} });
  assert.equal(recorder.passedCount, 1);
  assert.equal(recorder.failedCount, 1);
  assert.equal(recorder.checks.length, 2);
});
