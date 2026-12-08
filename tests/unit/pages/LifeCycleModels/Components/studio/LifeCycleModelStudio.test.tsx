import LifeCycleModelStudio from '@/pages/LifeCycleModels/Components/studio/LifeCycleModelStudio';
import LifeCycleModelView from '@/pages/LifeCycleModels/Components/view';
import LifeCycleModelEdit from '@/pages/LifeCycleModels/Components/edit';
import LifeCycleModelCreate from '@/pages/LifeCycleModels/Components/create';
import { WorkspaceHostProvider } from '@/contexts/workspaceHostContext';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import * as models from '@/services/lifeCycleModels/api';
import {
  getProcessDetail,
  getProcessDetailByIdAndVersion,
  getProcessesByIdAndVersion,
} from '@/services/processes/api';
import { submitDatasetReview, validateDatasetWithSdk } from '@/pages/Utils/review';
import { getRefsOfNewVersion } from '@/pages/Utils/updateReference';
import {
  normalizeLifeCycleModelSdkValidationDetails,
  normalizeLifeCycleModelProcessInstanceSdkValidationDetails,
} from '@/pages/LifeCycleModels/sdkValidation';
import {
  getWorkspaceSnapshot,
  useWorkspaceStore,
  workspaceActions as actions,
} from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import { useState } from 'react';

