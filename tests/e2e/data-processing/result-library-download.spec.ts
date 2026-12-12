import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { installDatasetListFixture } from '../dataset-lists/fixture';
import { signInViaUi } from '../i18n/auth';
import { expect, test } from '../i18n/fixtures';

// Authenticated page contents and ephemeral URLs must not enter automatic failure artifacts.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';
test.use({ screenshot: 'off', trace: 'off', video: 'off' });

const app = process.env.RESULT_PREVIEW_BASE_URL ?? 'http://127.0.0.1:8012';
const publicationId = '22222222-2222-4222-8222-222222222222';
const otherPublicationId = '55555555-5555-4555-8555-555555555555';
const releaseVersion = '2026.11.1';
const backendOrigin = 'https://semantic-harness.invalid';
const downloadOrigin = 'https://result-download.invalid';

test('Data transfer downloads current result-library 7z archives only after authorization and exact publication validation', async ({
  page,
  browserName,
  productionRequestGuard,
}) => {
  expect(process.env.E2E_QUALIFICATION).toBe('true');
  expect(process.env.E2E_ALLOW_PRODUCTION_DATA).toBe('false');
  expect(browserName).toBe('chromium');
  expect(new URL(app).hostname).toBe('127.0.0.1');
  await installDatasetListFixture(page);

  const requests: Array<{ mode: string; publicationId?: string; format?: string }> = [];
  const transports: string[] = [];
  let nativeDownloads = 0;
  let authorized = false;
  let mismatchPublication = false;
  page.on('download', () => {
    nativeDownloads += 1;
  });

  // Synthetic transport bytes prove an actual completed browser download. They do not
  // qualify a real archive's format, contents, storage hash, or production permission.
  const archiveBytes = (format: string) => Buffer.from(`synthetic ${format} 7z transport only\n`);
  await page.route(`${downloadOrigin}/**`, async (route) => {
    const target = new URL(route.request().url());
    expect(route.request().method()).toBe('GET');
    expect(authorized && !mismatchPublication).toBe(true);
    const format = target.pathname === '/frozen.tidas.7z' ? 'tidas' : 'ilcd';
    expect(target.pathname).toBe(`/frozen.${format}.7z`);
    transports.push(format);
    await route.fulfill({
      status: 200,
      contentType: 'application/x-7z-compressed',
      headers: { 'content-disposition': `attachment; filename="result.${format}.7z"` },
      body: archiveBytes(format),
    });
  });
  await page.route('**/functions/v1/lca_release_results**', async (route) => {
    expect(new URL(route.request().url()).origin).toBe(backendOrigin);
    expect(route.request().method()).toBe('POST');
    const body = route.request().postDataJSON() as {
      mode: string;
      publicationId?: string;
      format?: string;
    };
    requests.push(body);
    if (body.mode === 'final_current') {
      expect(body).toEqual({ mode: 'final_current' });
      await route.fulfill({
        json: {
          ok: true,
          mode: body.mode,
          data: { publication: { publicationId, releaseVersion, format: 'final-result-pair.v2' } },
        },
      });
      return;
    }
    expect(['tidas', 'ilcd']).toContain(body.format);
    expect(body).toEqual({ mode: 'final_download', publicationId, format: body.format });
    if (!authorized) {
      await route.fulfill({ status: 403, json: { ok: false, code: 'RESULT_DOWNLOAD_FORBIDDEN' } });
      return;
    }
    const bytes = archiveBytes(body.format!);
    await route.fulfill({
      json: {
        ok: true,
        mode: body.mode,
        data: {
          publicationId: mismatchPublication ? otherPublicationId : publicationId,
          file: {
            name: `result.${body.format}.7z`,
            sha256: createHash('sha256').update(bytes).digest('hex'),
            byteSize: bytes.byteLength,
          },
          url: `${downloadOrigin}/frozen.${body.format}.7z?ephemeral=fixture-only`,
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      },
    });
  });

  await signInViaUi(page);
  await page.goto(`${app}/#/data-transfer`, { waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('heading', { name: 'Data import and export', exact: true }),
  ).toBeVisible();
  await expect(page.getByText(releaseVersion, { exact: true })).toBeVisible();
  await expect(page.getByText('Current', { exact: true })).toBeVisible();
  const tidas = page.getByRole('button', { name: 'TIDAS 7z', exact: true });
  const ilcd = page.getByRole('button', { name: 'ILCD 7z', exact: true });
  await expect(tidas).toBeEnabled();
  await expect(ilcd).toBeEnabled();
  expect(requests.filter(({ mode }) => mode === 'final_download')).toHaveLength(0);
  expect(transports).toHaveLength(0);

  await test.step('permission denial cannot trigger a native download', async () => {
    const denial = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/functions/v1/lca_release_results' &&
        response.status() === 403,
    );
    await tidas.click();
    await denial;
    await expect(
      page.getByText('Could not read or download. Please retry.', { exact: true }).last(),
    ).toBeVisible();
    await expect(tidas).toBeEnabled();
    expect(nativeDownloads).toBe(0);
    expect(transports).toHaveLength(0);
    expect(requests.filter(({ mode }) => mode === 'final_download')).toHaveLength(1);
  });

  authorized = true;
  mismatchPublication = true;
  await test.step('an authorized reply for another publication is rejected', async () => {
    const mismatch = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/functions/v1/lca_release_results' &&
        response.status() === 200,
    );
    await tidas.click();
    await mismatch;
    await expect
      .poll(() => requests.filter(({ mode }) => mode === 'final_download').length)
      .toBe(2);
    await expect(tidas).toBeEnabled();
    expect(nativeDownloads).toBe(0);
    expect(transports).toHaveLength(0);
  });

  mismatchPublication = false;
  for (const [format, button] of [
    ['tidas', tidas],
    ['ilcd', ilcd],
  ] as const) {
    await test.step(`authorized ${format} download stays publication-pinned and completes`, async () => {
      const started = page.waitForEvent('download');
      await button.click();
      const download = await started;
      expect(download.suggestedFilename()).toBe(`result.${format}.7z`);
      expect(await download.failure()).toBeNull();
      const localPath = await download.path();
      expect(localPath).toBeTruthy();
      expect(await readFile(localPath!)).toEqual(archiveBytes(format));
      await expect(button).toBeEnabled();
      expect(new URL(page.url()).origin).toBe(new URL(app).origin);
      expect(new URL(page.url()).hash).toBe('#/data-transfer');
    });
  }

  expect(nativeDownloads).toBe(2);
  expect(transports).toEqual(['tidas', 'ilcd']);
  expect(requests.filter(({ mode }) => mode === 'final_download')).toEqual([
    { mode: 'final_download', publicationId, format: 'tidas' },
    { mode: 'final_download', publicationId, format: 'tidas' },
    { mode: 'final_download', publicationId, format: 'tidas' },
    { mode: 'final_download', publicationId, format: 'ilcd' },
  ]);
  expect(requests.every(({ mode }) => mode === 'final_current' || mode === 'final_download')).toBe(
    true,
  );
  const privacy = await page.evaluate(
    (origin) => ({
      visible: document.body.innerText.includes(origin),
      persisted: [localStorage, sessionStorage].some((storage) =>
        Object.values(storage).some((value) => value.includes(origin)),
      ),
    }),
    downloadOrigin,
  );
  expect(privacy).toEqual({ visible: false, persisted: false });
  expect(productionRequestGuard.allowedLedgerControlledSaveDraftRequests).toBe(0);
});
