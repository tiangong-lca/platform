import ContactCreate, { ContactCreateWorkspace } from '@/pages/Contacts/Components/create';
import { WorkspaceHostProvider } from '@/contexts/workspaceHostContext';
import { WorkspaceFlowPropertyInspector } from '@/components/EntityWorkspace/WorkspaceFlowPropertyInspector';
import {
  registerPeekInspectors,
  WorkspacePeekPanel,
} from '@/components/EntityWorkspace/WorkspacePeekPanel';
import { WorkspaceUnitInspector } from '@/components/EntityWorkspace/WorkspaceUnitInspector';
import { WorkspaceOptional } from '@/components/EntityWorkspace/WorkspaceOptional';
import { EntityWorkspaceShell } from '@/components/EntityWorkspace/EntityWorkspaceShell';
import { WorkspaceVersionSwitcher } from '@/components/EntityWorkspace/WorkspaceVersionSwitcher';
import { ReferenceChipField } from '@/components/EntityWorkspace/ReferenceChipField';
import { sortReferencesByPriority } from '@/components/EntityWorkspace/entityTheme';
import { WorkspaceCommandPalette } from '@/components/EntityWorkspace/WorkspaceCommandPalette';
import { WorkspaceOutlineRail } from '@/components/EntityWorkspace/WorkspaceOutlineRail';
import {
  EntitySummaryCard,
  registerEntityRenderer,
  WorkspaceEntityRenderer,
} from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { useWorkspaceHost, useWorkspaceSurface } from '@/contexts/workspaceHostContext';
import { getContactDetail, createContact } from '@/services/contacts/api';
import { getAllVersions } from '@/services/general/api';
import { createSource } from '@/services/sources/api';
import { getFlowDetail } from '@/services/flows/api';
import { getProcessDetail } from '@/services/processes/api';
import { makeEntityKey, searchEntitiesQuick } from '@/services/workspace/entityCache';
import {
  getWorkspaceUiMode,
  resetWorkspaceUiModeForTests,
  setWorkspaceUiMode,
} from '@/services/workspace/workspacePreference';
import {
  getWorkspaceSnapshot,
  workspaceActions as actions,
} from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App, Button, ConfigProvider, Form, Grid, Input, theme } from 'antd';
import { useEffect, useState } from 'react';
type WorkspaceTab = import('@/services/workspace/types').WorkspaceTab;

jest.mock('antd', () => {
  const actual = jest.requireActual('antd');
  return { ...actual, Button: jest.fn((props) => <actual.Button {...props} />) };
});
jest.mock('umi', () => ({
  useIntl: () => ({
    formatMessage: ({ defaultMessage, id }: any, values: any = {}) =>
      (jest.requireActual('@/locales/en-US/component').default[id] ?? defaultMessage ?? id).replace(
        /\{(\w+)\}/g,
        (_: string, key: string) => String(values[key] ?? `{${key}}`),
      ),
  }),
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
}));
jest.mock('@/services/general/util', () => ({
  isDataUnderReview: (stateCode?: number) =>
    typeof stateCode === 'number' && stateCode >= 20 && stateCode < 100,
  removeEmptyObjects: (value: any) => value,
  convertToUTCISOString: (value: any) => value,
  formatDateTime: (date: Date) => date.toISOString(),
  getImportedId: (data: any) =>
    data?.contactDataSet?.contactInformation?.dataSetInformation?.['common:UUID'],
  isSupabaseDuplicateKeyError: () => false,
  getLangList: (value: any) =>
    value === null || value === undefined ? [] : Array.isArray(value) ? value : [value],
  jsonToList: (value: any) =>
    value === null || value === undefined ? [] : Array.isArray(value) ? value : [value],
  getLangText: (value: any, lang: string) =>
    typeof value === 'string'
      ? value
      : ((Array.isArray(value) ? value : [value]).find((item) => item?.['@xml:lang'] === lang)?.[
          '#text'
        ] ?? ''),
}));
jest.mock('@/services/general/api', () => ({ getAllVersions: jest.fn() }));
jest.mock('@/pages/Flowproperties/Components/select/form', () => ({
  __esModule: true,
  default: ({ name, label }: any) => {
    const { Form, Input } = jest.requireActual('antd');
    return (
      <Form.Item name={[...name, '@refObjectId']} label={label}>
        <Input />
      </Form.Item>
    );
  },
}));
jest.mock('@/pages/Contacts/Components/form', () => ({
  ContactForm: () => {
    const { Form, Input } = jest.requireActual('antd');
    return (
      <Form.Item
        name={['contactInformation', 'dataSetInformation', 'common:shortName', 0, '#text']}
        label='Contact name'
      >
        <Input />
      </Form.Item>
    );
  },
}));
jest.mock('@/pages/Contacts/Components/workspaceForm', () => ({
  ContactWorkspaceForm: () => {
    const { Form, Input } = jest.requireActual('antd');
    return (
      <Form.Item
        name={['contactInformation', 'dataSetInformation', 'common:shortName', 0, '#text']}
        label='Contact name'
      >
        <Input />
      </Form.Item>
    );
  },
}));
jest.mock('@/services/lifeCycleModels/api', () => ({ getLifeCycleModelDetail: jest.fn() }));
jest.mock('@/services/processes/api', () => ({ getProcessDetail: jest.fn() }));
jest.mock('@/services/flows/api', () => ({
  getFlowDetail: jest.fn(),
  getFlowProperties: jest.fn().mockResolvedValue({ data: [], success: true }),
}));
jest.mock('@/services/flowproperties/api', () => ({
  getFlowpropertyDetail: jest
    .fn()
    .mockResolvedValue({ success: true, data: { json: { flowPropertyDataSet: {} } } }),
}));
jest.mock('@/services/unitgroups/api', () => ({ getUnitGroupDetail: jest.fn() }));
jest.mock('@/services/contacts/api', () => ({
  getContactDetail: jest.fn(),
  createContact: jest.fn(),
  createContactVersion: jest.fn(),
}));
jest.mock('@/services/sources/api', () => ({
  getSourceDetail: jest.fn(),
  createSource: jest.fn(),
}));
jest.mock('@/services/workspace/entityCache', () => ({
  ...jest.requireActual('@/services/workspace/entityCache'),
  searchEntitiesQuick: jest.fn(),
}));

const version = '01.00.000';
const detail = (type: string, id: string, refs: any = {}) => ({
  success: true,
  data: { id, version, json: { [`${type}DataSet`]: refs } },
});
const open = (id: string, mode: 'edit' | 'view' = 'edit') =>
  actions.openEntity({ type: 'process', id, version, lang: 'en', mode, title: id });
const renders = new Map<string, number>();
function Editor({ tab }: { tab: WorkspaceTab }) {
  const [value, setValue] = useState('');
  useEffect(() => {
    renders.set(tab.key, (renders.get(tab.key) ?? 0) + 1);
  }, [tab.key]);
  return (
    <Input
      aria-label={`Draft ${tab.id}`}
      data-workspace-surface={useWorkspaceSurface()}
      value={value}
      onChange={(event) => setValue(event.target.value)}
    />
  );
}
function HostChild() {
  return <span>{useWorkspaceHost().mounted ? 'Hosted list' : 'Unhosted list'}</span>;
}
const shell = (dark = false) =>
  render(
    <ConfigProvider
      theme={{
        token: { motion: false },
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
      }}
    >
      <App>
        <EntityWorkspaceShell>
          <HostChild />
        </EntityWorkspaceShell>
      </App>
    </ConfigProvider>,
  );
let unregister: () => void;
beforeEach(() => {
  actions.resetWorkspace();
  renders.clear();
  jest.clearAllMocks();
  (getAllVersions as jest.Mock).mockReset().mockResolvedValue({ success: true, data: [] });
  const computedStyle = window.getComputedStyle;
  jest.spyOn(window, 'getComputedStyle').mockImplementation((element) => computedStyle(element));
  jest.spyOn(Grid, 'useBreakpoint').mockReturnValue({ lg: true });
  (getProcessDetail as jest.Mock).mockImplementation((id) =>
    Promise.resolve(detail('process', id)),
  );
  (getFlowDetail as jest.Mock).mockImplementation((id) => Promise.resolve(detail('flow', id)));
  (getContactDetail as jest.Mock).mockImplementation((id) =>
    Promise.resolve(
      detail('contact', id, {
        contactInformation: {
          dataSetInformation: { 'common:shortName': [{ '@xml:lang': 'en', '#text': id }] },
        },
      }),
    ),
  );
  (searchEntitiesQuick as jest.Mock).mockResolvedValue({ success: true, data: [] });
  unregister = registerEntityRenderer('process', 'edit', Editor);
});
afterEach(() => {
  cleanup();
  unregister();
  actions.resetWorkspace();
  window.localStorage.clear();
  resetWorkspaceUiModeForTests();
  jest.restoreAllMocks();
});

