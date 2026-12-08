import { ReferenceChipField } from '@/components/EntityWorkspace/ReferenceChipField';
import { createContact } from '@/services/contacts/api';
import { createSource } from '@/services/sources/api';
import {
  extractEntitySummary,
  fetchEntityDetailCached,
  listRecentEntities,
  searchEntitiesQuick,
} from '@/services/workspace/entityCache';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App, Button, ConfigProvider, Dropdown, Form, Popover, Select } from 'antd';
import { deferred } from './testUtils';
type Props = import('@/components/EntityWorkspace/ReferenceChipField').ReferenceChipFieldProps;
let mockChecks: any[] = [];
const mockError = jest.fn();
jest.mock('umi', () => ({
  ...require('./testUtils').umiMock,
  FormattedMessage: ({ defaultMessage }: { defaultMessage: string }) => defaultMessage,
}));
jest.mock('antd', () => {
  const actual = jest.requireActual('antd');
  return {
    ...actual,
    Button: jest.fn((props) => <actual.Button {...props} />),
    Select: jest.fn((props) => <actual.Select {...props} />),
    Popover: jest.fn((props) => <actual.Popover {...props} />),
    Dropdown: jest.fn((props) => <actual.Dropdown {...props} />),
  };
});
jest.mock('@/contexts/refCheckContext', () => ({
  useRefCheckContext: () => ({ refCheckData: mockChecks }),
}));
jest.mock('@/services/contacts/api', () => ({ createContact: jest.fn() }));
jest.mock('@/services/sources/api', () => ({ createSource: jest.fn() }));
jest.mock('@/services/workspace/entityCache', () => ({
  invalidateEntityCache: jest.fn(),
  rememberEntity: jest.fn(),
  makeEntityKey: (type: string, id: string, version: string) => `${type}:${id}:${version}`,
  extractEntitySummary: jest.fn(() => ({ name: '' })),
  fetchEntityDetailCached: jest.fn(),
  listRecentEntities: jest.fn(() => []),
  searchEntitiesQuick: jest.fn(),
}));
const search = jest.mocked(searchEntitiesQuick);
const fetchDetail = jest.mocked(fetchEntityDetailCached);
const value = { '@refObjectId': 'ref', '@version': '1' };
const latestSelect = () =>
  jest.mocked(Select).mock.calls[jest.mocked(Select).mock.calls.length - 1]![0] as any;
const latestPopover = () =>
  jest.mocked(Popover).mock.calls[jest.mocked(Popover).mock.calls.length - 1]![0] as any;
const menuItem = (key: string) =>
  (
    jest.mocked(Dropdown).mock.calls[jest.mocked(Dropdown).mock.calls.length - 1]![0].menu!
      .items as any[]
  ).find((item) => item.key === key);
