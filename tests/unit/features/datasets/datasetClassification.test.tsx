import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ContactFormSheet } from '@/features/datasets/contacts/ContactFormSheet';
import { ContactViewSheet } from '@/features/datasets/contacts/ContactViewSheet';
import { FlowFormSheet } from '@/features/datasets/flows/FlowFormSheet';
import { FlowViewSheet } from '@/features/datasets/flows/FlowViewSheet';
import {
  ModelMetadataEditSheet,
  ModelMetadataViewSheet,
} from '@/features/datasets/lifecyclemodels/ModelMetadataSheet';
import { ProcessFormSheet } from '@/features/datasets/processes/ProcessFormSheet';
import { ProcessViewSheet } from '@/features/datasets/processes/ProcessViewSheet';
import { formatDatasetClassifications } from '@/features/datasets/shared/DatasetClassification';
import { formClassToTaxonomySelection } from '@/features/datasets/shared/datasetOptions';
import { genContactJsonOrdered } from '@/services/contacts/util';
import { genFlowJsonOrdered } from '@/services/flows/util';
import { genProcessJsonOrdered } from '@/services/processes/util';

const api = vi.hoisted(() => ({ detail: vi.fn(), update: vi.fn(), tree: vi.fn() }));
vi.mock('@/services/processes/api', () => ({
  getProcessDetail: api.detail,
  updateProcess: api.update,
}));
vi.mock('@/services/flows/api', () => ({
  getFlowDetail: api.detail,
  updateFlows: api.update,
  createFlows: vi.fn(),
  createFlowsVersion: vi.fn(),
}));
vi.mock('@/services/contacts/api', () => ({
  getContactDetail: api.detail,
  updateContact: api.update,
  createContact: vi.fn(),
  createContactVersion: vi.fn(),
}));
vi.mock('@/services/reviews/api', () => ({ getReviewsByProcess: async () => ({ data: [] }) }));
vi.mock('@/services/classifications/cache', () => ({
  getCachedClassificationData: api.tree,
  getCachedFlowCategorizationAll: async () => ({
    category: await api.tree(),
    categoryElementaryFlow: [{ id: 'air', value: 'Air', label: '大气' }],
  }),
}));
vi.mock('@/services/locations/api', () => ({ getILCDLocationAll: async () => ({ data: [] }) }));

const target = { id: '11111111-1111-4111-8111-111111111111', version: '01.00.000' };
const edit = { state: { ...target, action: 'edit' as const }, onSaved: vi.fn(), onClose: vi.fn() };
const entry = (id: string, text: string, level = 0) => ({
  '@classId': id,
  '@level': String(level),
  '#text': text,
});
const isic = {
  '@name': 'ISIC',
  'common:class': [
    entry('E', 'Water'),
    entry('38', 'Waste', 1),
    entry('382', 'Recovery', 2),
    entry('3821', 'Recycling', 3),
  ],
  'common:other': { note: 'Keep' },
};
const secondary = {
  '@name': 'ILCD',
  '@classes': '../ILCD.xml',
  'common:other': { note: 'Secondary' },
  'common:class': [entry('E', 'Imported'), entry('2', 'Archive', 2)],
};
const cpc = { '@name': 'CPC', 'common:class': [entry('0', 'Products')] };
const next = { id: 'C', value: 'Manufacturing', label: '制造业' };
const tree = [
  {
    id: 'E',
    value: 'Water',
    label: '供水',
    children: [
      {
        id: '38',
        value: 'Waste',
        label: '废物',
        children: [
          {
            id: '382',
            value: 'Recovery',
            label: '回收',
            children: [{ id: '3821', value: 'Recycling', label: '再生' }],
          },
        ],
      },
    ],
  },
  { id: '0', value: 'Products', label: '产品' },
  next,
];
const path = '供水 > 废物 > 回收 > 再生';
function mount(element: React.ReactNode) {
  return render(
    <AppIntlProvider initialLocale='en-US'>
      <MemoryRouter>{element}</MemoryRouter>
    </AppIntlProvider>,
  );
}
function info(systems: unknown) {
  return {
    dataSetInformation: { classificationInformation: { 'common:classification': systems } },
  };
}
function load(json: unknown) {
  api.detail.mockResolvedValue({ success: true, data: { ...target, json } });
}
async function changeAndSave(label: string, save: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: label }));
  await user.click(await screen.findByRole('button', { name: '制造业' }));
  await user.click(screen.getByRole('button', { name: 'Confirm' }));
  await user.click(screen.getByRole('button', { name: save }));
  await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
  return api.update.mock.calls[0][2];
}