jest.mock('@/services/lifeCycleModels/api', () => ({
  getLifeCycleModelDetail: jest.fn(),
  createLifeCycleModel: jest.fn(),
  updateLifeCycleModel: jest.fn(),
  recoverLifecycleModelSave: jest.fn(),
}));
jest.mock('@/services/processes/api', () => ({
  getProcessDetail: jest.fn(),
  getProcessDetailByIdAndVersion: jest.fn(),
  getProcessesByIdAndVersion: jest.fn(),
  getProcessTableAll: jest.fn().mockResolvedValue({ data: [], success: true }),
  getProcessTablePgroongaSearch: jest.fn().mockResolvedValue({ data: [], success: true }),
  process_hybrid_search: jest.fn().mockResolvedValue({ data: [], success: true }),
  getConnectableProcessesTable: jest.fn().mockResolvedValue({ data: [], success: true }),
}));
jest.mock('@/services/contacts/api', () => ({}));
jest.mock('@/services/flows/api', () => ({}));
jest.mock('@/services/flowproperties/api', () => ({}));
jest.mock('@/services/unitgroups/api', () => ({}));
jest.mock('@/services/general/util', () => ({
  ...jest.requireActual('@/services/general/util'),
  getUnitData: jest.fn(async (_type, rows) => rows),
}));
jest.mock('@/services/sources/api', () => ({}));
jest.mock('@/services/roles/api', () => ({ getUserTeamId: jest.fn().mockResolvedValue('team') }));
jest.mock('@/services/users/api', () => ({ getUserId: jest.fn().mockResolvedValue('owner') }));
jest.mock('@/pages/Utils/review', () => ({
  checkReferences: jest.fn().mockResolvedValue({ findProblemNodes: () => [] }),
  checkVersions: jest.fn().mockResolvedValue({ success: true }),
  getAllRefObj: jest.fn().mockReturnValue([]),
  getErrRefTab: jest.fn(),
  dealModel: jest.fn(),
  dealProcress: jest.fn(),
  ReffPath: jest.fn(),
  submitDatasetReview: jest.fn().mockResolvedValue({}),
  validateDatasetWithSdk: jest.fn().mockReturnValue({ success: true, issues: [] }),
}));
jest.mock('@/pages/Utils/updateReference', () => ({
  getRefsOfCurrentVersion: jest.fn().mockResolvedValue({ oldRefs: [] }),
  getRefsOfNewVersion: jest.fn().mockResolvedValue({ newRefs: [], oldRefs: [] }),
  updateRefsData: (data: any) => data,
}));
jest.mock('@/pages/Utils/validation/tabMessages', () => ({
  formatDatasetTabLabel: (_intl: any, _type: string, key: string) => key,
}));
jest.mock('@/pages/Utils/validation/formFeedback', () => ({
  resolveActionErrorMessage: (error: any) => error?.message ?? 'Action failed',
}));
jest.mock('@/pages/LifeCycleModels/sdkValidation', () => ({
  normalizeLifeCycleModelSdkValidationDetails: jest.fn().mockReturnValue([]),
  normalizeLifeCycleModelProcessInstanceSdkValidationDetails: jest.fn().mockReturnValue([]),
}));
jest.mock('@/services/lifeCycleModels/util', () => ({
  genLifeCycleModelData: (data: any) => data?.xflow ?? { nodes: [], edges: [] },
  genLifeCycleModelInfoFromData: (data: any) => data,
  genLifeCycleModelJsonOrdered: (_id: string, data: any) => ({ lifeCycleModelDataSet: data }),
  genNodeLabel: (label: string) => label,
  genLifeCycleModelNodeName: () => 'Process',
  genPortLabel: (label: string) => label,
  getLifeCycleModelPortFlowVersion: () => '01.00.000',
}));
jest.mock('@/services/lifeCycleModels/viewCompatibility', () => ({
  getLifeCycleModelGraphProcessReferences: () => [{ id: 'process', version: '01.00.000' }],
  normalizeLifeCycleModelGraphForDisplay: ({ jsonTg }: any) => jsonTg,
}));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/utils/editGraph', () => ({
  ...jest.requireActual('@/pages/LifeCycleModels/Components/toolbar/utils/editGraph'),
  buildUpdatedNodeReferencePayload: ({ node, result }: any) => ({
    data: { ...node.data, version: result.data.version },
  }),
}));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/utils/layout', () => ({
  applyDagreLayoutWithHistory: jest.fn(),
}));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/utils/calculationIssues', () => ({
  resolveCalculationIssues: (_nodes: any, issues: any[]) => issues.map((issue) => ({ issue })),
}));
jest.mock('@/pages/LifeCycleModels/Components/studio/LifeCycleModelInfoView', () => ({
  __esModule: true,
  default: ({ activeSection }: any) => <div>Read section: {activeSection}</div>,
}));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/editIndex', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/viewIndex', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/LifeCycleModels/Components/studio/ModelResultDetail', () => ({
  __esModule: true,
  default: ({ id, version }: any) => (
    <div data-testid='model-result-detail'>{`${id}:${version}`}</div>
  ),
}));
jest.mock('@/components/DatasetClassificationFilter', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/control', () => ({
  Control: () => <div data-testid='canvas-controls' />,
}));
jest.mock('@/components/RefsOfNewVersionDrawer', () => ({
  __esModule: true,
  default: ({ open, onUpdate, dataSource }: any) =>
    open ? (
      <button type='button' onClick={() => onUpdate(dataSource)}>
        Apply references
      </button>
    ) : null,
}));
jest.mock('@/pages/LifeCycleModels/Components/workspaceForm', () => ({
  LifeCycleModelWorkspaceForm: () => {
    const { Form, Input } = jest.requireActual('antd');
    return (
      <Form.Item
        name={['lifeCycleModelInformation', 'dataSetInformation', 'name', 'baseName', 0, '#text']}
        label='Model name'
      >
        <Input />
      </Form.Item>
    );
  },
}));

const mockMessages = jest.requireActual('@/locales/en-US/component').default;
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id, defaultMessage }: any, values: any = {}) =>
    (mockMessages[id] ?? defaultMessage ?? id).replace(
      /\{(\w+)\}/g,
      (_: string, key: string) => values[key] ?? key,
    ),
};
jest.mock('umi', () => ({
  useIntl: () => mockIntl,
  FormattedMessage: ({ id, defaultMessage }: any) => defaultMessage ?? mockMessages[id] ?? id,
}));