function chip(props: Partial<Props> = {}) {
  const content = (next: Partial<Props>) => (
    <ConfigProvider theme={{ token: { motion: false } }}>
      <ReferenceChipField type='contact' lang='en' {...next} />
    </ConfigProvider>
  );
  const view = render(content(props));
  return { ...view, rerenderChip: (next: Partial<Props>) => view.rerender(content(next)) };
}
async function openPicker() {
  act(() => latestPopover().onOpenChange(true));
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
}
async function selectRecent() {
  await act(async () => latestSelect().onChange('contact:chosen:2'));
}
beforeEach(() => {
  jest.useFakeTimers();
  workspaceActions.resetWorkspace();
  mockChecks = [];
  mockError.mockClear();
  jest.spyOn(App, 'useApp').mockReturnValue({ message: { error: mockError } } as any);
  const computedStyle = window.getComputedStyle;
  jest.spyOn(window, 'getComputedStyle').mockImplementation((element) => computedStyle(element));
  jest.mocked(listRecentEntities).mockReturnValue([{ id: 'chosen', version: '2', name: 'Chosen' }]);
  search
    .mockReset()
    .mockResolvedValue({ data: [{ id: 'chosen', version: '2', name: 'Chosen' }], success: true });
  fetchDetail
    .mockReset()
    .mockResolvedValue({ data: { id: 'chosen', version: '2', json: {} }, success: true } as any);
  jest.mocked(extractEntitySummary).mockReturnValue({ name: '' } as any);
  jest.mocked(createContact).mockReset();
  jest.mocked(createSource).mockReset();
});
afterEach(() => {
  cleanup();
  workspaceActions.resetWorkspace();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it.each([
  ['process', 'processDataSet', 'processInformation', 'functionalUnitFlowProperties'],
  ['flow', 'flowDataSet', 'flowInformation', 'flowProperties'],
  [
    'lifecyclemodel',
    'lifeCycleModelDataSet',
    'lifeCycleModelInformation',
    'functionalUnitFlowProperties',
  ],
] as const)(
  'constructs multilingual %s reference names from all non-empty parts',
  async (type, root, information, property) => {
    const onChange = jest.fn();
    const part = (text: string) => [{ '@xml:lang': 'en', '#text': text }];
    fetchDetail.mockResolvedValue({
      success: true,
      data: {
        json: {
          [root]: {
            [information]: {
              dataSetInformation: {
                name: {
                  baseName: part('Base'),
                  treatmentStandardsRoutes: part('-'),
                  mixAndLocationTypes: part('Mix'),
                  [property]: part('Property'),
                },
              },
            },
          },
        },
      },
    } as any);
    chip({ type, onChange });
    await openPicker();
    await act(async () => latestSelect().onChange(`${type}:chosen:2`));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ 'common:shortDescription': part('Base; Mix; Property') }),
    );
  },
);
it.each(['contact', 'source', 'flowproperty', 'unitgroup'] as const)(
  'uses the selected option as fallback for unnamed %s data',
  async (type) => {
    const onChange = jest.fn();
    chip({ type, onChange });
    await openPicker();
    await act(async () => latestSelect().onChange(`${type}:chosen:2`));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Chosen' }],
      }),
    );
  },
);
it('ignores unknown options, reports search/detail failures and retries selection', async () => {
  const onChange = jest.fn();
  search.mockResolvedValue({ success: false, data: [] });
  chip({ onChange });
  await openPicker();
  expect(screen.getByRole('alert')).toHaveTextContent('Could not load the dataset');
  await act(async () => latestSelect().onChange('unknown'));
  expect(fetchDetail).not.toHaveBeenCalled();
  search.mockResolvedValue({
    success: true,
    data: [{ id: 'chosen', version: '2', name: 'Chosen' }],
  });
  act(() => latestSelect().showSearch.onSearch('chosen'));
  expect(latestSelect().options).toEqual([]);
  await act(async () => jest.advanceTimersByTime(250));
  fetchDetail.mockResolvedValueOnce({ success: false, data: null });
  await selectRecent();
  expect(mockError).toHaveBeenCalledWith('Could not load the dataset. Please retry.');
  expect(onChange).not.toHaveBeenCalled();
  await selectRecent();
  expect(onChange).toHaveBeenCalledTimes(1);
});
it('discards pending selection after a reference changes and a search after closing', async () => {
  const pending = deferred<any>();
  const lateSearch = deferred<any>();
  const onChange = jest.fn();
  fetchDetail.mockReturnValueOnce(pending.promise);
  const view = chip({ onChange });
  await openPicker();
  let selection!: Promise<void>;
  act(() => {
    selection = latestSelect().onChange('contact:chosen:2');
  });
  view.rerenderChip({ value, onChange });
  await act(async () => {
    pending.resolve({ success: true, data: { json: {} } });
    await selection;
  });
  expect(onChange).not.toHaveBeenCalled();
  search.mockReturnValueOnce(lateSearch.promise);
  act(() => latestSelect().showSearch.onSearch('late'));
  await act(async () => jest.advanceTimersByTime(250));
  act(() => latestPopover().onOpenChange(false));
  await act(async () => lateSearch.resolve({ data: [], success: false }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('previews and opens exact versions, edits with explicit permission and clears incomplete references', async () => {
  const onChange = jest.fn();
  const view = chip({ value, onChange, label: 'Reference' });
  fireEvent.click(screen.getByRole('button', { name: /ref/ }));
  expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({ id: 'ref', label: 'ref' });
  act(() => menuItem('openTab').onClick());
  expect(getWorkspaceSnapshot().tabs[0]).toMatchObject({ mode: 'view', id: 'ref' });
  act(() => menuItem('edit').onClick());
  expect(getWorkspaceSnapshot().tabs[0]).toMatchObject({ mode: 'edit', canEdit: true });
  act(() => workspaceActions.updateTabMeta(getWorkspaceSnapshot().activeTabKey!, { dirty: true }));
  expect(screen.getByLabelText('1 unsaved drafts')).toBeInTheDocument();
  view.rerenderChip({ value, canEdit: true });
  act(() => menuItem('edit').onClick());
  view.rerenderChip({ value: { '@refObjectId': 'partial' }, onChange });
  await act(async () => menuItem('update').onClick());
  act(() => menuItem('openTab').onClick());
  act(() => menuItem('clear').onClick());
  expect(onChange).toHaveBeenCalledWith({});
});
it('refreshes using the supplied adapter, reports errors and supports detail-based refresh', async () => {
  const onUpdateReference = jest
    .fn()
    .mockRejectedValueOnce(new Error('refresh'))
    .mockResolvedValueOnce(undefined);
  const view = chip({ value, onUpdateReference });
  await act(async () => menuItem('update').onClick());
  expect(mockError).toHaveBeenCalledWith('Could not save. Please retry.');
  await act(async () => menuItem('update').onClick());
  expect(onUpdateReference).toHaveBeenCalledTimes(2);
  const onChange = jest.fn();
  view.rerenderChip({ value, onChange });
  await act(async () => menuItem('update').onClick());
  expect(fetchDetail).toHaveBeenCalledWith('contact', 'ref', '1');
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ '@refObjectId': 'ref' }));
});
it.each([
  { ruleVerification: true, nonExistent: false, versionIsInTg: true },
  { ruleVerification: true, nonExistent: false, versionUnderReview: true },
  { ruleVerification: true, nonExistent: false },
])('matches validation context and renders the reference status: %j', (error) => {
  mockChecks = [
    { ...error, id: 'other', version: '1' },
    { ...error, id: 'ref', version: 'other' },
    { ...error, id: 'ref', version: '1' },
  ];
  const view = chip({ value });
  expect(view.container.querySelector('[data-workspace-error]') !== null).toBe(
    Boolean(error.versionIsInTg || error.versionUnderReview),
  );
});
it('marks an empty invalid required reference without enabling mutation when disabled', () => {
  const view = chip({
    disabled: true,
    errRef: { id: '', version: '', nonExistent: true, ruleVerification: true },
  });
  expect(view.container.querySelector('[data-workspace-error]')).toHaveAttribute(
    'data-workspace-error',
    'true',
  );
  act(() => latestPopover().onOpenChange(true));
  expect(latestPopover().open).toBe(false);
});
it.each([{ error: new Error('create') }, { data: [] }])(
  'reports an unsuccessful quick create: %j',
  async (result) => {
    jest.mocked(createContact).mockResolvedValue(result as any);
    chip();
    await openPicker();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'New' } });
    fireEvent.click(screen.getByRole('button', { name: 'Quick create' }));
    await act(async () => {});
    expect(mockError).toHaveBeenCalledWith('Could not save. Please retry.');
  },
);
it('opens a created source separately if the user changes the reference while creation is pending', async () => {
  const pending = deferred<any>();
  jest.mocked(createSource).mockReturnValueOnce(pending.promise);
  const view = chip({ type: 'source' });
  await openPicker();
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
    target: { value: 'New source' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Quick create' }));
  act(() => latestPopover().onOpenChange(false));
  expect(latestPopover().open).toBe(true);
  view.rerenderChip({ type: 'source', value });
  await act(async () => pending.resolve({ data: [{}] }));
  expect(getWorkspaceSnapshot().tabs[0]).toMatchObject({
    type: 'source',
    mode: 'edit',
    title: 'New source',
  });
});

it('guards invalid quick-create callbacks and requires canonical text before creating', async () => {
  chip({ lang: 'zh' });
  await openPicker();
  const createButton = () =>
    jest
      .mocked(Button)
      .mock.calls.map(([props]) => props)
      .reverse()
      .find((props) => props.children === 'Quick create')!;
  await act(async () => createButton().onClick!({} as any));
  expect(createContact).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
    target: { value: 'Chinese name' },
  });
  await act(async () => createButton().onClick!({} as any));
  expect(createContact).not.toHaveBeenCalled();
});
it('validates a bound reference on clear and notifies the caller with the unmodified object', async () => {
  const onChange = jest.fn();
  let form!: import('antd').FormInstance;
  function Bound() {
    [form] = Form.useForm();
    return (
      <ConfigProvider>
        <Form form={form} initialValues={{ ref: value }}>
          <ReferenceChipField
            type='contact'
            name={['ref']}
            lang='en'
            rules={[{ required: true, message: 'Required reference' }]}
            onChange={onChange}
          />
        </Form>
      </ConfigProvider>
    );
  }
  render(<Bound />);
  await act(async () => menuItem('clear').onClick());
  expect(onChange).toHaveBeenCalledWith({});
  expect(form.getFieldValue(['ref'])).toEqual({});
  expect(form.getFieldError(['ref', '@refObjectId'])).toEqual(['Required reference']);
});

it.each([
  ['flowproperty', 'flowPropertyDataSet', 'flowPropertiesInformation'],
  ['unitgroup', 'unitGroupDataSet', 'unitGroupInformation'],
] as const)('retains the dataset multilingual name for %s', async (type, root, information) => {
  const description = [{ '@xml:lang': 'en', '#text': 'Named reference' }];
  const onChange = jest.fn();
  fetchDetail.mockResolvedValueOnce({
    success: true,
    data: {
      json: { [root]: { [information]: { dataSetInformation: { 'common:name': description } } } },
    },
  } as any);
  chip({ type, onChange });
  await openPicker();
  await act(async () => latestSelect().onChange(`${type}:chosen:2`));
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({ 'common:shortDescription': description }),
  );
});