beforeEach(() => {
  api.update.mockResolvedValue({ error: null });
  api.tree.mockResolvedValue(tree);
});

it.each([false, true])(
  'opens four ISIC levels and reopens the changed process (repeated=%s)',
  async (repeated) => {
    load({ processDataSet: { processInformation: info(repeated ? [isic, secondary] : isic) } });
    const view = () => mount(<ProcessViewSheet {...target} onClose={vi.fn()} />);
    const form = () => mount(<ProcessFormSheet {...edit} />);
    const first = view();
    const resource = await screen.findByTestId('reference-resource-classification');
    await waitFor(() =>
      expect(resource).toHaveTextContent(
        repeated ? 'ISIC: ' + path + ' · ILCD: Imported > Archive' : path,
      ),
    );
    expect(resource).toHaveAttribute('data-reference-pending', 'false');
    first.unmount();

    const editor = form();
    await screen.findByRole('button', { name: '供水 / 废物 / 回收 / 再生' });
    expect(screen.queryAllByText('ILCD: Imported > Archive')).toHaveLength(repeated ? 1 : 0);
    const draft = await changeAndSave('供水 / 废物 / 回收 / 再生', 'Save process');
    const json = genProcessJsonOrdered(target.id, draft);
    const saved =
      json.processDataSet.processInformation.dataSetInformation.classificationInformation[
        'common:classification'
      ];
    const expected = { ...isic, 'common:class': [entry('C', 'Manufacturing')] };
    expect(saved).toEqual(repeated ? [expected, secondary] : expected);
    editor.unmount();
    load(json);
    const reopened = view();
    await waitFor(() =>
      expect(screen.getByTestId('reference-resource-classification')).toHaveTextContent('制造业'),
    );
    reopened.unmount();
    form();
    expect(await screen.findByRole('button', { name: '制造业' })).toBeVisible();
  },
);

it.each(['Product flow', 'Waste flow'])(
  'localizes, edits and reopens CPC for %s',
  async (typeOfDataSet) => {
    const repeated = typeOfDataSet === 'Waste flow';
    const other = {
      ...cpc,
      'common:class': [entry('E', 'Water')],
      'common:other': { note: 'Second' },
    };
    load({
      flowDataSet: {
        flowInformation: info(repeated ? [cpc, other] : cpc),
        modellingAndValidation: { LCIMethod: { typeOfDataSet } },
      },
    });
    const view = () => mount(<FlowViewSheet target={target} onClose={vi.fn()} />);
    const form = () => mount(<FlowFormSheet {...edit} />);
    const first = view();
    expect(await screen.findByText(repeated ? 'CPC: 产品 · CPC: 供水' : '产品')).toBeVisible();
    first.unmount();
    const editor = form();
    await screen.findByRole('button', { name: '产品' });
    expect(screen.queryAllByText('CPC: 供水')).toHaveLength(repeated ? 1 : 0);
    const draft = await changeAndSave('产品', 'Save');
    const json = genFlowJsonOrdered(target.id, draft);
    const saved =
      json.flowDataSet.flowInformation.dataSetInformation.classificationInformation[
        'common:classification'
      ];
    const expected = { '@name': 'CPC', 'common:class': [entry('C', 'Manufacturing')] };
    expect(saved).toEqual(repeated ? [expected, other] : expected);
    editor.unmount();
    load(json);
    const reopened = view();
    expect(await screen.findByText(repeated ? 'CPC: 制造业 · CPC: 供水' : '制造业')).toBeVisible();
    reopened.unmount();
    form();
    expect(await screen.findByRole('button', { name: '制造业' })).toBeVisible();
  },
);

it('keeps elementary categorization independent of CPC in view, edit and save', async () => {
  const category = { 'common:category': [{ '@level': '0', '@catId': 'air', '#text': 'Air' }] };
  load({
    flowDataSet: {
      flowInformation: {
        dataSetInformation: {
          classificationInformation: { 'common:elementaryFlowCategorization': category },
        },
      },
      modellingAndValidation: { LCIMethod: { typeOfDataSet: 'Elementary flow' } },
    },
  });
  const view = mount(<FlowViewSheet target={target} onClose={vi.fn()} />);
  expect(await screen.findByText('大气')).toBeVisible();
  view.unmount();
  mount(<FlowFormSheet {...edit} />);
  // The detail response changes the initial product tree to the elementary tree.
  expect(await screen.findByRole('button', { name: '大气' }, { timeout: 10_000 })).toBeVisible();
  await userEvent.setup().click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
  const saved = genFlowJsonOrdered(target.id, api.update.mock.calls[0][2]);
  expect(saved.flowDataSet.flowInformation.dataSetInformation.classificationInformation).toEqual({
    'common:elementaryFlowCategorization': category,
  });
});