let mockGraphMounts = 0;
let mockGraphUnmounts = 0;
jest.mock('@/components/X6Graph', () => ({
  __esModule: true,
  default: function MockGraph() {
    const { useEffect } = require('react');
    useEffect(() => {
      mockGraphMounts += 1;
      return () => {
        mockGraphUnmounts += 1;
      };
    }, []);
    return <div data-testid='graph' />;
  },
}));
const mockHandlers = new Map<string, (...args: any[]) => void>();
let mockCells: any[] = [];
let mockNotifyGraph = () => {};
const mockGraph: any = {
  options: {},
  getPlugin: () => undefined,
  getNodes: () => mockCells.filter((cell) => cell.isNode()),
  getEdges: () => mockCells.filter((cell) => !cell.isNode()),
  on: (event: string, fn: any) => mockHandlers.set(event, fn),
  off: (event: string) => mockHandlers.delete(event),
  resize: jest.fn(),
  cleanHistory: jest.fn(),
  cleanSelection: jest.fn(() => mockCells.forEach((cell) => cell.setSelected(false))),
  select: jest.fn((cell) => cell.setSelected(true)),
  centerCell: jest.fn(),
  bindKey: jest.fn(),
  unbindKey: jest.fn(),
  batchUpdate: (_name: string, action: () => void) => action(),
  getSelectedCells: () => mockCells.filter((cell) => cell.toJSON().selected),
  getCellById: (id: string) => mockCells.find((cell) => cell.id === id),
};
function mockCell(json: any) {
  const data = { ...json };
  return {
    id: json.id,
    isNode: () => json.shape !== 'edge',
    toJSON: () => ({ ...data }),
    getData: () => data.data,
    setSelected: (selected: boolean) => {
      data.selected = selected;
    },
    getSize: () => ({ width: 350, height: 80 }),
    setAttrByPath: jest.fn(),
    addTools: jest.fn(),
    setData: (next: any) => {
      data.data = next;
    },
    getPorts: () => data.ports?.items ?? [],
  };
}
const mockContext: any = {
  graph: mockGraph,
  nodes: [],
  edges: [],
  initData: (data: any) => {
    mockCells = [...data.nodes, ...data.edges].map(mockCell);
    mockContext.syncGraphData();
  },
  syncGraphData: () => {
    mockContext.nodes = mockGraph.getNodes().map((node: any) => node.toJSON());
    mockContext.edges = mockGraph.getEdges().map((edge: any) => edge.toJSON());
    mockNotifyGraph();
  },
  updateNode: (id: string, patch: any) => {
    const node = mockGraph.getCellById(id);
    if (patch.data) node.setData(patch.data);
    mockContext.syncGraphData();
  },
  updateEdge: jest.fn(),
};
jest.mock('@/contexts/graphContext', () => ({
  GraphProvider: ({ children }: any) => children,
  useGraphStore: (selector: any) => selector(mockContext),
}));

const version = '01.00.000';
const metadata = () => ({
  lifeCycleModelInformation: {
    dataSetInformation: {
      name: { baseName: [{ '@xml:lang': CANONICAL_CONTENT_LANGUAGE, '#text': 'Original model' }] },
      referenceToResultingProcess: { '@refObjectId': 'result', '@version': version },
    },
  },
  administrativeInformation: { publicationAndOwnership: { 'common:dataSetVersion': version } },
});
const stored = () => ({
  xflow: {
    nodes: [
      {
        id: 'node',
        shape: 'rect',
        width: 350,
        height: 80,
        data: { id: 'process', version, index: '7', quantitativeReference: '1' },
        ports: { items: [] },
      },
    ],
    edges: [],
  },
  submodels: [{ id: 'secondary', version, type: 'secondary' }],
});
const controller = () => actions.getController(getWorkspaceSnapshot().tabs[0].key)!;
function Harness() {
  const [, setGraphRevision] = useState(0);
  mockNotifyGraph = () => setGraphRevision((value) => value + 1);
  const state = useWorkspaceStore();
  return state.tabs[0] ? <LifeCycleModelStudio tab={state.tabs[0]} surface='tab' /> : null;
}
const renderStudio = (mode: 'view' | 'edit' | 'create' = 'edit', callback?: () => void) => {
  if (mode === 'create')
    actions.openCreateDraft({
      type: 'lifecyclemodel',
      lang: CANONICAL_CONTENT_LANGUAGE,
      title: 'Draft',
      actionType: 'create',
      onCreated: callback,
    });
  else
    actions.openEntity({
      type: 'lifecyclemodel',
      id: 'model',
      version,
      lang: CANONICAL_CONTENT_LANGUAGE,
      mode,
    });
  return render(
    <ConfigProvider>
      <App>
        <Harness />
      </App>
    </ConfigProvider>,
  );
};
const ready = async () => waitFor(() => expect(mockGraph.cleanHistory).toHaveBeenCalled());

