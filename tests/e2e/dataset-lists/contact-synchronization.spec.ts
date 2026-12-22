import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test, expect } from '../i18n/fixtures';
import { signInViaUi } from '../i18n/auth';
import { REPOSITORY_ROOT, selectAppLocaleThroughUi } from '../i18n/contracts';
import { installDatasetListFixture, USER_ID } from './fixture';

test.skip(
  process.env.E2E_QUALIFICATION !== 'true',
  'Uses only the closed qualification simulator.',
);

test('a review admin syncs an owned Contact only after saving the exact revision and checking the saved source', async ({
  page,
}) => {
  const id = '12130000-0000-4000-8600-000000000001';
  const { jsonOrdered: json } = JSON.parse(
    readFileSync(
      path.join(
        REPOSITORY_ROOT,
        'tests/data-workflows/fixtures/data/contacts/002_check_data_success.json',
      ),
      'utf8',
    ),
  );
  const admin = json.contactDataSet.administrativeInformation;
  const version = admin.publicationAndOwnership['common:dataSetVersion'];
  json.contactDataSet.contactInformation.dataSetInformation['common:UUID'] = id;
  Object.assign(admin.publicationAndOwnership['common:referenceToOwnershipOfDataSet'], {
    '@refObjectId': id,
    '@version': version,
    '@uri': `../contacts/${id}.xml`,
  });
  const source = admin.dataEntryBy['common:referenceToDataSetFormat'];
  const commands: string[] = [];
  let sourcePublic = false;
  let sourceValid = false;
  const author = '12130000-0000-4000-8600-000000000012';
  const notices: Record<string, unknown>[] = [];
  const row = { id, version, json, state_code: 0, user_id: USER_ID, rule_verification: true };
  await installDatasetListFixture(page);
  const origin = 'https://semantic-harness.invalid';
  await page.route(origin + '/rest/v1/rpc/qry_membership_get_mine*', (route) =>
    route.fulfill({
      json: [
        { role: 'review-admin', user_id: USER_ID, team_id: '00000000-0000-0000-0000-000000000000' },
      ],
    }),
  );
  await page.route(origin + '/rest/v1/contacts?*', (route) => route.fulfill({ json: [row] }));
  await page.route(origin + '/rest/v1/sources?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get('id')).toBe('eq.' + source['@refObjectId']);
    expect(query.get('version')).toBe('eq.' + source['@version']);
    return route.fulfill({
      json: [
        {
          id: source['@refObjectId'],
          version: source['@version'],
          state_code: sourcePublic ? 100 : 0,
          rule_verification: sourceValid,
          user_id: author,
          json: { sourceDataSet: {} },
        },
      ],
    });
  });
  await page.route(origin + '/rest/v1/rpc/qry_identity_get_visible_users*', (route) =>
    route.fulfill({ json: [{ id: author, display_name: 'Source author' }] }),
  );
  await page.route(origin + '/functions/v1/app_notification_send_validation_issue*', (route) => {
    notices.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await page.route(origin + '/functions/v1/app_dataset_*', (route) => {
    const request = route.request();
    const action = new URL(request.url()).pathname.split('/').at(-1)!;
    const body = request.postDataJSON();
    expect(body).toMatchObject({ table: 'contacts', id, version });
    commands.push(action);
    if (action === 'app_dataset_save_draft') {
      expect(body.ruleVerification).toBe(true);
      expect(body.jsonOrdered.contactDataSet.contactInformation.dataSetInformation.telephone).toBe(
        '123456',
      );
      row.json = body.jsonOrdered;
      return route.fulfill({ json: { ok: true, data: row } });
    }
    expect(action).toBe('app_dataset_publish');
    expect(sourcePublic).toBe(true);
    return route.fulfill({ json: { ok: true, data: { ...row, state_code: 100 } } });
  });
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'en-US');
  await page.goto('/#/mydata/contacts?id=' + id + '&version=' + version + '&mode=edit');
  const action = page.getByRole('button', { name: 'Sync to Open Data', exact: true });
  await expect(action).toBeVisible();
  await page.getByLabel('Telephone', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Data Check', exact: true }).click();
  const issues = page.getByRole('dialog', { name: 'Data validation issues' });
  const notify = issues.getByRole('button', { name: 'Notify data owner' });
  await expect(notify).toBeVisible();
  expect(notices).toEqual([]);
  await notify.click();
  await expect(issues.getByRole('button', { name: 'Notified', exact: true })).toBeDisabled();
  expect(notices).toHaveLength(1);
  expect(notices[0]).toMatchObject({
    datasetId: source['@refObjectId'],
    datasetVersion: source['@version'],
    recipientUserId: author,
  });
  expect(JSON.stringify(notices[0])).not.toContain('123456');
  await issues.getByRole('button', { name: 'Got it' }).click();
  sourceValid = true;
  const confirm = page.getByRole('dialog', { name: 'Sync to Open Data' });
  await action.click();
  await expect(confirm).toContainText(version);
  await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(commands).toEqual([]);
  await action.click();
  await confirm.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText(/must be open data/)).toBeVisible();
  expect(commands).toEqual(['app_dataset_save_draft']);
  await expect(page.getByLabel('Telephone', { exact: true })).toHaveValue('123456');
  sourcePublic = true;
  await action.click();
  await confirm.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText('Synchronized to open data successfully!')).toBeVisible();
  await expect(action).toHaveCount(0);
  expect(commands).toEqual([
    'app_dataset_save_draft',
    'app_dataset_save_draft',
    'app_dataset_publish',
  ]);
});
