import { test, expect } from '../i18n/fixtures';
import { signInViaUi } from '../i18n/auth';
import { selectAppLocaleThroughUi } from '../i18n/contracts';
import { datasetRow, installDatasetListFixture, kinds, routeNames } from './fixture';

test.skip(process.env.E2E_QUALIFICATION !== 'true', 'Requires the isolated synthetic backend.');

// Expected labels from the shipped ISIC, CPC and ILCD classifications, independent of the UI.
const manufacturing = [
  '制造业',
  'Manufacturing',
  'Verarbeitendes Gewerbe',
  'Industrie manufacturière',
];
const labels = {
  process: manufacturing,
  lifecyclemodel: manufacturing,
  flow: [
    '农业、林业和渔业产品',
    'Agriculture, forestry and fishery products',
    'Landwirtschaftliche, forstwirtschaftliche und Fischereierzeugnisse',
    "Produits de l'agriculture, de la sylviculture et de la pêche",
  ],
  contact: [
    '组织团体、项目',
    'Group of organisations, project',
    'Gruppe von Organisationen, Projekt',
    "Groupe d'organisations, projet",
  ],
  flowproperty: [
    '技术流属性',
    'Technical flow properties',
    'Technische Flusseigenschaften',
    'Propriétés techniques des flux',
  ],
  unitgroup: [
    '技术单位组',
    'Technical unit groups',
    'Technische Einheitengruppen',
    "Groupes d'unités techniques",
  ],
  source: ['图像', 'Images', 'Bilder', 'Images'],
};

for (const kind of kinds) {
  test(
    kind + ' translates reference data in view and edit while keeping a Chinese interface',
    async ({ page }) => {
      await installDatasetListFixture(page);
      await signInViaUi(page);
      await selectAppLocaleThroughUi(page, 'zh-CN');
      await page.setViewportSize({ width: 1440, height: 1050 });
      const record = datasetRow(kind, 1);
      const base = '/#/mydata/' + routeNames[kind];
      const model = kind === 'lifecyclemodel';
      if (model) {
        await page.route(
          'https://semantic-harness.invalid/functions/v1/save_lifecycle_model_bundle*',
          async (route) => {
            const request = route.request().postDataJSON();
            expect(request.action).toBe('inspect');
            await route.fulfill({
              json: {
                ok: true,
                protocol: 'model-bundle.v1',
                status: 'observed',
                modelId: record.id,
                version: record.version,
                snapshot: {
                  revision: 'a'.repeat(64),
                  model: { ...record, json_tg: { xflow: { nodes: [], edges: [] }, submodels: [] } },
                },
              },
            });
          },
        );
      }
      const detailRoute = base + '?id=' + record.id + '&version=' + record.version;
      await page.goto(
        model ? base + '/' + record.id + '/' + record.version : detailRoute + '&mode=view',
      );
      if (model)
        await page
          .locator('[data-slot=model-view-page]')
          .getByRole('button', { name: '基础信息' })
          .click();
      const panel = page.getByRole('tabpanel');
      for (const edit of [false, true]) {
        const menu = edit ? '编辑语言' : '数据语言';
        const trigger = page.getByRole('button', { name: new RegExp('^' + menu) });
        const classification = edit
          ? panel.locator('[data-slot=taxonomy-trigger]')
          : panel.locator('dd').filter({ hasText: labels[kind][0] });
        await expect(classification).toContainText(labels[kind][0], { timeout: 8000 });
        async function switchLanguage(name: string) {
          await trigger.click();
          await page
            .getByRole('dialog', { name: menu, exact: true })
            .getByRole('button', { name, exact: true })
            .click();
          await expect(trigger).toHaveAccessibleName(menu + ' · ' + name);
        }
        for (const [i, name] of ['简体中文', 'English', 'Deutsch', 'Français'].entries()) {
          if (i) await switchLanguage(name);
          const field = edit
            ? classification
            : panel.locator('dd').filter({ hasText: labels[kind][i] });
          await expect(field).toContainText(labels[kind][i], { timeout: 5000 });
          await expect(panel).toContainText('分类');
          if (kind === 'process' || kind === 'flow')
            await expect(panel).toContainText(
              ['CN (中国)', 'CN (China)', 'CN (China)', 'CN (Chine)'][i],
            );
          if (i < 2 && kind === 'flow')
            await expect(panel).toContainText(['产品流', 'Product flow'][i]);
          if (i < 2 && kind === 'source')
            await expect(panel).toContainText(['期刊文章', 'Article in periodical'][i]);
        }
        await switchLanguage('English');
        if (['process', 'unitgroup', 'flowproperty', 'flow'].includes(kind)) {
          await page.getByRole('tab', { name: '建模和验证' }).click();
          await expect(panel).toContainText(
            kind === 'process' ? 'Unit process, single operation' : 'Fully compliant',
          );
          await switchLanguage('简体中文');
          await expect(panel).toContainText(kind === 'process' ? '单元过程，单一操作' : '完全符合');
          await page.getByRole('tab').first().click();
        } else await switchLanguage('简体中文');
        if (!edit) {
          if (model) {
            await page.getByRole('button', { name: '关闭', exact: true }).click();
            await page.goto(base + '/' + record.id + '/' + record.version + '/edit');
            await page
              .locator('[data-slot=model-editor-header]')
              .getByRole('button', { name: '基础信息' })
              .click();
          } else if (kind === 'flowproperty') {
            await page.goto(detailRoute + '&mode=edit');
          } else
            await page
              .locator('[data-slot=dataset-actions]')
              .getByRole('button', { name: '编辑', exact: true })
              .click();
        } else {
          await page.getByRole('button', { name: '取消', exact: true }).click();
          await expect(trigger).toHaveCount(0);
        }
      }
    },
  );
}