beforeEach(() => {
  actions.resetWorkspace();
  jest.clearAllMocks();
  mockHandlers.clear();
  mockCells = [];
  mockNotifyGraph = () => {};
  mockContext.nodes = [];
  mockContext.edges = [];
  mockGraphMounts = 0;
  mockGraphUnmounts = 0;
  (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValue({
    success: true,
    data: {
      id: 'model',
      version,
      stateCode: 0,
      ruleVerification: true,
      bundleRevision: 'revision',
      json: { lifeCycleModelDataSet: metadata() },
      json_tg: stored(),
    },
  });
  (getProcessDetailByIdAndVersion as jest.Mock).mockResolvedValue({ data: [] });
  (getProcessesByIdAndVersion as jest.Mock).mockResolvedValue({
    data: [
      { id: 'process', version, modelId: 'child-model', modelVersion: version, userId: 'owner' },
    ],
  });
  (getProcessDetail as jest.Mock).mockResolvedValue({
    data: { id: 'process', version, json: { processDataSet: {} } },
  });
  (models.updateLifeCycleModel as jest.Mock).mockResolvedValue({
    ok: true,
    modelId: 'model',
    version,
    lifecycleModel: { json_tg: stored() },
  });
  (models.createLifeCycleModel as jest.Mock).mockResolvedValue({
    ok: true,
    modelId: 'created',
    version,
  });
  (validateDatasetWithSdk as jest.Mock).mockReturnValue({ success: true, issues: [] });
  (normalizeLifeCycleModelSdkValidationDetails as jest.Mock).mockReturnValue([]);
  (normalizeLifeCycleModelProcessInstanceSdkValidationDetails as jest.Mock).mockReturnValue([]);
});
afterEach(() => {
  cleanup();
  mockNotifyGraph = () => {};
  actions.resetWorkspace();
});

it('waits for asynchronous graph hydration before establishing a clean baseline and preserves the canvas across views', async () => {
  let resolveDetails!: (data: any) => void;
  (getProcessDetailByIdAndVersion as jest.Mock).mockReturnValueOnce(
    new Promise((resolve) => {
      resolveDetails = resolve;
    }),
  );
  renderStudio();
  expect(mockGraph.cleanHistory).not.toHaveBeenCalled();
  await waitFor(() => expect(getProcessDetailByIdAndVersion).toHaveBeenCalled());
  await act(async () => resolveDetails({ data: [] }));
  await ready();
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(false);
  fireEvent.click(screen.getByText('Model info'));
  fireEvent.click(screen.getByText('Results'));
  await screen.findByRole('button', { name: /Primary resulting process/ });
  fireEvent.click(screen.getByText('Canvas'));
  await waitFor(() => expect(mockGraph.resize).toHaveBeenCalled());
  expect(mockGraphMounts).toBe(1);
  expect(mockGraphUnmounts).toBe(0);
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(false);
});

it('saves current metadata and the live graph together, then clears dirty state', async () => {
  renderStudio();
  await ready();
  fireEvent.change(screen.getByLabelText('Model name'), { target: { value: 'Changed model' } });
  act(() => {
    mockGraph.getNodes()[0].setData({ ...mockGraph.getNodes()[0].getData(), targetAmount: '25' });
    mockHandlers.get('node:change:data')?.({});
  });
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
  await act(async () => {
    expect(await actions.saveTab(getWorkspaceSnapshot().tabs[0].key)).toBe(true);
  });
  expect(models.updateLifeCycleModel).toHaveBeenCalledWith(
    expect.objectContaining({
      lifeCycleModelInformation: expect.objectContaining({
        dataSetInformation: expect.objectContaining({
          name: expect.objectContaining({
            baseName: [expect.objectContaining({ '#text': 'Changed model' })],
          }),
        }),
      }),
      model: expect.objectContaining({
        nodes: [expect.objectContaining({ data: expect.objectContaining({ targetAmount: '25' }) })],
      }),
    }),
    expect.objectContaining({
      guardedSave: expect.objectContaining({ revision: 'revision' }),
      hasModelChanged: expect.any(Function),
    }),
  );
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(false);
});

it('maps SDK metadata and process-instance issues and focuses the corresponding pane', async () => {
  renderStudio();
  await ready();
  (normalizeLifeCycleModelSdkValidationDetails as jest.Mock).mockReturnValue([
    {
      key: 'info',
      fieldLabel: 'Name',
      fieldPath: 'lifeCycleModelInformation.dataSetInformation.name.baseName',
      tabName: 'lifeCycleModelInformation',
      reasonMessage: 'Required',
    },
  ]);
  (normalizeLifeCycleModelProcessInstanceSdkValidationDetails as jest.Mock).mockReturnValue([
    {
      key: 'node',
      fieldLabel: 'Amount',
      fieldPath: 'processInstance[#7].targetAmount',
      reasonMessage: 'Required',
      tabName: 'lifeCycleModelInformation',
    },
  ]);
  await act(async () => {
    await controller().runCheck?.();
  });
  const issues = getWorkspaceSnapshot().tabs[0].issues;
  expect(issues).toHaveLength(2);
  act(() => actions.focusIssue(issues[0]));
  expect(getWorkspaceSnapshot().tabs[0].studioView).toBe('info');
  act(() => actions.focusIssue(issues[1]));
  expect(getWorkspaceSnapshot().tabs[0].studioView).toBe('canvas');
  await waitFor(() => expect(mockGraph.centerCell).toHaveBeenCalled());
});

it('opens a selected child model in the workspace and links saved results to Process tabs', async () => {
  renderStudio();
  await ready();
  act(() => {
    mockHandlers.get('node:dblclick')?.({ node: mockGraph.getNodes()[0], e: {} });
  });
  expect(getWorkspaceSnapshot().tabs[1]).toMatchObject({
    type: 'lifecyclemodel',
    id: 'child-model',
    mode: 'edit',
  });
  fireEvent.click(screen.getByText('Results'));
  expect(await screen.findByTestId('model-result-detail')).toHaveTextContent(`result:${version}`);
  fireEvent.click(screen.getByRole('button', { name: 'Open full process' }));
  expect(getWorkspaceSnapshot().tabs[2]).toMatchObject({
    type: 'process',
    id: 'result',
    mode: 'view',
    actionFrom: 'modelResult',
  });
});

it('creates once, calls onCreated and transitions the draft to the saved entity', async () => {
  const onCreated = jest.fn();
  renderStudio('create', onCreated);
  await ready();
  await act(async () => {
    expect(await actions.saveTab(getWorkspaceSnapshot().tabs[0].key)).toBe(true);
  });
  expect(models.createLifeCycleModel).toHaveBeenCalledTimes(1);
  expect(onCreated).toHaveBeenCalledTimes(1);
  expect(getWorkspaceSnapshot().tabs[0]).toMatchObject({
    key: `lifecyclemodel:created:${version}`,
    id: 'created',
    mode: 'edit',
    dirty: false,
  });
});

it('keeps a failed save dirty and blocks review until the draft is saved', async () => {
  renderStudio();
  await ready();
  fireEvent.change(screen.getByLabelText('Model name'), { target: { value: 'Unsaved model' } });
  (models.updateLifeCycleModel as jest.Mock).mockResolvedValueOnce({
    ok: false,
    code: 'SAVE_REJECTED',
    message: 'Rejected',
  });
  await act(async () => {
    expect(await actions.saveTab(getWorkspaceSnapshot().tabs[0].key)).toBe(false);
    await controller().submitReview?.();
  });
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
  expect(submitDatasetReview).not.toHaveBeenCalled();
});

it('submits a clean checked model through the existing review API and disables authoring', async () => {
  renderStudio();
  await ready();
  await act(async () => {
    await controller().submitReview?.();
  });
  expect(submitDatasetReview).toHaveBeenCalledWith('lifecyclemodels', 'model', version);
  expect(getWorkspaceSnapshot().tabs[0].disabled).toBe(true);
});

it('uses the reference-version modal and refreshes the live graph', async () => {
  renderStudio();
  await ready();
  (getRefsOfNewVersion as jest.Mock).mockResolvedValueOnce({
    newRefs: [
      {
        key: 'new',
        id: 'process',
        type: 'process data set',
        currentVersion: version,
        newVersion: '02.00.000',
      },
    ],
    oldRefs: [],
  });
  (getProcessDetail as jest.Mock).mockResolvedValueOnce({
    data: { version: '02.00.000', json: { processDataSet: {} } },
  });
  await act(async () => {
    await controller().updateReference?.();
  });
  fireEvent.click(screen.getByText('Apply references'));
  await waitFor(() => expect(mockGraph.getNodes()[0].getData().version).toBe('02.00.000'));
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
});

it('preserves read-only interactions and refuses a controller save', async () => {
  renderStudio('view');
  await ready();
  expect(mockGraph.options.interacting.nodeMovable).toBe(false);
  await act(async () => {
    expect(await controller().save()).toBe(false);
  });
  expect(models.updateLifeCycleModel).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Model info'));
  expect(screen.getByText('Read section: lifeCycleModelInformation')).toBeVisible();
});

it('routes Model view, edit, and create triggers to Workspace when hosted', async () => {
  render(
    <ConfigProvider>
      <App>
        <WorkspaceHostProvider>
          <LifeCycleModelView
            id='view'
            version={version}
            lang={CANONICAL_CONTENT_LANGUAGE}
            buttonType='text'
          />
          <LifeCycleModelEdit
            id='edit'
            version={version}
            lang={CANONICAL_CONTENT_LANGUAGE}
            buttonType='text'
          />
          <LifeCycleModelCreate
            lang={CANONICAL_CONTENT_LANGUAGE}
            buttonType='text'
            actionRef={{ current: undefined }}
          />
        </WorkspaceHostProvider>
      </App>
    </ConfigProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'View' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.click(screen.getByRole('button', { name: 'Create' }));
  expect(getWorkspaceSnapshot().tabs.map((tab) => [tab.type, tab.mode, tab.studioView])).toEqual([
    ['lifecyclemodel', 'view', 'canvas'],
    ['lifecyclemodel', 'edit', 'canvas'],
    ['lifecyclemodel', 'create', 'canvas'],
  ]);
});

it('keeps an existing edit controller and dirty draft intact while previewing the same Model', async () => {
  const key = actions.openEntity({
    type: 'lifecyclemodel',
    id: 'model',
    version,
    lang: CANONICAL_CONTENT_LANGUAGE,
    mode: 'edit',
  });
  actions.updateTabMeta(key, { dirty: true });
  const editController = { save: jest.fn().mockResolvedValue(true) };
  actions.registerController(key, editController);
  render(
    <ConfigProvider>
      <App>
        <LifeCycleModelStudio
          tab={{ ...getWorkspaceSnapshot().tabs[0], mode: 'view' }}
          surface='peek'
        />
      </App>
    </ConfigProvider>,
  );
  await ready();
  expect(actions.getController(key)).toBe(editController);
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
  fireEvent.click(screen.getByText('Model info'));
  expect(screen.getByText('Read section: lifeCycleModelInformation')).toBeVisible();
  expect(getWorkspaceSnapshot().tabs[0].studioView).toBe('canvas');
});

it('recovers an uncertain save without sending a second mutation', async () => {
  renderStudio();
  await ready();
  fireEvent.change(screen.getByLabelText('Model name'), { target: { value: 'Recover model' } });
  (models.updateLifeCycleModel as jest.Mock).mockResolvedValueOnce({
    ok: false,
    code: 'SAVE_STATUS_UNKNOWN',
    message: 'Unknown',
    pendingBundleOperation: { operationId: 'pending' },
  });
  await act(async () => {
    expect(await actions.saveTab(getWorkspaceSnapshot().tabs[0].key)).toBe(false);
  });
  expect(screen.getByLabelText('Model name')).toBeDisabled();
  (models.recoverLifecycleModelSave as jest.Mock).mockResolvedValueOnce({
    ok: true,
    modelId: 'model',
    version,
    bundleRevision: 'recovered',
  });
  await act(async () => {
    expect(await actions.saveTab(getWorkspaceSnapshot().tabs[0].key)).toBe(true);
  });
  expect(models.recoverLifecycleModelSave).toHaveBeenCalledWith({ operationId: 'pending' });
  expect(models.updateLifeCycleModel).toHaveBeenCalledTimes(1);
});

it('ignores hydration responses after a Studio unmounts', async () => {
  let resolveDetails!: (data: any) => void;
  (getProcessDetailByIdAndVersion as jest.Mock).mockReturnValueOnce(
    new Promise((resolve) => {
      resolveDetails = resolve;
    }),
  );
  const { unmount } = renderStudio();
  await waitFor(() => expect(getProcessDetailByIdAndVersion).toHaveBeenCalled());
  unmount();
  await act(async () => resolveDetails({ data: [] }));
  expect(mockGraph.cleanHistory).not.toHaveBeenCalled();
  expect(actions.getController(getWorkspaceSnapshot().tabs[0].key)).toBeUndefined();
});

it('rejects a second provider while allowing an edge to reconnect to its existing provider', async () => {
  renderStudio();
  await ready();
  const graph = stored().xflow;
  const source = graph.nodes[0];
  const alternate = { ...source, id: 'alternate', data: { ...source.data, index: '8' } };
  const target = { ...source, id: 'target', data: { ...source.data, index: '9' } };
  const existing = {
    id: 'existing',
    shape: 'edge',
    source: { cell: 'node', port: 'OUTPUT:flow' },
    target: { cell: 'target', port: 'INPUT:flow' },
    data: {
      connection: {
        outputExchange: { '@flowUUID': 'flow', downstreamProcess: { '@flowUUID': 'flow' } },
      },
    },
  };
  act(() => mockContext.initData({ nodes: [source, alternate, target], edges: [existing] }));
  const removeEdge = jest.fn();
  mockGraph.removeEdge = removeEdge;
  const reconnect = {
    id: 'existing',
    getSourcePortId: () => 'OUTPUT:flow',
    getTargetPortId: () => 'INPUT:flow',
    getSourceCellId: () => 'node',
    getTargetCellId: () => 'target',
    setData: jest.fn(),
    setAttrs: jest.fn(),
  };
  act(() => mockHandlers.get('edge:connected')?.({ edge: reconnect }));
  expect(removeEdge).not.toHaveBeenCalled();
  expect(reconnect.setData).toHaveBeenCalledWith(
    expect.objectContaining({
      node: expect.objectContaining({ sourceNodeID: 'node', targetNodeID: 'target' }),
    }),
  );
  const conflicting = { ...reconnect, id: 'candidate', getSourceCellId: () => 'alternate' };
  act(() => mockHandlers.get('edge:connected')?.({ edge: conflicting }));
  expect(removeEdge).toHaveBeenCalledWith(conflicting);
});

it('opens the docked connectable library from a canvas port and preserves the graph', async () => {
  renderStudio();
  await ready();
  const node = mockGraph.getNodes()[0];
  act(() => {
    mockHandlers.get('node:click')?.({
      node,
      e: { target: { closest: () => ({ getAttribute: () => 'OUTPUT:flow' }) } },
    });
  });
  expect(await screen.findByRole('button', { name: 'All processes' })).toBeVisible();
  expect(screen.getByRole('complementary', { name: 'Node library' })).toBeVisible();
  expect(document.querySelector('.ant-drawer')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Collapse node library' }));
  expect(screen.queryByRole('button', { name: 'All processes' })).not.toBeInTheDocument();
  expect(mockGraphMounts).toBe(1);
});

it('toggles saved results beside the canvas without opening a drawer or remounting X6', async () => {
  renderStudio();
  await ready();
  fireEvent.click(screen.getByRole('button', { name: /^Results \(\d+\)$/ }));
  await screen.findByRole('button', { name: /Primary resulting process/ });
  expect(document.querySelector('[data-studio-results-dock]')).toBeVisible();
  expect(screen.getByTestId('graph')).toBeVisible();
  expect(document.querySelector('.ant-drawer')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Collapse results' }));
  expect(document.querySelector('[data-studio-results-dock]')).toBeNull();
  expect(document.querySelector('[data-studio-results-handle]')).toBeVisible();
  expect(mockGraphMounts).toBe(1);
});

it('keeps Add process beside canvas views, exposes authoring workflow actions in canvas/info, and hides them in view mode', async () => {
  renderStudio('edit');
  await ready();
  fireEvent.click(screen.getByRole('button', { name: 'Add process' }));
  expect(await screen.findByRole('complementary', { name: 'Node library' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'pages.button.updateReference' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'pages.button.check' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'pages.button.review' })).toBeVisible();
  fireEvent.click(screen.getByText('Model info'));
  expect(screen.queryByRole('button', { name: 'Add process' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'pages.button.updateReference' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'pages.button.check' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'pages.button.review' })).toBeVisible();
  fireEvent.click(screen.getByText('Results'));
  expect(
    screen.queryByRole('button', { name: 'pages.button.updateReference' }),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'pages.button.check' })).not.toBeInTheDocument();

  cleanup();
  actions.resetWorkspace();
  renderStudio('view');
  await ready();
  expect(screen.queryByRole('button', { name: 'Add process' })).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'pages.button.updateReference' }),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'pages.button.check' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'pages.button.review' })).not.toBeInTheDocument();
});

