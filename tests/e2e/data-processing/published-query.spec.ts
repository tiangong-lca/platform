import { expect, test } from '@playwright/test';
import { installDatasetListFixture } from '../dataset-lists/fixture';
const app = process.env.RESULT_PREVIEW_BASE_URL ?? 'http://127.0.0.1:8012';
const id = '11111111-1111-4111-8111-111111111111';
const publicationId = '22222222-2222-4222-8222-222222222222';
test('Process calculation results never falls back to a legacy publication', async ({
  page,
  context,
}, testInfo) => {
  const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const user = {
    id,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'query@example.test',
    app_metadata: {},
    user_metadata: {},
  };
  const token = `${encoded({ alg: 'HS256', typ: 'JWT' })}.${encoded({ sub: id, aud: 'authenticated', role: 'authenticated', exp: 2000000000 })}.fixture`;
  await context.addInitScript(
    ({ user, token }) => {
      localStorage.setItem(
        'sb-semantic-harness-auth-token',
        JSON.stringify({
          access_token: token,
          refresh_token: 'fixture',
          token_type: 'bearer',
          expires_at: 2000000000,
          expires_in: 3600,
          user,
        }),
      );
      localStorage.setItem('umi_locale', 'en-US');
    },
    { user, token },
  );
  await installDatasetListFixture(page, { processStateCode: 100 });
  await page.route('**/auth/v1/user', (route) => route.fulfill({ json: user }));
  const requests: Record<string, any>[] = [];
  await page.route('**/functions/v1/lca_release_results**', async (route) => {
    const body = route.request().postDataJSON();
    expect(new URL(route.request().url()).origin).toBe('https://semantic-harness.invalid');
    requests.push(body);
    expect(body).toMatchObject({
      mode: 'source_results',
      sourceId: '12130000-0000-4000-8000-000000000001',
      sourceVersion: '01.00.000',
    });
    return route.fulfill({
      json: {
        ok: true,
        mode: 'source_results',
        data: {
          publication: {
            publicationId,
            releaseVersion: '2026.11.1',
            format: 'legacy-four-zip.v1',
          },
          results: [],
          nextResultKey: null,
        },
      },
    });
  });
  await page.goto(`${app}/#/tgdata/processes`);
  await page.getByRole('button', { name: 'View', exact: true }).first().click();
  await page.getByRole('tab', { name: 'Calculation results', exact: true }).click();
  await expect(
    page.getByText('No published results are available for this exact version.'),
  ).toBeVisible();
  expect(requests.map((r) => r.mode)).toEqual(['source_results']);
  await page.screenshot({ path: testInfo.outputPath('legacy-unavailable.png'), fullPage: true });
});