it('hosts children and preserves all editors through tab switching, minimize and restore', async () => {
  const first = open('First');
  const second = open('Second');
  shell(true);
  expect(screen.getByText('Hosted list')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: /First/ }));
  fireEvent.change(screen.getByLabelText('Draft First'), { target: { value: 'retained' } });
  fireEvent.click(screen.getByRole('tab', { name: /Second/ }));
  expect(screen.getByLabelText('Draft First')).not.toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Back to list' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Restore workspace/ }));
  fireEvent.click(screen.getByRole('tab', { name: /First/ }));
  expect(screen.getByLabelText('Draft First')).toHaveValue('retained');
  expect(screen.getByLabelText('Draft First')).toHaveAttribute('data-workspace-surface', 'tab');
  expect(renders.get(first)).toBe(1);
  expect(renders.get(second)).toBe(1);
  expect(screen.getByRole('dialog')).toHaveStyle({ zIndex: '900' });
  await waitFor(() => expect(renders.size).toBeGreaterThan(0));
});

it('offers save, discard and cancel for a dirty close and only closes after a successful save', async () => {
  const key = open('Dirty');
  actions.updateTabMeta(key, { dirty: true });
  const save = jest.fn().mockResolvedValue(true);
  actions.registerController(key, { save });
  shell();
  fireEvent.click(screen.getByRole('button', { name: 'Close tab: Dirty' }));
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: 'Close unsaved draft?' })).toBeVisible(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Close unsaved draft?' })).not.toBeInTheDocument(),
  );
  expect(getWorkspaceSnapshot().tabs).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Close tab: Dirty' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save and close' }));
  await waitFor(() => expect(getWorkspaceSnapshot().tabs).toHaveLength(0));
  expect(save).toHaveBeenCalledTimes(1);
});

it('retains a draft after a failed save and allows explicit discard', async () => {
  const key = open('Failed');
  actions.updateTabMeta(key, { dirty: true });
  actions.registerController(key, { save: jest.fn().mockResolvedValue(false) });
  shell();
  fireEvent.click(screen.getByRole('button', { name: 'Close tab: Failed' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save and close' }));
  expect(await screen.findByText('Could not save. Please retry.')).toBeVisible();
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
  await waitFor(() => expect(getWorkspaceSnapshot().tabs).toHaveLength(0));
});

it('focuses issues across tabs and selects the owning exchange and section', async () => {
  const key = open('Broken');
  const focusIssue = jest.fn();
  actions.registerController(key, {
    save: async () => true,
    focusIssue,
    getExchange: () => ({ '@dataSetInternalID': '1', meanAmount: '4' }),
  });
  const issue = {
    id: 'issue',
    entityKey: key,
    severity: 'error' as const,
    source: 'sdk' as const,
    message: 'Repair amount',
    tabName: 'exchanges',
    exchangeInternalId: '1',
  };
  actions.updateTabMeta(key, {
    issues: [issue],
    sections: [{ key: 'exchanges', label: 'Exchange section', issueCount: 1 }],
  });
  open('Other');
  shell();
  fireEvent.click(screen.getByRole('button', { name: 'Problems (1)' }));
  fireEvent.click(screen.getByRole('button', { name: /Broken · Repair amount/ }));
  expect(focusIssue).toHaveBeenCalledWith(issue);
  expect(getWorkspaceSnapshot()).toMatchObject({
    activeTabKey: key,
    peekStack: [{ kind: 'exchange', internalId: '1' }],
  });
  expect(getWorkspaceSnapshot().tabs.find((tab) => tab.key === key)?.activeSection).toBe(
    'exchanges',
  );
  expect(screen.getByRole('button', { name: /Exchange section/ })).toBeVisible();
  await waitFor(() => expect(renders.size).toBeGreaterThan(0));
});

it('returns to the previous Peek and closes Peek when promoting to a tab', async () => {
  const key = open('Process');
  actions.openPeek({
    kind: 'entity',
    type: 'flow',
    id: 'flow',
    version,
    lang: 'en',
    mode: 'view',
    entityKey: makeEntityKey('flow', 'flow', version),
    label: 'Flow peek',
  });
  actions.pushPeek({
    kind: 'entity',
    type: 'flowproperty',
    id: 'property',
    version,
    lang: 'en',
    mode: 'view',
    entityKey: makeEntityKey('flowproperty', 'property', version),
    label: 'Property peek',
  });
  shell();
  const peek = screen.getByRole('complementary', { name: 'Quick preview' });
  fireEvent.click(within(peek).getByRole('button', { name: 'Back' }));
  expect(getWorkspaceSnapshot().peekStack).toHaveLength(1);
  fireEvent.click(within(peek).getByRole('button', { name: 'Open in tab' }));
  expect(getWorkspaceSnapshot().activeTabKey).toBe(makeEntityKey('flow', 'flow', version));
  expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.entityKey)).toEqual([
    key,
    makeEntityKey('flow', 'flow', version),
  ]);
  expect(screen.queryByRole('complementary', { name: 'Quick preview' })).not.toBeInTheDocument();
  expect(getWorkspaceSnapshot().peekStack).toHaveLength(0);
  await waitFor(() => expect(getFlowDetail).toHaveBeenCalled());
});

it('opens the command palette with Ctrl/Cmd K and searches live entities', async () => {
  open('Open draft');
  shell();
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const palette = await screen.findByRole('dialog', { name: 'Command palette' });
  await waitFor(() => expect(within(palette).getByText('Open draft')).toBeVisible());
  (searchEntitiesQuick as jest.Mock).mockResolvedValue({
    success: true,
    data: [{ id: 'backend', version, name: 'Backend process' }],
  });
  fireEvent.change(within(palette).getByPlaceholderText('Search datasets by name…'), {
    target: { value: 'Backend' },
  });
  await waitFor(() => expect(within(palette).getByText('Backend process')).toBeVisible());
  fireEvent.click(within(palette).getByRole('button', { name: 'Open in tab' }));
  expect(getWorkspaceSnapshot().tabs.some((tab) => tab.id === 'backend')).toBe(true);
  await act(async () => {});
  fireEvent.keyDown(window, { key: 'K', metaKey: true });
  expect(getWorkspaceSnapshot().cmdkOpen).toBe(true);
  await act(async () => {});
});

it('preserves the reference form payload, clears it, and selects a backend reference', async () => {
  let form: import('antd').FormInstance;
  function Harness() {
    [form] = Form.useForm();
    return (
      <App>
        <Form
          form={form}
          initialValues={{
            ref: {
              '@refObjectId': 'old',
              '@type': 'contact data set',
              '@uri': '../contacts/old.xml',
              '@version': version,
              'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Old contact' }],
            },
          }}
        >
          <ReferenceChipField type='contact' name={['ref']} lang='en' />
        </Form>
      </App>
    );
  }
  render(<Harness />);
  expect(await screen.findByRole('button', { name: /Old contact/ })).toBeVisible();
  await act(async () =>
    expect((await form!.validateFields()).ref['common:shortDescription']).toEqual([
      { '@xml:lang': 'en', '#text': 'Old contact' },
    ]),
  );
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Clear' }));
  expect(form!.getFieldValue('ref')).toEqual({});
  (searchEntitiesQuick as jest.Mock).mockResolvedValue({
    success: true,
    data: [{ id: 'new', version, name: 'New contact' }],
  });
  fireEvent.click(screen.getByRole('button', { name: /Reselect/ }));
  const combo = await screen.findByRole('combobox');
  fireEvent.mouseDown(combo);
  const option = await screen.findByText(`New contact · ${version}`);
  fireEvent.click(option);
  await waitFor(() =>
    expect(form!.getFieldValue('ref')).toMatchObject({
      '@refObjectId': 'new',
      '@type': 'contact data set',
      '@uri': '../contacts/new.xml',
      '@version': version,
      'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'new' }],
    }),
  );
});

it('quick creates a contact using the service contract and selects its exact version', async () => {
  (createContact as jest.Mock).mockResolvedValue({ data: [{}], error: null });
  const onSelectReference = jest.fn();
  render(
    <App>
      <ReferenceChipField type='contact' lang='en' onSelectReference={onSelectReference} />
    </App>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Select Contact' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'New researcher' } });
  fireEvent.click(screen.getByRole('button', { name: 'Quick create' }));
  await waitFor(() =>
    expect(onSelectReference).toHaveBeenCalledWith(expect.any(String), '01.01.000'),
  );
  expect(createContact).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      contactInformation: {
        dataSetInformation: {
          'common:shortName': [{ '@xml:lang': 'en', '#text': 'New researcher' }],
          'common:name': [{ '@xml:lang': 'en', '#text': 'New researcher' }],
        },
      },
    }),
  );
});

it('keeps the current fallback summary when a previous identity resolves late', async () => {
  let resolve!: (value: any) => void;
  (getFlowDetail as jest.Mock).mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const oldKey = actions.openEntity({ type: 'flow', id: 'old', version, lang: 'en', mode: 'view' });
  const oldTab = getWorkspaceSnapshot().tabs.find((tab) => tab.key === oldKey)!;
  const { rerender } = render(
    <App>
      <WorkspaceEntityRenderer tab={oldTab} />
    </App>,
  );
  await waitFor(() => expect(resolve).toBeDefined());
  const newKey = actions.openEntity({ type: 'flow', id: 'new', version, lang: 'en', mode: 'view' });
  const newTab = getWorkspaceSnapshot().tabs.find((tab) => tab.key === newKey)!;
  rerender(
    <App>
      <WorkspaceEntityRenderer tab={newTab} />
    </App>,
  );
  await screen.findByText('new', { selector: 'strong' });
  await act(async () => resolve(detail('flow', 'old')));
  expect(screen.getByText('new', { selector: 'strong' })).toBeInTheDocument();
  expect(screen.queryByText('old', { selector: 'strong' })).not.toBeInTheDocument();
});