it.each([false, true])(
  'keeps the second CPC read-only after clearing the first (reselect=%s)',
  async (reselect) => {
    const first = { ...cpc, 'common:other': { note: 'First' } };
    const other = { ...cpc, 'common:class': [entry('E', 'Water')] };
    load({ flowDataSet: { flowInformation: info([first, other]) } });
    mount(<FlowFormSheet {...edit} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '产品' }));
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('CPC: 供水')).toBeVisible();
    const trigger = document.querySelector('[data-slot="taxonomy-trigger"]')!;
    expect(trigger).toHaveAccessibleName('Select');
    if (reselect) {
      await user.click(trigger);
      await user.click(await screen.findByRole('button', { name: '制造业' }));
      await user.click(screen.getByRole('button', { name: 'Confirm' }));
    }
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
    const saved = genFlowJsonOrdered(target.id, api.update.mock.calls[0][2]);
    const changed = { ...first, 'common:class': [entry('C', 'Manufacturing')] };
    expect(
      saved.flowDataSet.flowInformation.dataSetInformation.classificationInformation[
        'common:classification'
      ],
    ).toEqual(reselect ? [changed, other] : [other]);
  },
);

it('renders a raw ISIC Rev.5 hierarchy in both model metadata sheets', async () => {
  const data = { ...target, lifeCycleModelInformation: info({ ...isic, '@name': 'ISIC Rev.5' }) };
  const view = mount(
    <ModelMetadataViewSheet {...target} open onClose={vi.fn()} data={data as any} />,
  );
  expect(await screen.findByText(path)).toBeVisible();
  view.unmount();
  mount(
    <ModelMetadataEditSheet
      open
      onClose={vi.fn()}
      value={data as any}
      onChange={vi.fn()}
      activeTab='lifeCycleModelInformation'
      onTabChange={vi.fn()}
    />,
  );
  expect(await screen.findByRole('button', { name: '供水 / 废物 / 回收 / 再生' })).toBeVisible();
});

it('shows an external Contact hierarchy and saves it unchanged without preselecting ILCD', async () => {
  const imported = { ...secondary, '@name': 'GaBiCategories', '@classes': '../GaBiCategories.xml' };
  load({ contactDataSet: { contactInformation: info(imported) } });
  const view = mount(<ContactViewSheet target={target} onClose={vi.fn()} />);
  expect(await screen.findByText('GaBiCategories: Imported > Archive')).toBeVisible();
  view.unmount();
  mount(<ContactFormSheet {...edit} />);
  expect(await screen.findByText('GaBiCategories: Imported > Archive')).toBeVisible();
  expect(document.querySelector('[data-slot="taxonomy-trigger"]')).toHaveAccessibleName('Select');
  await userEvent.setup().click(screen.getByRole('button', { name: 'Save' }));
  const saved = genContactJsonOrdered(target.id, api.update.mock.calls[0][2]);
  expect(
    saved.contactDataSet.contactInformation.dataSetInformation.classificationInformation[
      'common:classification'
    ],
  ).toEqual(imported);
});

it('formats stored levels safely, including unbound codes, partial imports and unmapped names', () => {
  expect(formClassToTaxonomySelection(entry('C', 'Original'), tree)).toEqual({
    ids: ['C'],
    values: ['Original'],
    labels: ['制造业'],
  });
  expect(
    formatDatasetClassifications(
      [{ 'common:class': entry('C', 'Original') }, secondary],
      'Process',
      tree,
    ),
  ).toBe('ISIC Rev. 5: 制造业 · ILCD: Imported > Archive');
  expect(formatDatasetClassifications({ ...isic, '@name': 'ISIC Rev.4' }, 'Process', tree)).toBe(
    'ISIC Rev.4: Water > Waste > Recovery > Recycling',
  );
  expect(
    formatDatasetClassifications(
      {
        '@classes': '../other.xml',
        'common:class': [null, {}, { '#text': 'Label' }, { '@classId': 'C' }],
      },
      'Process',
      tree,
    ),
  ).toBe('../other.xml: Label > C');
  expect(
    formatDatasetClassifications(
      { 'common:class': { ...entry('C', 'Original'), 'common:other': { keep: true } } },
      'Process',
      tree,
    ),
  ).toBe('Original');
  expect(formatDatasetClassifications({ '@name': 'Custom' }, 'Contact', tree)).toBe('-');
});