it('keeps explicit secondary results in their group when model references include them', async () => {
  const data = metadata();
  const detail = {
    ...data,
    lifeCycleModelInformation: {
      dataSetInformation: {
        ...data.lifeCycleModelInformation.dataSetInformation,
        referenceToResultingProcess: [
          { '@refObjectId': 'result', '@version': version },
          { '@refObjectId': 'secondary', '@version': version },
        ],
      },
    },
  };
  (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValue({
    success: true,
    data: {
      json: { lifeCycleModelDataSet: detail },
      json_tg: {
        ...stored(),
        submodels: [
          { id: 'result', version, type: 'primary' },
          { id: 'secondary', version, type: 'secondary' },
        ],
      },
    },
  });
  renderStudio();
  await ready();
  fireEvent.click(screen.getByText('Results'));
  expect(await screen.findByRole('button', { name: /Secondary resulting process/ })).toBeVisible();
  expect(screen.getAllByRole('button', { name: /Primary resulting process/ })).toHaveLength(1);
});

it('focuses the reference target inline when a save rejects its amount', async () => {
  renderStudio();
  await ready();
  (getProcessDetail as jest.Mock).mockResolvedValue({
    data: {
      json: {
        processDataSet: {
          processInformation: { quantitativeReference: { referenceToReferenceFlow: '0' } },
          exchanges: {
            exchange: [{ '@dataSetInternalID': '0', exchangeDirection: 'Output', meanAmount: '2' }],
          },
        },
      },
    },
  });
  (models.updateLifeCycleModel as jest.Mock).mockResolvedValueOnce({
    ok: false,
    code: 'INVALID_TARGET_AMOUNT',
    message: 'Invalid amount',
  });
  fireEvent.click(screen.getByRole('button', { name: 'Collapse inspector' }));
  fireEvent.click(screen.getByText('Model info'));
  await act(async () => {
    expect(await actions.saveTab(getWorkspaceSnapshot().tabs[0].key)).toBe(false);
  });
  await waitFor(() =>
    expect(document.querySelector('[data-studio-target-amount] input')).toHaveFocus(),
  );
  expect(getWorkspaceSnapshot().tabs[0].studioView).toBe('canvas');
  expect(mockGraph.select).toHaveBeenCalledWith(mockGraph.getNodes()[0]);
  expect(mockGraph.centerCell).toHaveBeenCalledWith(mockGraph.getNodes()[0]);
  expect(document.querySelector('.ant-drawer')).toBeNull();
});

it('marks exactly one reference node and rebuilds tools without a target drawer', async () => {
  renderStudio();
  await ready();
  const second = mockCell({
    ...stored().xflow.nodes[0],
    id: 'second',
    data: { id: 'second-process', version, index: '8', quantitativeReference: '0' },
  });
  mockCells.push(second);
  act(() => {
    mockHandlers.get('node:click')?.({ node: second, e: {} });
    actions.setProblemsOpen(true);
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Reference process' }));
  });
  expect(mockGraph.getNodes().map((node: any) => node.getData().quantitativeReference)).toEqual([
    '0',
    '1',
  ]);
  expect(mockGraph.getNodes().every((node: any) => node.addTools.mock.calls.length > 0)).toBe(true);
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
  expect(document.querySelector('.ant-drawer')).toBeNull();
});