it('previews a backend entity before the first tab is opened', async () => {
  shell();
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  (searchEntitiesQuick as jest.Mock).mockResolvedValue({
    success: true,
    data: [{ id: 'peek-only', version, name: 'Peek only' }],
  });
  const palette = await screen.findByRole('dialog', { name: 'Command palette' });
  fireEvent.change(within(palette).getByPlaceholderText('Search datasets by name…'), {
    target: { value: 'Peek only' },
  });
  await within(palette).findByText('Peek only');
  fireEvent.click(within(palette).getByRole('button', { name: 'Quick preview' }));
  expect(getWorkspaceSnapshot().tabs).toHaveLength(0);
  expect(screen.getByRole('complementary', { name: 'Quick preview' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Back to list' }));
  fireEvent.click(screen.getByRole('button', { name: /Restore workspace/ }));
  expect(screen.getByRole('complementary', { name: 'Quick preview' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Close preview' }));
  expect(screen.queryByRole('dialog', { name: 'Entity workspace' })).not.toBeInTheDocument();
});

it('keeps a newer query after an older backend search resolves late', async () => {
  let resolveOld!: (value: any) => void;
  let resolveNew!: (value: any) => void;
  (searchEntitiesQuick as jest.Mock).mockImplementation((_type, query) =>
    query === 'old'
      ? new Promise((done) => {
          resolveOld = done;
        })
      : query === 'new'
        ? new Promise((done) => {
            resolveNew = done;
          })
        : Promise.resolve({ success: true, data: [] }),
  );
  open('Draft');
  shell();
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const palette = await screen.findByRole('dialog', { name: 'Command palette' });
  const input = within(palette).getByPlaceholderText('Search datasets by name…');
  fireEvent.change(input, { target: { value: 'old' } });
  await waitFor(() => expect(resolveOld).toBeDefined());
  fireEvent.change(input, { target: { value: 'new' } });
  await waitFor(() => expect(resolveNew).toBeDefined());
  await act(async () =>
    resolveNew({ success: true, data: [{ id: 'new', version, name: 'New result' }] }),
  );
  await act(async () =>
    resolveOld({ success: true, data: [{ id: 'old', version, name: 'Old result' }] }),
  );
  expect(within(palette).getByText('New result')).toBeInTheDocument();
  expect(within(palette).queryByText('Old result')).not.toBeInTheDocument();
});

it('saves all dirty tabs from the drafts popover and navigates the section outline', async () => {
  const first = open('First save');
  actions.updateTabMeta(first, { dirty: true });
  const saveFirst = jest.fn().mockResolvedValue(true);
  actions.registerController(first, { save: saveFirst });
  const second = open('Second save');
  actions.updateTabMeta(second, {
    dirty: true,
    sections: [{ key: 'data', label: 'Data section' }],
  });
  const saveSecond = jest.fn().mockResolvedValue(true);
  actions.registerController(second, { save: saveSecond });
  shell();
  fireEvent.click(screen.getByRole('button', { name: 'Data section' }));
  expect(getWorkspaceSnapshot().tabs[1].activeSection).toBe('data');
  fireEvent.click(screen.getByRole('button', { name: '2 unsaved drafts' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save all drafts' }));
  await waitFor(() => expect(getWorkspaceSnapshot().tabs.every((tab) => !tab.dirty)).toBe(true));
  expect(saveFirst).toHaveBeenCalledTimes(1);
  expect(saveSecond).toHaveBeenCalledTimes(1);
});

it('retains newer edits made while Save and close is pending', async () => {
  let finish!: (value: boolean) => void;
  const key = open('Concurrent edits');
  actions.updateTabMeta(key, { dirty: true });
  actions.registerController(key, {
    save: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  shell();
  fireEvent.click(screen.getByRole('button', { name: 'Close tab: Concurrent edits' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Save and close' }));
  await waitFor(() => expect(finish).toBeDefined());
  act(() => actions.updateTabMeta(key, { dirty: true }));
  await act(async () => finish(true));
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
  expect(screen.getByRole('button', { name: 'Discard changes' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
});

it('quick creates a non-English source with explicit canonical-language text', async () => {
  (createSource as jest.Mock).mockResolvedValue({ data: [{}], error: null });
  const onSelectReference = jest.fn();
  render(
    <App>
      <ReferenceChipField type='source' lang='zh' onSelectReference={onSelectReference} />
    </App>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Select Source' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: '来源' } });
  expect(screen.getByRole('button', { name: 'Quick create' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Name (English)'), { target: { value: 'Source' } });
  fireEvent.click(screen.getByRole('button', { name: 'Quick create' }));
  await waitFor(() => expect(onSelectReference).toHaveBeenCalled());
  expect(createSource).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      sourceInformation: {
        dataSetInformation: {
          'common:shortName': [
            { '@xml:lang': 'zh', '#text': '来源' },
            { '@xml:lang': 'en', '#text': 'Source' },
          ],
        },
      },
    }),
  );
});

it('keeps the header compact, scrolls active tabs into view, and puts notices inside drafts', async () => {
  const scrollIntoView = jest.fn();
  const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  });
  try {
    const onlyKey = open('Only draft');
    const { container } = shell();
    expect(container.querySelector('header')).toHaveStyle({
      flexWrap: 'nowrap',
      height: '48px',
      padding: '0 12px',
    });
    expect(container.querySelector('header')).toContainElement(
      screen.getByRole('button', { name: 'Save' }),
    );
    expect(container.querySelector('.ant-breadcrumb')).toBeNull();
    expect(screen.queryByText(/Each dataset is saved separately/)).not.toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
    const tabPill = screen.getByRole('tab', { name: /Only draft/ }).parentElement!;
    expect(scrollIntoView.mock.contexts[0]).toBe(tabPill);
    expect(tabPill).toHaveClass('tabPill');
    expect(tabPill).toContainElement(screen.getByRole('button', { name: 'Close tab: Only draft' }));
    act(() => open('Peer draft'));
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    expect(container.querySelector('.ant-breadcrumb')).toBeNull();
    act(() => {
      actions.openEntity({
        type: 'flow',
        id: 'drill-child',
        version,
        lang: 'en',
        mode: 'edit',
        title: 'Next draft',
        fromTabKey: onlyKey,
      });
    });
    const breadcrumb = container.querySelector('.ant-breadcrumb')!;
    expect(breadcrumb).toBeVisible();
    expect(breadcrumb.querySelector('.ant-btn-link')).toBeNull();
    expect(
      within(breadcrumb as HTMLElement).getByRole('button', { name: 'Only draft' }),
    ).toBeVisible();
    const current = within(breadcrumb as HTMLElement)
      .getByText('Next draft')
      .closest('[aria-current="page"]');
    expect(current).toBeInTheDocument();
    expect(current?.closest('button')).toBeNull();
    const backButton = screen
      .getAllByRole('button', { name: /^Only draft$/ })
      .find((button) => !breadcrumb.contains(button))!;
    expect(backButton).toBeDefined();
    expect(breadcrumb.parentElement).toContainElement(backButton);
    expect(backButton.textContent).toBe('');
    expect(screen.getByRole('button', { name: 'Close tab: Next draft' })).toHaveStyle({
      width: '22px',
      minWidth: '22px',
      flexShrink: '0',
    });
    fireEvent.click(backButton);
    expect(getWorkspaceSnapshot().activeTabKey).toBe(onlyKey);
    expect(container.querySelector('.ant-breadcrumb')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '0 unsaved drafts' }));
    await waitFor(() => expect(screen.getByText(/Each dataset is saved separately/)).toBeVisible());
    expect(screen.getByText(/Drafts are kept in this page’s memory/)).toBeVisible();
  } finally {
    if (original) Object.defineProperty(Element.prototype, 'scrollIntoView', original);
    else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  }
});

it('renders the section rail without a dependency tree switcher and supports collapsing into a mini rail', () => {
  const key = open('Outline process');
  actions.updateTabMeta(key, {
    sections: [
      { key: 'processInformation', label: 'Process information' },
      { key: 'data', label: 'Data section' },
    ],
  });
  shell();
  expect(screen.getByText('Sections')).toBeVisible();
  expect(screen.queryByRole('radio', { name: 'Dependency tree' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Data section' })).toBeVisible();
  expect(getProcessDetail).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Data section' }));
  expect(getWorkspaceSnapshot().tabs[0].activeSection).toBe('data');

  fireEvent.click(screen.getByRole('button', { name: 'Collapse sections' }));
  expect(screen.getByRole('button', { name: 'Expand sections' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  expect(screen.queryByText('Data section')).not.toBeInTheDocument();
  const miniDataBtn = screen.getByRole('button', { name: 'Data section' });
  expect(miniDataBtn).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Process information' }));
  expect(getWorkspaceSnapshot().tabs[0].activeSection).toBe('processInformation');

  fireEvent.click(screen.getByRole('button', { name: 'Expand sections' }));
  expect(screen.getByText('Data section')).toBeVisible();
});

it('shows tab overflow scroll buttons and dropdown switcher when tabs exceed the header width', async () => {
  const firstKey = open('Alpha process');
  const secondKey = open('Beta process');
  open('Gamma process');
  const { container } = shell();
  const tabList = screen.getByRole('tablist', { name: 'Entity workspace' });
  expect(tabList).toHaveClass('tabList');
  expect(screen.queryByRole('button', { name: 'All open tabs' })).not.toBeInTheDocument();

  Object.defineProperty(tabList, 'clientWidth', { configurable: true, value: 220 });
  Object.defineProperty(tabList, 'scrollWidth', { configurable: true, value: 640 });
  Object.defineProperty(tabList, 'scrollLeft', { configurable: true, writable: true, value: 0 });
  fireEvent.scroll(tabList);

  expect(tabList).toHaveClass('tabListFadeRight');
  expect(screen.getByRole('button', { name: 'Scroll tabs left' })).toBeDisabled();
  const rightBtn = screen.getByRole('button', { name: 'Scroll tabs right' });
  expect(rightBtn).toBeEnabled();
  fireEvent.click(rightBtn);
  expect(tabList.scrollLeft).toBe(180);

  fireEvent.click(screen.getByRole('button', { name: 'All open tabs' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: /Beta process/ }));
  expect(getWorkspaceSnapshot().activeTabKey).toBe(secondKey);
  expect(container.querySelector('.ant-breadcrumb')).toBeNull();
  expect(firstKey).not.toBe(secondKey);
});

it('loads full Peek details only on demand and collapses a different entity back to summary', async () => {
  const FullDetails = ({ tab, surface }: any) => (
    <span data-workspace-surface={useWorkspaceSurface()}>
      Full details {tab.id} {surface}
    </span>
  );
  const stop = registerEntityRenderer('flow', 'view', FullDetails);
  try {
    open('Summary process');
    actions.openEntityFromSurface('tab', {
      type: 'flow',
      id: 'first',
      version,
      lang: 'en',
      mode: 'view',
    });
    shell();
    const peek = screen.getByRole('complementary', { name: 'Quick preview' });
    expect(await within(peek).findByText('first', { selector: 'strong' })).toBeVisible();
    expect(within(peek).queryByText('Full details first peek')).not.toBeInTheDocument();
    fireEvent.click(within(peek).getByRole('button', { name: 'Show full details' }));
    expect(within(peek).getByText('Full details first peek')).toBeVisible();
    expect(within(peek).getByText('Full details first peek')).toHaveAttribute(
      'data-workspace-surface',
      'peek',
    );
    fireEvent.click(within(peek).getByRole('button', { name: 'Hide full details' }));
    expect(within(peek).queryByText('Full details first peek')).not.toBeInTheDocument();
    fireEvent.click(within(peek).getByRole('button', { name: 'Show full details' }));
    act(() =>
      actions.openEntityFromSurface('peek', {
        type: 'flow',
        id: 'second',
        version,
        lang: 'en',
        mode: 'view',
      }),
    );
    expect(within(peek).getByRole('button', { name: 'Show full details' })).toBeVisible();
    expect(within(peek).queryByText('Full details second peek')).not.toBeInTheDocument();
    expect(await within(peek).findByText('second', { selector: 'strong' })).toBeVisible();
  } finally {
    await act(async () => stop());
  }
});

it('keeps existing references previewable when disabled and guards the mutation menu', async () => {
  render(
    <App>
      <ReferenceChipField
        type='contact'
        lang='en'
        disabled
        canEdit={false}
        value={{
          '@refObjectId': 'old',
          '@version': version,
          'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Old contact' }],
        }}
      />
    </App>,
  );
  expect(screen.getByRole('button', { name: /Old contact/ })).toBeEnabled();
  expect(screen.getByRole('button', { name: /Reselect/ })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
  expect(await screen.findByRole('menuitem', { name: 'Edit' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(screen.getByRole('menuitem', { name: 'Update reference' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(screen.getByRole('menuitem', { name: 'Clear' })).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(screen.getByRole('menuitem', { name: /Open in tab/ }));
  expect(getWorkspaceSnapshot().tabs[0]).toMatchObject({
    type: 'contact',
    id: 'old',
    mode: 'view',
  });
  await act(async () => {});
});

it('opens selection from an empty primary chip', async () => {
  render(
    <App>
      <ReferenceChipField type='contact' lang='en' />
    </App>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Select Contact' }));
  await waitFor(() => expect(screen.getByRole('combobox')).toBeVisible());
});

it('stably prioritizes modeling references without changing the source array', () => {
  const references = [
    { type: 'contact' as const, id: 'owner' },
    { type: 'flow' as const, id: 'input' },
    { type: 'source' as const, id: 'citation' },
    { type: 'process' as const, id: 'upstream' },
    { type: 'unitgroup' as const, id: 'mass' },
    { type: 'flowproperty' as const, id: 'density' },
    { type: 'flow' as const, id: 'output' },
  ];
  const original = [...references];
  expect(sortReferencesByPriority(references).map((ref) => ref.id)).toEqual([
    'input',
    'output',
    'density',
    'mass',
    'upstream',
    'citation',
    'owner',
  ]);
  expect(references).toEqual(original);
});

it('orders summary rows by modeling priority and hides unused action wrappers', async () => {
  const types = ['contact', 'source', 'process', 'unitgroup', 'flowproperty', 'flow'] as const;
  const referenceTypes = {
    contact: 'contact',
    source: 'source',
    process: 'process',
    unitgroup: 'unit group',
    flowproperty: 'flow property',
    flow: 'flow',
  };
  (getProcessDetail as jest.Mock).mockResolvedValue(
    detail('process', 'priority-root', {
      references: types.map((type) => ({
        '@refObjectId': `${type}-ref`,
        '@version': version,
        '@type': `${referenceTypes[type]} data set`,
        'common:shortDescription': [{ '@xml:lang': 'en', '#text': `${type} reference` }],
      })),
    }),
  );
  const key = open('priority-root');
  const tab = getWorkspaceSnapshot().tabs.find((item) => item.key === key)!;
  render(
    <App>
      <section aria-label='Priority summary'>
        <EntitySummaryCard entity={tab} />
      </section>
    </App>,
  );
  const expected = ['flow', 'flowproperty', 'unitgroup', 'process', 'source', 'contact'];
  const summary = screen.getByRole('region', { name: 'Priority summary' });
  await waitFor(() => expect(within(summary).getAllByRole('button')).toHaveLength(expected.length));
  expect(
    within(summary)
      .getAllByRole('button')
      .map((button) => within(button).getByText(/ reference$/).textContent),
  ).toEqual(expected.map((type) => `${type} reference`));
  expect(summary.querySelector('.ant-space-horizontal')).toBeNull();
});

it('renders one compact type marker per command palette row', async () => {
  open('Single marker');
  actions.setCmdkOpen(true);
  render(
    <App>
      <WorkspaceCommandPalette />
    </App>,
  );
  const palette = await screen.findByRole('dialog', { name: 'Command palette' });
  const row = within(palette).getByText('Single marker').closest('.paletteRow')!;
  const badge = within(row as HTMLElement).getByText('Process');
  expect(badge).toHaveStyle({ padding: '0 6px' });
  expect(badge.querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);
  expect(row.querySelectorAll(':scope > [aria-hidden="true"]')).toHaveLength(0);
  expect(within(row as HTMLElement).getByRole('button', { name: 'Quick preview' })).toBeEnabled();
  await waitFor(() => expect(searchEntitiesQuick).toHaveBeenCalled());
});

it('shows reference validation once beneath a chip with a required label', () => {
  render(
    <App>
      <ReferenceChipField
        type='contact'
        lang='en'
        label='Responsible contact'
        showRequiredLabel
        rules={[{ required: true }]}
        value={{
          '@refObjectId': 'invalid-contact',
          '@version': version,
          'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Invalid contact' }],
        }}
        errRef={{ id: 'invalid-contact', version, ruleVerification: false, nonExistent: false }}
      />
    </App>,
  );
  expect(screen.getByText('Responsible contact')).toBeVisible();
  expect(screen.getAllByText('Data validation failed')).toHaveLength(1);
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(screen.getByRole('alert')).toHaveTextContent('Data validation failed');
  const chip = screen.getByRole('button', { name: /Invalid contact/ });
  expect(chip.closest('[data-workspace-error]')).toHaveAttribute('data-workspace-error', 'true');
  expect(chip.querySelector('[data-icon="exclamation-circle"]')).toBeInTheDocument();
  expect(chip.children).toHaveLength(1);
});

it.each([
  ['en-US', 'Select Contact', 'Select Source'],
  ['zh-CN', '选择联系人', '选择来源'],
])('localizes empty reference button names in %s', (locale, contactLabel, sourceLabel) => {
  const messages =
    locale === 'zh-CN'
      ? jest.requireActual('@/locales/zh-CN/component').default
      : jest.requireActual('@/locales/en-US/component').default;
  jest.spyOn(jest.requireMock('umi'), 'useIntl').mockReturnValue({
    formatMessage: ({ id, defaultMessage }: any, values: any = {}) =>
      (messages[id] ?? defaultMessage).replace(
        /\{(\w+)\}/g,
        (_: string, key: string) => values[key],
      ),
  });
  render(
    <App>
      <ReferenceChipField type='contact' lang='en' />
      <ReferenceChipField type='source' lang='en' />
    </App>,
  );
  expect(screen.getByRole('button', { name: contactLabel })).toBeVisible();
  expect(screen.getByRole('button', { name: sourceLabel })).toBeVisible();
});

it('resizes the sidebar within bounds and cleans up dragging on release and unmount', () => {
  const key = open('Resizable sidebar');
  const tab = getWorkspaceSnapshot().tabs.find((item) => item.key === key)!;
  const add = jest.spyOn(window, 'addEventListener');
  const remove = jest.spyOn(window, 'removeEventListener');
  const { container, rerender, unmount } = render(<WorkspaceOutlineRail tab={tab} />);
  const separator = screen.getByRole('separator', { name: 'Resize sidebar' });
  const rail = container.querySelector('aside')!;
  const pointer = (target: Element | Window, type: string, clientX: number, pointerId = 1) => {
    const event = new Event(type, { bubbles: true });
    Object.assign(event, { button: 0, clientX, pointerId });
    fireEvent(target, event);
  };
  expect(rail).toHaveStyle({ width: '240px' });
  expect(separator).toHaveAttribute('aria-orientation', 'vertical');
  pointer(separator, 'pointerdown', 240);
  pointer(window, 'pointermove', 900, 2);
  expect(rail).toHaveStyle({ width: '240px' });
  pointer(window, 'pointermove', 900);
  expect(rail).toHaveStyle({ width: '400px' });
  pointer(window, 'pointermove', 0);
  expect(rail).toHaveStyle({ width: '210px' });
  pointer(window, 'pointermove', 300);
  expect(rail).toHaveStyle({ width: '300px' });
  pointer(window, 'pointerup', 300);
  pointer(window, 'pointermove', 350);
  expect(rail).toHaveStyle({ width: '300px' });
  fireEvent.keyDown(separator, { key: 'ArrowRight' });
  expect(separator).toHaveAttribute('aria-valuenow', '310');
  fireEvent.keyDown(separator, { key: 'Home' });
  expect(rail).toHaveStyle({ width: '210px' });
  fireEvent.keyDown(separator, { key: 'End' });
  expect(rail).toHaveStyle({ width: '400px' });
  pointer(separator, 'pointerdown', 400);
  expect(separator).toHaveFocus();
  pointer(window, 'pointercancel', 400);
  pointer(window, 'pointermove', 300);
  expect(rail).toHaveStyle({ width: '400px' });
  pointer(separator, 'pointerdown', 400);
  jest.mocked(Grid.useBreakpoint).mockReturnValue({ lg: false });
  rerender(<WorkspaceOutlineRail tab={tab} />);
  expect(rail).toHaveStyle({ width: '48px' });
  expect(screen.queryByRole('separator')).not.toBeInTheDocument();
  jest.mocked(Grid.useBreakpoint).mockReturnValue({ lg: true });
  rerender(<WorkspaceOutlineRail tab={tab} />);
  pointer(window, 'pointermove', 300);
  expect(rail).toHaveStyle({ width: '400px' });
  pointer(screen.getByRole('separator', { name: 'Resize sidebar' }), 'pointerdown', 400);
  unmount();
  for (const [event, listener] of add.mock.calls.filter(([event]) => event.startsWith('pointer'))) {
    expect(remove).toHaveBeenCalledWith(event, listener);
  }
});

it('shows the form mode switch only on edit tabs and shares its selection with the outline', async () => {
  const edit = open('Editable');
  const view = open('Read only', 'view');
  shell();
  await act(async () => {});
  expect(screen.queryByRole('radio', { name: 'Compact' })).not.toBeInTheDocument();
  act(() => actions.setActiveTab(edit));
  const compact = screen.getByRole('radio', { name: 'Compact' });
  expect(compact).toBeChecked();
  fireEvent.click(screen.getByRole('radio', { name: 'Pro' }));
  expect(getWorkspaceSnapshot().formMode).toBe('pro');
  expect(window.localStorage.getItem('tiangong.workspace.formMode')).toBe('pro');
  fireEvent.click(compact);
  expect(getWorkspaceSnapshot().formMode).toBe('compact');
  await act(async () => actions.setActiveTab(view));
  expect(screen.queryByRole('radio', { name: 'Pro' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Switch to Pro' })).not.toBeInTheDocument();
});

it('filters advanced outline sections in compact edit mode, keeps issues and offers Pro', async () => {
  const key = open('Sections');
  actions.updateTabMeta(key, {
    sections: [
      { key: 'data', label: 'Essential section' },
      { key: 'validation', label: 'Advanced section', advanced: true },
      { key: 'compliance', label: 'Section with issues', advanced: true, issueCount: 2 },
    ],
  });
  shell();
  expect(screen.getByRole('button', { name: 'Essential section' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Advanced section' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Section with issues/ })).toBeVisible();
  expect(screen.getByText(/Compact mode shows essential fields/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Switch to Pro' }));
  expect(screen.getByRole('button', { name: 'Advanced section' })).toBeVisible();
  expect(screen.queryByText(/Compact mode shows essential fields/)).not.toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Pro' })).toBeChecked();
  await act(async () => {
    actions.setFormMode('compact');
    actions.updateTabMeta(key, { mode: 'view' });
  });
  expect(screen.getByRole('button', { name: 'Advanced section' })).toBeVisible();
  expect(screen.queryByText(/Compact mode shows essential fields/)).not.toBeInTheDocument();
});

it('keeps optional child inputs mounted and retains their value without phantom changes', () => {
  const mount = jest.fn();
  const unmount = jest.fn();
  const onValuesChange = jest.fn();
  function OptionalInput() {
    useEffect(() => {
      mount();
      return unmount;
    }, []);
    return (
      <Form.Item name='optional'>
        <Input aria-label='Optional input' />
      </Form.Item>
    );
  }
  const { container } = render(
    <Form onValuesChange={onValuesChange}>
      <WorkspaceOptional active>
        <OptionalInput />
      </WorkspaceOptional>
    </Form>,
  );
  const input = screen.getByLabelText('Optional input');
  const wrapper = container.querySelector('[data-workspace-optional]')!;
  expect(input).not.toBeVisible();
  expect(wrapper).toHaveAttribute('aria-hidden', 'true');
  expect(wrapper).toHaveAttribute('data-workspace-optional-hidden', 'true');
  act(() => actions.setFormMode('pro'));
  expect(input).toBeVisible();
  expect(wrapper).not.toHaveAttribute('aria-hidden');
  fireEvent.change(input, { target: { value: 'Retained optional text' } });
  expect(onValuesChange).toHaveBeenCalledTimes(1);
  for (const mode of ['compact', 'pro', 'compact', 'pro'] as const) {
    act(() => actions.setFormMode(mode));
    expect(screen.getByLabelText('Optional input')).toBe(input);
    expect(input).toHaveValue('Retained optional text');
    expect(container.querySelector('[data-workspace-optional]')).toBe(wrapper);
  }
  expect(mount).toHaveBeenCalledTimes(1);
  expect(unmount).not.toHaveBeenCalled();
  expect(onValuesChange).toHaveBeenCalledTimes(1);
});

it('leaves optional content visible and unwrapped outside the workspace', () => {
  const { container } = render(
    <WorkspaceOptional active={false}>
      <Input aria-label='Standalone' />
    </WorkspaceOptional>,
  );
  expect(screen.getByLabelText('Standalone')).toBeVisible();
  expect(container.querySelector('[data-workspace-optional]')).toBeNull();
  act(() => actions.setFormMode('pro'));
  act(() => actions.setFormMode('compact'));
  expect(screen.getByLabelText('Standalone')).toBeVisible();
});

it('shows authoring controls and compact outline filtering for create tabs', async () => {
  const key = actions.openCreateDraft({
    type: 'process',
    lang: 'en',
    actionType: 'create',
    title: 'New process',
  });
  const save = jest.fn().mockResolvedValue(false);
  actions.registerController(key, { save });
  actions.updateTabMeta(key, {
    sections: [
      { key: 'data', label: 'Create essentials' },
      { key: 'advanced', label: 'Create advanced', advanced: true },
    ],
  });
  const stop = registerEntityRenderer('process', 'create', Editor);
  try {
    shell();
    expect(screen.getByRole('radio', { name: 'Compact' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Create essentials' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Create advanced' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Pro' }));
    expect(screen.getByRole('button', { name: 'Create advanced' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  } finally {
    await act(async () => stop());
  }
});

it.each(['create', 'copy', 'createVersion'] as const)(
  'initializes an embedded contact %s as clean, tracks actual edits, invokes reload and closes on save',
  async (actionType) => {
    const onCreated = jest.fn().mockResolvedValue(undefined);
    const key = actions.openCreateDraft({
      type: 'contact',
      lang: 'en',
      actionType,
      title: 'Create contact',
      sourceId: actionType === 'create' ? undefined : 'original',
      sourceVersion: version,
      newVersion: actionType === 'createVersion' ? '01.00.001' : undefined,
      onCreated,
    });
    const tab = getWorkspaceSnapshot().tabs.find((item) => item.key === key)!;
    const { container, rerender } = render(
      <App>
        <ContactCreateWorkspace tab={tab} surface='tab' />
      </App>,
    );
    await waitFor(() => expect(actions.getController(key)).toBeDefined());
    await waitFor(() => expect(screen.getByLabelText('Contact name')).toBeEnabled());
    await waitFor(() =>
      expect(screen.getByLabelText('Contact name')).toHaveValue(
        actionType === 'create' ? '' : 'original',
      ),
    );
    expect(getWorkspaceSnapshot().tabs.find((item) => item.key === key)?.dirty).toBe(false);
    expect(container.querySelector('.ant-drawer')).toBeNull();
    fireEvent.change(screen.getByLabelText('Contact name'), {
      target: { value: 'Edited contact' },
    });
    await waitFor(() =>
      expect(getWorkspaceSnapshot().tabs.find((item) => item.key === key)?.dirty).toBe(true),
    );
    const { createContactVersion } = jest.requireMock('@/services/contacts/api');
    (createContact as jest.Mock).mockResolvedValue({ data: [{}] });
    createContactVersion.mockResolvedValue({ data: [{}] });
    let saved: boolean | undefined;
    await act(async () => {
      saved = await actions.saveTab(key);
    });
    expect(saved).toBe(true);
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(getWorkspaceSnapshot().tabs.some((item) => item.key === key)).toBe(false);
    expect(actions.getCreateCallbacks(key)).toBeUndefined();
    rerender(<App />);
  },
);

describe.each(['flowProperty', 'unit'] as const)('%s Peek inspector', (kind) => {
  beforeAll(() => {
    registerPeekInspectors({
      flowProperty: WorkspaceFlowPropertyInspector,
      unit: WorkspaceUnitInspector,
    });
  });

  afterAll(() => {
    registerPeekInspectors({ flowProperty: undefined, unit: undefined });
  });

  const setup = (mode: 'view' | 'edit' | 'create') => {
    const key = actions.openCreateDraft({
      type: kind === 'unit' ? 'unitgroup' : 'flow',
      lang: 'en',
      actionType: 'create',
      title: 'Parent draft',
    });
    const data = {
      '@dataSetInternalID': '7',
      name: 'm2',
      meanValue: '2',
      minimumValue: '0',
      maximumValue: '8',
      quantitativeReference: true,
      generalComment: [{ '@xml:lang': 'en', '#text': 'Row comment' }],
      referenceToFlowPropertyDataSet: { '@refObjectId': 'property-ref', '@version': version },
    };
    const add = jest.fn();
    const update = jest.fn();
    let sdkHighlights: any[] = [];
    actions.registerController(key, {
      save: async () => false,
      getFlowProperty: () => data,
      getUnit: () => data,
      addFlowProperty: add,
      addUnit: add,
      updateFlowProperty: update,
      updateUnit: update,
      getFlowContext: () => ({ lang: 'en', sdkHighlights }),
      getUnitGroupContext: () => ({ lang: 'en', sdkHighlights }),
    });
    actions.openPeek(
      kind === 'flowProperty'
        ? {
            kind,
            flowTabKey: key,
            internalId: mode === 'create' ? undefined : '7',
            mode,
            label: 'Property row',
          }
        : {
            kind,
            unitGroupTabKey: key,
            internalId: mode === 'create' ? undefined : '7',
            mode,
            label: 'Unit row',
          },
    );
    const rendered = render(
      <App>
        <WorkspacePeekPanel />
      </App>,
    );
    return {
      ...rendered,
      key,
      data,
      add,
      update,
      setHighlights: (next: any[]) => {
        sdkHighlights = next;
        act(() => actions.updateTabMeta(key, { checking: false }));
      },
    };
  };

  it('shows row values in view mode without a Drawer', async () => {
    const { container } = setup('view');
    expect(await screen.findByText('2')).toBeVisible();
    expect(screen.getByText('Row comment')).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Save$/ })).not.toBeInTheDocument();
    expect(container.querySelector('.ant-drawer')).toBeNull();
    expect(screen.getByText(kind === 'flowProperty' ? '0' : 'm²')).toBeVisible();
    expect(screen.queryAllByRole('button', { name: 'Open in tab' })).toHaveLength(
      kind === 'flowProperty' ? 1 : 0,
    );
    if (kind === 'flowProperty')
      fireEvent.click(screen.getByRole('button', { name: 'Quick preview' }));
    expect(getWorkspaceSnapshot().peekStack).toHaveLength(kind === 'flowProperty' ? 2 : 1);
    await act(async () => {});
  });

  it.each(['edit', 'create'] as const)(
    'saves %s through the parent controller and retains optional values across Compact/Pro',
    async (mode) => {
      const { container, add, update } = setup(mode);
      const meanLabel = kind === 'unit' ? 'Mean value (of unit)' : 'Mean value (of flow property)';
      fireEvent.change(await screen.findByLabelText(meanLabel), { target: { value: '4' } });
      const optional = container.querySelector('[data-workspace-optional]')!;
      expect(optional).not.toBeVisible();
      act(() => actions.setFormMode('pro'));
      expect(optional).toBeVisible();
      const editedLabel = kind === 'flowProperty' ? 'Minimum value' : 'Name of unit';
      const editedValue = kind === 'flowProperty' ? '1' : 'kg';
      fireEvent.change(screen.getByLabelText(editedLabel), { target: { value: editedValue } });
      act(() => actions.setFormMode('compact'));
      act(() => actions.setFormMode('pro'));
      expect(screen.getByLabelText(meanLabel)).toHaveValue('4');
      expect(screen.getByLabelText(editedLabel)).toHaveValue(editedValue);
      expect(container.querySelector('.ant-drawer')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));
      const callback = mode === 'create' ? add : update;
      await waitFor(() => expect(callback).toHaveBeenCalledTimes(1));
      const payload = mode === 'create' ? callback.mock.calls[0][0] : callback.mock.calls[0][1];
      expect(payload.meanValue).toBe('4');
      const expectedPayload = expect.objectContaining({ meanValue: '4' });
      expect(callback.mock.calls[0]).toEqual(
        mode === 'create' ? [expectedPayload] : ['7', expectedPayload],
      );
      expect(payload.generalComment?.[0]?.['#text']).toBe(
        mode === 'edit' ? 'Row comment' : undefined,
      );
      expect(getWorkspaceSnapshot().peekStack).toHaveLength(0);
    },
  );

  it('synchronizes SDK errors, removes stale messages and cancels without mutating the draft', async () => {
    const { setHighlights, add, update } = setup('edit');
    await screen.findByRole('button', { name: /^Cancel$/ });
    setHighlights([
      {
        key: 'mean',
        fieldPath: `${kind}[#7].meanValue`,
        formName: ['meanValue'],
        suggestedFix: 'Check and fix this field',
      },
    ]);
    await waitFor(() => expect(screen.getByText('Check and fix this field')).toBeVisible());
    setHighlights([]);
    await waitFor(() =>
      expect(screen.queryByText('Check and fix this field')).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/ }));
    expect(add).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(getWorkspaceSnapshot().peekStack).toHaveLength(0);
  });
});

it.each([false, true])(
  'routes hosted Create with disableWorkspace=%s to the requested surface',
  async (disableWorkspace) => {
    const actionRef = { current: { reload: jest.fn() } } as any;
    render(
      <App>
        <WorkspaceHostProvider>
          <ContactCreate lang='en' actionRef={actionRef} disableWorkspace={disableWorkspace} />
        </WorkspaceHostProvider>
      </App>,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Create$/ }));
    await waitFor(() => expect(getWorkspaceSnapshot().tabs).toHaveLength(disableWorkspace ? 0 : 1));
    expect(document.querySelectorAll('.ant-drawer')).toHaveLength(disableWorkspace ? 1 : 0);
    await act(async () => {});
  },
);

describe('workspace version switcher', () => {
  const versionRows = [
    { version: '01.00.002', stateCode: 20, modifiedAt: '2026-12-01T12:00:00Z' },
    { version, stateCode: 0 },
    { version: '01.00.010', stateCode: 100 },
    { version: '01.00.003', stateCode: 200 },
  ];
  const showSwitcher = (overrides: Partial<WorkspaceTab> = {}) => {
    const key = open('versioned-process');
    const tab = { ...getWorkspaceSnapshot().tabs.find((item) => item.key === key)!, ...overrides };
    const rendered = render(
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <WorkspaceVersionSwitcher tab={tab} />
        </App>
      </ConfigProvider>,
    );
    return { ...rendered, tab };
  };
  const clickTrigger = () => fireEvent.click(screen.getByRole('button', { name: `v${version}` }));

  it('loads lazily from the shell header and creates a draft above the highest version', async () => {
    (getAllVersions as jest.Mock).mockResolvedValue({ success: true, data: versionRows });
    const key = open('versioned-process');
    shell();
    const versionTrigger = screen.getByRole('button', { name: `v${version}` });
    expect(versionTrigger).toBeVisible();
    expect(versionTrigger.closest('.tabStrip')).not.toBeNull();
    expect(getAllVersions).not.toHaveBeenCalled();
    clickTrigger();
    await screen.findByText('Current');
    expect(
      within(screen.getByRole('dialog', { name: 'Entity workspace' })).getByText('Current'),
    ).toBeInTheDocument();
    expect(getAllVersions).toHaveBeenCalledWith(
      'state_code, team_id',
      'processes',
      'versioned-process',
      { pageSize: 50, current: 1 },
      { version: 'descend' },
      'en',
      'my',
    );
    expect(screen.getByRole('button', { name: /01\.00\.000 Current Draft/ })).toBeDisabled();
    await waitFor(() => expect(screen.getByText('Under review')).toBeVisible());
    expect(screen.getByText('Published')).toBeVisible();
    expect(screen.getByText('Business / team')).toBeVisible();
    const rows = screen
      .getAllByRole('button')
      .filter((button) => /^01\./.test(button.textContent ?? ''));
    expect(rows.map((button) => button.textContent?.slice(0, 9))).toEqual([
      '01.00.010',
      '01.00.003',
      '01.00.002',
      version,
    ]);
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: /Create new version/ })),
    );
    const draft = getWorkspaceSnapshot().tabs.find((tab) => tab.mode === 'create')!;
    expect(draft).toMatchObject({
      type: 'process',
      title: 'versioned-process',
      lang: 'en',
      createConfig: {
        actionType: 'createVersion',
        sourceId: 'versioned-process',
        sourceVersion: version,
        newVersion: '01.00.011',
      },
    });
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.entityKey)).toEqual([
      key,
      draft.key,
    ]);
    expect(screen.queryByRole('button', { name: `v${version}` })).not.toBeInTheDocument();
  });

  it.each([
    ['edit', 0, 'edit'],
    ['edit', 20, 'view'],
    ['edit', 50, 'view'],
    ['view', 100, 'view'],
  ] as const)('switches a %s tab to state %s in %s mode', async (mode, stateCode, expectedMode) => {
    (getAllVersions as jest.Mock).mockResolvedValue({
      success: true,
      data: [{ version: '01.00.001', stateCode }],
    });
    const { tab } = showSwitcher({ mode, dataSource: 'te' });
    clickTrigger();
    fireEvent.click(await screen.findByRole('button', { name: /01\.00\.001/ }));
    const snapshot = getWorkspaceSnapshot();
    expect(snapshot.tabs.find((item) => item.key === snapshot.activeTabKey)).toMatchObject({
      id: tab.id,
      type: tab.type,
      version: '01.00.001',
      lang: tab.lang,
      mode: expectedMode,
      dataSource: 'te',
    });
    expect(snapshot.breadcrumb[0].entityKey).toBe(tab.key);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /01\.00\.001/ })).not.toBeInTheDocument(),
    );
  });

  it.each([
    ['process', 'processes'],
    ['flow', 'flows'],
    ['flowproperty', 'flowproperties'],
    ['unitgroup', 'unitgroups'],
    ['contact', 'contacts'],
    ['source', 'sources'],
  ] as const)(
    'loads the %s table with the supplied scope and language',
    async (type, tableName) => {
      showSwitcher({ type, dataSource: 'co', lang: 'de', canEdit: false });
      clickTrigger();
      await screen.findByText('No versions found.');
      expect(getAllVersions).toHaveBeenCalledWith(
        'state_code, team_id',
        tableName,
        'versioned-process',
        { pageSize: 50, current: 1 },
        { version: 'descend' },
        'de',
        'co',
      );
      expect(screen.queryByRole('button', { name: /Create new version/ })).not.toBeInTheDocument();
    },
  );

  it('falls back to published versions only when the source is unset', async () => {
    (getAllVersions as jest.Mock)
      .mockResolvedValueOnce({ success: false, data: [] })
      .mockResolvedValueOnce({ success: true, data: versionRows });
    showSwitcher();
    clickTrigger();
    await screen.findByText('Current');
    expect((getAllVersions as jest.Mock).mock.calls.map((call) => call[6])).toEqual(['my', 'tg']);
  });

  it('disables creation while loading, reports failures and retries the explicit source', async () => {
    let resolve!: (value: any) => void;
    (getAllVersions as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    showSwitcher({ dataSource: 'my', canEdit: false });
    clickTrigger();
    expect(screen.getByRole('button', { name: /Create new version/ })).toBeDisabled();
    await act(async () => resolve({ success: false, data: [] }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load versions.');
    expect(getAllVersions).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Create new version/ })).toBeDisabled();
    (getAllVersions as jest.Mock).mockResolvedValue({ success: true, data: versionRows });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByText('Current');
    expect(screen.getByRole('button', { name: /Create new version/ })).toBeEnabled();
  });

  it('handles rejected requests without enabling creation', async () => {
    (getAllVersions as jest.Mock).mockRejectedValue(new Error('offline'));
    showSwitcher();
    clickTrigger();
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: /Create new version/ })).toBeDisabled();
  });

  it('ignores a late response after the active tab changes', async () => {
    let resolve!: (value: any) => void;
    (getAllVersions as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    open('first-process');
    shell();
    clickTrigger();
    act(() => open('second-process'));
    await act(async () => resolve({ success: true, data: versionRows }));
    expect(screen.queryByText('Current')).not.toBeInTheDocument();
    expect(getAllVersions).toHaveBeenCalledTimes(1);
    (getAllVersions as jest.Mock).mockResolvedValue({
      success: true,
      data: [{ version: '02.00.000', stateCode: 100 }],
    });
    clickTrigger();
    await waitFor(() => expect(screen.getByRole('button', { name: /02\.00\.000/ })).toBeVisible(), {
      timeout: 3000,
    });
    expect(screen.queryByRole('button', { name: /01\.00\.010/ })).not.toBeInTheDocument();
  });

  it.each([{ mode: 'create' as const }, { id: '' }, { version: '' }])(
    'hides the switcher for an unversioned or create tab: %s',
    (overrides) => {
      showSwitcher(overrides);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(getAllVersions).not.toHaveBeenCalled();
    },
  );
});

it('gives Model canvas and results the full workspace pane and exposes the outline only for info', () => {
  const unregister = registerEntityRenderer('lifecyclemodel', 'edit', () => (
    <div>Model renderer</div>
  ));
  const key = actions.openEntity({
    type: 'lifecyclemodel',
    id: 'model',
    version: '01.00.000',
    lang: 'en-US',
    mode: 'edit',
  });
  actions.updateTabMeta(key, {
    activeSection: 'lifeCycleModelInformation',
    sections: [{ key: 'lifeCycleModelInformation', label: 'Model information' }],
  });
  shell();
  const pane = screen.getByRole('tabpanel');
  expect(pane).toHaveStyle({
    display: 'flex',
    padding: '0px',
    overflow: 'hidden',
    flexDirection: 'column',
  });
  expect(screen.queryByRole('radio', { name: 'Compact' })).not.toBeInTheDocument();
  expect(screen.queryByText('Model information')).not.toBeInTheDocument();
  act(() => actions.setTabStudioView(key, 'info'));
  expect(screen.getByText('Model information')).toBeVisible();
  expect(screen.getByText('Compact')).toBeVisible();
  act(() => actions.setTabStudioView(key, 'results'));
  expect(pane).toHaveStyle({ padding: '0px', overflow: 'hidden' });
  expect(screen.queryByText('Compact')).not.toBeInTheDocument();
  cleanup();
  unregister();
});

it('integrates Data Check and More actions menu into the top-right header when supported by the active controller', async () => {
  const unregisterContact = registerEntityRenderer('contact', 'create', () => (
    <div>Contact create</div>
  ));
  const unregisterModel = registerEntityRenderer('lifecyclemodel', 'edit', () => (
    <div>Model edit</div>
  ));

  try {
    const key = open('Header action process', 'edit');
    const runCheck = jest.fn().mockResolvedValue(undefined);
    const runAISuggestion = jest.fn();
    const submitReview = jest.fn().mockResolvedValue(undefined);
    const updateReference = jest.fn().mockResolvedValue(undefined);
    const syncOpenData = jest.fn().mockResolvedValue(undefined);

    actions.registerController(key, {
      save: async () => true,
      runCheck,
      runAISuggestion,
      submitReview,
      updateReference,
      syncOpenData,
    });
    actions.updateTabMeta(key, {
      actionState: {
        busy: false,
        canAiCheck: true,
        canSyncOpenData: true,
      },
    });

    shell();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Data Check' }));
    });
    await waitFor(() => expect(runCheck).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(await screen.findByText('AI Check'));
    await waitFor(() => expect(runAISuggestion).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await act(async () => {
      fireEvent.click(await screen.findByText('Submit for Review'));
    });
    await waitFor(() => expect(submitReview).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await act(async () => {
      fireEvent.click(await screen.findByText('Update Reference'));
    });
    await waitFor(() => expect(updateReference).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await act(async () => {
      fireEvent.click(await screen.findByText('Sync to Open Data'));
    });
    await waitFor(() => expect(syncOpenData).toHaveBeenCalledTimes(1));

    // Create draft with save-only controller omits Data Check & More actions
    act(() => {
      const createKey = actions.openCreateDraft({
        type: 'contact',
        lang: 'en-US',
        title: 'New contact',
        actionType: 'create',
      });
      actions.registerController(createKey, { save: async () => true });
    });
    expect(screen.queryByRole('button', { name: 'Data Check' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Save$/ })).toBeVisible();

    // LifeCycleModel owns Data Check & More actions in its subbar on both canvas and info views
    let modelKey = '';
    const modelCheck = jest.fn();
    const modelRefUpdate = jest.fn();
    act(() => {
      modelKey = actions.openEntity({
        type: 'lifecyclemodel',
        id: 'model-header',
        version: '01.00.000',
        lang: 'en-US',
        mode: 'edit',
      });
      actions.registerController(modelKey, {
        save: async () => true,
        runCheck: modelCheck,
        updateReference: modelRefUpdate,
      });
    });
    expect(screen.queryByRole('button', { name: 'Data Check' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Save$/ })).toBeVisible();

    act(() => actions.setTabStudioView(modelKey, 'info'));
    expect(screen.queryByRole('button', { name: 'Data Check' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Save$/ })).toBeVisible();
  } finally {
    cleanup();
    unregisterContact();
    unregisterModel();
  }
});

it('exposes the Classic UI switch button in the shell header and guards dirty drafts', async () => {
  act(() => {
    setWorkspaceUiMode('workspace');
  });
  const key = open('Switch guard process', 'edit');
  actions.updateTabMeta(key, { dirty: true });

  shell();

  const switchButton = screen.getByRole('button', {
    name: 'Switch back to the classic drawer interface',
  });
  fireEvent.click(switchButton);
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: 'Switch back to Classic UI?' })).toBeVisible(),
  );

  fireEvent.click(screen.getByRole('button', { name: 'Discard and switch' }));
  await waitFor(() => expect(getWorkspaceUiMode()).toBe('classic'));
  expect(getWorkspaceSnapshot().tabs).toHaveLength(0);
});

it('closes a clean tab directly and resets overflow after the last tab closes', () => {
  open('Clean');
  shell();
  const list = screen.getByRole('tablist');
  Object.defineProperties(list, {
    clientWidth: { configurable: true, value: 100 },
    scrollWidth: { configurable: true, value: 500 },
  });
  fireEvent.scroll(list);
  expect(screen.getByRole('button', { name: 'Scroll tabs right' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Close tab: Clean' }));
  expect(getWorkspaceSnapshot().tabs).toEqual([]);
  expect(screen.queryByRole('dialog', { name: 'Entity workspace' })).not.toBeInTheDocument();
});

it('scrolls overflowing tabs with native scrollBy and vertical wheels, preserving horizontal input', async () => {
  const first = open('Wheel first');
  const second = open('Wheel second');
  actions.updateTabMeta(first, { dirty: true });
  const { container } = shell();
  const list = screen.getByRole('tablist');
  fireEvent.wheel(list, { deltaY: 80 });
  expect(list.scrollLeft).toBe(0);
  Object.defineProperties(list, {
    clientWidth: { configurable: true, value: 100 },
    scrollWidth: { configurable: true, value: 500 },
  });
  const scrollBy = jest.fn(({ left }) => {
    list.scrollLeft += left;
  });
  Object.defineProperty(list, 'scrollBy', { configurable: true, value: scrollBy });
  fireEvent.scroll(list);
  fireEvent.click(screen.getByRole('button', { name: 'Scroll tabs right' }));
  expect(scrollBy).toHaveBeenCalledWith({ left: 180, behavior: 'smooth' });
  fireEvent.wheel(list, { deltaY: 80, deltaX: 90 });
  expect(list.scrollLeft).toBe(180);
  fireEvent.wheel(list, { deltaY: 220, deltaX: 0 });
  expect(list.scrollLeft).toBe(400);
  expect(list).toHaveClass('tabListFadeLeft');
  fireEvent.click(screen.getByRole('button', { name: 'Scroll tabs left' }));
  expect(list.scrollLeft).toBe(220);
  fireEvent.click(screen.getByRole('button', { name: 'All open tabs' }));
  fireEvent.click(screen.getByRole('menuitem', { name: /Wheel first/ }));
  expect(getWorkspaceSnapshot().activeTabKey).toBe(first);
  expect(container.querySelector('.tabListFadeBoth')).toBe(list);
  expect(second).not.toBe(first);
  await act(async () => {});
});

it('opens header search and saves individual drafts with success or failure feedback', async () => {
  const key = open('Individual draft');
  const save = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  actions.registerController(key, { save });
  actions.updateTabMeta(key, { dirty: true });
  shell();
  fireEvent.click(screen.getByRole('button', { name: 'Search datasets (⌘K)' }));
  expect(getWorkspaceSnapshot().cmdkOpen).toBe(true);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  fireEvent.click(screen.getByRole('button', { name: '1 unsaved drafts' }));
  const draft = await screen.findByRole('button', { name: 'Individual draft' });
  fireEvent.click(draft);
  const row = draft.parentElement!.parentElement!;
  fireEvent.click(within(row).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Could not save. Please retry.')).toBeInTheDocument();
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
  fireEvent.click(within(row).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(false));
});

it('navigates a prior entity through its breadcrumb and keeps model panes mounted while inactive', () => {
  const unregisterModel = registerEntityRenderer('lifecyclemodel', 'edit', () => (
    <div>Model info</div>
  ));
  try {
    const model = actions.openEntity({
      type: 'lifecyclemodel',
      id: 'model-info',
      version,
      lang: 'en',
      mode: 'edit',
    });
    actions.setTabStudioView(model, 'info');
    const next = actions.openEntity({
      type: 'process',
      id: 'Child process',
      version,
      lang: 'en',
      mode: 'edit',
      fromTabKey: model,
    });
    const { container } = shell();
    const breadcrumb = container.querySelector('.ant-breadcrumb') as HTMLElement;
    expect(breadcrumb).toBeInTheDocument();
    const modelPane = document.getElementById(`workspace-pane-${model}`)!;
    expect(modelPane).toHaveStyle({ display: 'none' });
    fireEvent.click(within(breadcrumb).getByRole('button', { name: /model-info/ }));
    expect(getWorkspaceSnapshot().activeTabKey).toBe(model);
    expect(modelPane).toHaveStyle({ display: 'flex' });
    expect(next).not.toBe(model);
  } finally {
    cleanup();
    unregisterModel();
  }
});

it('keeps the latest tab check busy when an older check finishes', async () => {
  let finishFirst!: () => void;
  let finishSecond!: () => void;
  const first = open('Check first');
  actions.registerController(first, {
    save: async () => true,
    runCheck: () =>
      new Promise<void>((resolve) => {
        finishFirst = resolve;
      }),
  });
  const second = open('Check second');
  actions.registerController(second, {
    save: async () => true,
    runCheck: () =>
      new Promise<void>((resolve) => {
        finishSecond = resolve;
      }),
  });
  act(() => actions.setActiveTab(first));
  shell();
  fireEvent.click(screen.getByRole('button', { name: /Data Check/ }));
  act(() => actions.setActiveTab(second));
  fireEvent.click(screen.getByRole('button', { name: /Data Check/ }));
  await act(async () => finishFirst());
  expect(screen.getByRole('button', { name: /Data Check/ })).toHaveClass('ant-btn-loading');
  await act(async () => finishSecond());
  expect(screen.getByRole('button', { name: /Data Check/ })).not.toHaveClass('ant-btn-loading');
});

it('ignores a queued tab scroll callback after the workspace unmounts', () => {
  open('Queued scroll');
  const view = shell();
  const list = screen.getByRole('tablist');
  Object.defineProperties(list, { clientWidth: { value: 100 }, scrollWidth: { value: 500 } });
  fireEvent.scroll(list);
  const scroll = jest
    .mocked(Button)
    .mock.calls.map(([props]) => props)
    .reverse()
    .find((props) => props['aria-label'] === 'Scroll tabs right')!.onClick!;
  view.unmount();
  act(() => scroll({} as any));
  expect(getWorkspaceSnapshot().tabs).toHaveLength(1);
});
it('renders an unselected overflow menu and a model with no explicit studio view', async () => {
  const unregisterModel = registerEntityRenderer('lifecyclemodel', 'view', () => (
    <span>Default model canvas</span>
  ));
  try {
    const model = actions.openEntity({
      type: 'lifecyclemodel',
      id: 'default-canvas',
      version,
      lang: 'en',
      mode: 'view',
    });
    actions.updateTabMeta(model, { studioView: undefined });
    shell();
    expect(document.getElementById(`workspace-pane-${model}`)).toHaveStyle({ padding: 0 });
    act(() => {
      getWorkspaceSnapshot().activeTabKey = null;
      actions.updateTabMeta(model, { title: 'Unselected model' });
    });
    const list = screen.getByRole('tablist');
    Object.defineProperties(list, { clientWidth: { value: 100 }, scrollWidth: { value: 500 } });
    fireEvent.scroll(list);
    fireEvent.click(screen.getByRole('button', { name: 'All open tabs' }));
    expect(await screen.findByRole('menuitem', { name: /Unselected model/ })).not.toHaveClass(
      'ant-dropdown-menu-item-selected',
    );
  } finally {
    cleanup();
    unregisterModel();
  }
});
