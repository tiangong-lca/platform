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
import { getRefsOfCurrentVersion } from '@/pages/Utils/updateReference';
import { checkReferences, checkVersions, dealModel, getErrRefTab } from '@/pages/Utils/review';
import ModelContextInspector from '@/pages/LifeCycleModels/Components/studio/ModelContextInspector';
import ModelNodeLibraryDock from '@/pages/LifeCycleModels/Components/studio/ModelNodeLibraryDock';
import ModelCanvasControls from '@/pages/LifeCycleModels/Components/studio/ModelCanvasControls';
import { getLifeCycleModelGraphProcessReferences } from '@/services/lifeCycleModels/viewCompatibility';
import { genLifeCycleModelData, genLifeCycleModelNodeName } from '@/services/lifeCycleModels/util';
import { getSdkSuggestedFixMessage } from '@/pages/Utils/validation/messages';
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
jest.mock('@/pages/Utils/validation/messages', () => ({
  ...jest.requireActual('@/pages/Utils/validation/messages'),
  getSdkSuggestedFixMessage: jest.fn(
    jest.requireActual('@/pages/Utils/validation/messages').getSdkSuggestedFixMessage,
  ),
}));
jest.mock('@/pages/LifeCycleModels/sdkValidation', () => ({
  normalizeLifeCycleModelSdkValidationDetails: jest.fn().mockReturnValue([]),
  normalizeLifeCycleModelProcessInstanceSdkValidationDetails: jest.fn().mockReturnValue([]),
}));
jest.mock('@/services/lifeCycleModels/util', () => ({
  genLifeCycleModelData: jest.fn((data: any) => data?.xflow ?? { nodes: [], edges: [] }),
  genLifeCycleModelInfoFromData: (data: any) => data,
  genLifeCycleModelJsonOrdered: (_id: string, data: any) => ({ lifeCycleModelDataSet: data }),
  genNodeLabel: (label: string) => label,
  genLifeCycleModelNodeName: jest.fn(() => 'Process'),
  genPortLabel: (label: string) => label,
  getLifeCycleModelPortFlowVersion: () => '01.00.000',
}));
jest.mock('@/services/lifeCycleModels/viewCompatibility', () => ({
  getLifeCycleModelGraphProcessReferences: jest.fn(() => [{ id: 'process', version: '01.00.000' }]),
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
jest.mock('@/pages/LifeCycleModels/Components/studio/ModelContextInspector', () => ({
  __esModule: true,
  default: jest.fn((props) => {
    const Actual = jest.requireActual(
      '@/pages/LifeCycleModels/Components/studio/ModelContextInspector',
    ).default;
    return <Actual {...props} />;
  }),
}));
jest.mock('@/pages/LifeCycleModels/Components/studio/ModelNodeLibraryDock', () => ({
  __esModule: true,
  default: jest.fn((props) => {
    const Actual = jest.requireActual(
      '@/pages/LifeCycleModels/Components/studio/ModelNodeLibraryDock',
    ).default;
    return <Actual {...props} />;
  }),
}));
jest.mock('@/pages/LifeCycleModels/Components/studio/ModelCanvasControls', () => ({
  __esModule: true,
  default: jest.fn((props) => {
    const Actual = jest.requireActual(
      '@/pages/LifeCycleModels/Components/studio/ModelCanvasControls',
    ).default;
    return <Actual {...props} />;
  }),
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
  default: ({ open, onUpdate, onKeep, onCancel, dataSource }: any) =>
    open ? (
      <>
        <button type='button' onClick={() => onUpdate(dataSource)}>
          Apply references
        </button>
        <button type='button' onClick={onKeep}>
          Keep references
        </button>
        <button type='button' onClick={onCancel}>
          Cancel references
        </button>
      </>
    ) : null,
}));
let mockFormProps: any;
jest.mock('@/pages/LifeCycleModels/Components/workspaceForm', () => ({
  LifeCycleModelWorkspaceForm: (props: any) => {
    mockFormProps = props;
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
  select: jest.fn((cell) =>
    (Array.isArray(cell) ? cell : [cell]).forEach((item) => item.setSelected(true)),
  ),
  centerCell: jest.fn(),
  bindKey: jest.fn(),
  unbindKey: jest.fn(),
  batchUpdate: (_name: string, action: () => void) => action(),
  getSelectedCells: () => mockCells.filter((cell) => cell.toJSON().selected),
  getCellById: (id: string) => mockCells.find((cell) => cell.id === id),
  undo: jest.fn(),
  redo: jest.fn(),
  copy: jest.fn(),
  isClipboardEmpty: jest.fn(() => false),
  paste: jest.fn(() => []),
  removeCells: jest.fn((cells) => {
    mockCells = mockCells.filter((cell) => !cells.includes(cell));
  }),
  removeEdge: jest.fn(),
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
    if (!node) return;
    if (patch.data) node.setData(patch.data);
    if (patch.tools) node.addTools(patch.tools);
    mockContext.syncGraphData();
  },
  updateEdge: jest.fn(),
  addNodes: jest.fn((nodes) => {
    mockCells.push(...nodes.map(mockCell));
    mockContext.syncGraphData();
  }),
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
  (getRefsOfCurrentVersion as jest.Mock).mockResolvedValue({ oldRefs: [] });
  (getRefsOfNewVersion as jest.Mock).mockResolvedValue({ newRefs: [], oldRefs: [] });
  (checkReferences as jest.Mock).mockResolvedValue({ findProblemNodes: () => [] });
  (checkVersions as jest.Mock).mockResolvedValue({ success: true });
  (dealModel as jest.Mock).mockReset();
  (submitDatasetReview as jest.Mock).mockResolvedValue({});
  (genLifeCycleModelData as jest.Mock).mockImplementation(
    (data: any) => data?.xflow ?? { nodes: [], edges: [] },
  );
  (genLifeCycleModelNodeName as jest.Mock).mockReturnValue('Process');
  (getLifeCycleModelGraphProcessReferences as jest.Mock).mockReturnValue([
    { id: 'process', version },
  ]);
  mockContext.graph = mockGraph;
  mockGraph.isClipboardEmpty.mockReturnValue(false);
  mockGraph.paste.mockReturnValue([]);
});
afterEach(() => {
  cleanup();
  mockNotifyGraph = () => {};
  actions.resetWorkspace();
  jest.restoreAllMocks();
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

const latestProps = (component: any) => component.mock.calls.slice(-1)[0][0];
const detailResponse = (patch: any = {}) => ({
  success: true,
  data: { json: { lifeCycleModelDataSet: metadata() }, json_tg: stored(), ...patch },
});
const renderOpenedStudio = () =>
  render(
    <ConfigProvider>
      <App>
        <Harness />
      </App>
    </ConfigProvider>,
  );
const saveDirect = async () => {
  let result: boolean | void;
  await act(async () => {
    result = await controller().save();
  });
  return result!;
};

it('retries a failed model read and ignores failed hydration after unmount', async () => {
  (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValueOnce({ success: false });
  renderStudio();
  fireEvent.click(await screen.findByRole('button', { name: /Retry/ }));
  await ready();
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(false);
});

it.each([100, 20])(
  'disables authoring for published or reviewed datasets (state %s)',
  async (stateCode) => {
    (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValue(detailResponse({ stateCode }));
    renderStudio();
    await ready();
    expect(getWorkspaceSnapshot().tabs[0].disabled).toBe(true);
  },
);

it.each(['copy', 'createVersion', 'import'] as const)(
  'hydrates %s drafts with version overrides and empty optional envelopes',
  async (actionType) => {
    (getLifeCycleModelGraphProcessReferences as jest.Mock).mockReturnValue([]);
    (genLifeCycleModelData as jest.Mock).mockReturnValue({});
    (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValue(
      detailResponse({ json: {}, json_tg: undefined }),
    );
    actions.openCreateDraft({
      type: 'lifecyclemodel',
      lang: CANONICAL_CONTENT_LANGUAGE,
      title: '',
      actionType: actionType === 'import' ? 'create' : actionType,
      sourceId: actionType === 'import' ? undefined : 'source',
      sourceVersion: version,
      newVersion: '02.00.000',
      importData: actionType === 'import' ? ([{}] as any) : undefined,
    });
    renderOpenedStudio();
    await ready();
    expect(getProcessDetailByIdAndVersion).not.toHaveBeenCalled();
    expect(mockContext.nodes).toHaveLength(0);
    const result = actionType === 'createVersion' ? await saveDirect() : undefined;
    expect(result).toBe(actionType === 'createVersion' ? true : undefined);
    const expectedCall = [
      expect.objectContaining({ id: 'source' }),
      expect.anything(),
      { sourceVersion: version },
    ];
    expect((models.createLifeCycleModel as jest.Mock).mock.calls).toEqual(
      actionType === 'createVersion' ? [expectedCall] : [],
    );
    expect(getWorkspaceSnapshot().tabs[0].mode).toBe(
      actionType === 'createVersion' ? 'edit' : 'create',
    );
  },
);

it('loads imported metadata and graph without optional administrative information', async () => {
  actions.openCreateDraft({
    type: 'lifecyclemodel',
    lang: CANONICAL_CONTENT_LANGUAGE,
    title: '',
    actionType: 'create',
    importData: [{ lifeCycleModelDataSet: {}, json_tg: stored() }] as any,
  });
  (getProcessDetailByIdAndVersion as jest.Mock).mockResolvedValue({});
  (getProcessesByIdAndVersion as jest.Mock).mockResolvedValue({});
  renderOpenedStudio();
  await ready();
  expect(mockContext.nodes).toHaveLength(1);
  expect(models.getLifeCycleModelDetail).not.toHaveBeenCalled();
});

it('switches peek sections without altering workspace state', async () => {
  actions.openEntity({
    type: 'lifecyclemodel',
    id: 'model',
    version,
    lang: CANONICAL_CONTENT_LANGUAGE,
    mode: 'view',
  });
  render(
    <ConfigProvider>
      <App>
        <LifeCycleModelStudio tab={getWorkspaceSnapshot().tabs[0]} surface='peek' />
      </App>
    </ConfigProvider>,
  );
  await ready();
  fireEvent.click(screen.getByText('Model info'));
  fireEvent.click(screen.getByRole('button', { name: 'validation' }));
  expect(screen.getByText('Read section: validation')).toBeVisible();
  expect(getWorkspaceSnapshot().tabs[0].activeSection).not.toBe('validation');
});

it('adds process nodes, merges instance metadata and keeps failed additions recoverable', async () => {
  renderStudio();
  await ready();
  fireEvent.click(screen.getByRole('button', { name: 'Add process' }));
  (getProcessDetailByIdAndVersion as jest.Mock).mockResolvedValueOnce({
    data: [{ id: 'added', version, json: { processDataSet: {} } }],
  });
  (getProcessesByIdAndVersion as jest.Mock).mockResolvedValueOnce({
    data: [{ id: 'added', version }],
  });
  await act(async () => latestProps(ModelNodeLibraryDock).onAddProcess([{ id: 'added', version }]));
  expect(mockContext.addNodes).toHaveBeenCalledWith([
    expect.objectContaining({
      data: expect.objectContaining({ id: 'added', version, quantitativeReference: '0' }),
    }),
  ]);
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
  (getProcessDetailByIdAndVersion as jest.Mock).mockRejectedValueOnce(new Error('Cannot add'));
  await act(async () => latestProps(ModelNodeLibraryDock).onAddProcess([]));
  expect(await screen.findByText('Cannot add')).toBeVisible();
  (getProcessDetailByIdAndVersion as jest.Mock).mockResolvedValueOnce({});
  (getProcessesByIdAndVersion as jest.Mock).mockResolvedValueOnce({});
  await act(async () => latestProps(ModelNodeLibraryDock).onAddProcess([]));
  expect(mockContext.addNodes).toHaveBeenLastCalledWith([]);
  await act(async () => latestProps(ModelNodeLibraryDock).onBrowse());
  expect(latestProps(ModelNodeLibraryDock).mode).toBe('browse');
  fireEvent.click(screen.getByRole('button', { name: 'Add process' }));
  expect(screen.queryByRole('complementary', { name: 'Node library' })).not.toBeInTheDocument();
});

it('routes node tools, canvas selection, resize and inspector actions without replacing the graph', async () => {
  renderStudio();
  await ready();
  const node = mockGraph.getNodes()[0];
  const tools = node.addTools.mock.calls.slice(-1)[0][0];
  for (const id of ['inputFlow', 'outputFlow', 'ref']) {
    await act(async () => tools.find((tool: any) => tool.id === id).args.onClick({ cell: node }));
  }
  expect(latestProps(ModelContextInspector).portDirection.direction).toBe('Output');
  await act(async () =>
    latestProps(ModelContextInspector).onConnectable({ id: 'INPUT:flow', version }),
  );
  expect(latestProps(ModelNodeLibraryDock).mode).toBe('connectable');
  await act(async () => mockHandlers.get('node:change:size')!({ node }));
  await act(async () => mockHandlers.get('selection:changed')!({}));
  await act(async () => mockHandlers.get('node:click')!({ node, e: { ctrlKey: true } }));
  await act(async () => mockHandlers.get('blank:click')!({}));
  const edge = mockCell({ id: 'edge', shape: 'edge' });
  mockCells.push(edge);
  await act(async () => mockHandlers.get('edge:click')!({ edge }));
  expect(latestProps(ModelContextInspector).selectedEdge.id).toBe('edge');
  await act(async () => latestProps(ModelContextInspector).onDelete());
  expect(mockGraph.removeCells).toHaveBeenCalledWith([edge]);
  await act(async () => latestProps(ModelContextInspector).onInfo());
  expect(getWorkspaceSnapshot().tabs[0].studioView).toBe('info');
  await act(async () => mockFormProps.onTabChange('validation'));
  expect(getWorkspaceSnapshot().tabs[0].activeSection).toBe('validation');
  await act(async () => mockFormProps.onData());
});

it('handles non-reference tools, sparse selection targets, and port-label DOM wrappers', async () => {
  renderStudio();
  await ready();
  const second = mockCell({
    ...stored().xflow.nodes[0],
    id: 'second',
    data: { id: 'other', version, quantitativeReference: '0' },
  });
  mockCells.push(second);
  await act(async () => mockHandlers.get('node:change:size')!({ node: second }));
  const tool = second.addTools.mock.calls.slice(-1)[0][0].find((item: any) => item.id === 'nonRef');
  await act(async () => tool.args.onClick({ cell: second }));
  expect(second.getData().quantitativeReference).toBe('1');
  await act(async () => latestProps(ModelContextInspector).onSelectNode({ id: undefined }));
  await act(async () =>
    mockHandlers.get('node:click')!({
      node: second,
      e: {
        target: {
          closest: (selector: string) =>
            selector === '.x6-port'
              ? { querySelector: () => ({ getAttribute: () => 'INPUT:flow' }) }
              : null,
        },
      },
    }),
  );
  expect(latestProps(ModelNodeLibraryDock).port.id).toBe('INPUT:flow');
});

it('copies, pastes, duplicates, deletes and applies canvas shortcuts while respecting text inputs', async () => {
  renderStudio();
  await ready();
  const node = mockGraph.getNodes()[0];
  await act(async () => mockHandlers.get('node:click')!({ node }));
  const pasted = mockCell({ ...stored().xflow.nodes[0], id: 'pasted' });
  mockGraph.paste.mockReturnValue([pasted]);
  await act(async () => latestProps(ModelCanvasControls).onDuplicate());
  expect(mockGraph.copy).toHaveBeenCalled();
  expect(pasted.getData().quantitativeReference).toBe('0');
  const bindings = new Map<string, any>(
    mockGraph.bindKey.mock.calls.map(([keys, handler]: any) => [keys[0], handler]),
  );
  const event = { preventDefault: jest.fn(), target: document.createElement('div') };
  for (const key of ['meta+z', 'meta+shift+z', 'meta+c', 'meta+v', 'meta+d', 'delete'])
    await act(async () => bindings.get(key)(event));
  expect(mockGraph.undo).toHaveBeenCalled();
  expect(mockGraph.redo).toHaveBeenCalled();
  const undoCalls = mockGraph.undo.mock.calls.length;
  await act(async () =>
    bindings.get('meta+z')({ ...event, target: document.createElement('input') }),
  );
  expect(mockGraph.undo).toHaveBeenCalledTimes(undoCalls);
  mockGraph.isClipboardEmpty.mockReturnValueOnce(true);
  const pasteCalls = mockGraph.paste.mock.calls.length;
  await act(async () => latestProps(ModelCanvasControls).onPaste());
  expect(mockGraph.paste).toHaveBeenCalledTimes(pasteCalls);
  await act(async () => latestProps(ModelCanvasControls).onDuplicate());
});

it.each(['invalid', 'throw', 'readonly'])(
  'rejects %s graph connections and leaves editing usable',
  async (kind) => {
    renderStudio(kind === 'readonly' ? 'view' : 'edit');
    await ready();
    const edge = {
      id: 'bad',
      getSourcePortId: () => (kind === 'invalid' ? undefined : 'OUTPUT:flow'),
      getTargetPortId: () => 'INPUT:flow',
      getSourceCellId: () => 'unknown',
      getTargetCellId: () => 'unknown',
      setData: jest.fn(() => {
        if (kind === 'throw') throw new Error('Cannot connect');
      }),
      setAttrs: jest.fn(),
    };
    await act(async () => mockHandlers.get('edge:connected')!({ edge }));
    expect(mockGraph.removeEdge).toHaveBeenCalledWith(edge);
  },
);

it('keeps read-only inspector callbacks from mutating the graph and opens process previews', async () => {
  (getProcessesByIdAndVersion as jest.Mock).mockResolvedValue({ data: [] });
  renderStudio('view');
  await ready();
  const props = latestProps(ModelContextInspector);
  await act(async () => {
    props.onSetReference(stored().xflow.nodes[0]);
    props.onDelete();
    latestProps(ModelCanvasControls).onPaste();
  });
  expect(mockGraph.removeCells).not.toHaveBeenCalled();
  expect(mockGraph.paste).not.toHaveBeenCalled();
  await act(async () => props.onOpenNode(undefined));
  await act(async () => props.onOpenNode({ data: { id: 'process' } }));
  expect(getWorkspaceSnapshot().tabs).toHaveLength(1);
  (genLifeCycleModelNodeName as jest.Mock).mockReturnValue('');
  await act(async () => props.onOpenNode({ data: { id: 'process', version, label: [] } }, true));
  expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({
    type: 'process',
    label: '-',
    mode: 'view',
  });
});

it.each(['empty', 'reference', 'providers', 'sdk', 'read', 'throw'])(
  'publishes actionable validation failures for %s',
  async (kind) => {
    renderStudio();
    await ready();
    if (kind === 'empty') await act(async () => mockContext.initData({ nodes: [], edges: [] }));
    if (kind === 'reference')
      await act(async () => mockContext.initData({ nodes: [{ id: 'bare', data: {} }], edges: [] }));
    if (kind === 'providers') {
      const nodes = ['a', 'b', 'target'].map((id, index) => ({
        ...stored().xflow.nodes[0],
        id,
        data: { id, version, index: String(index), quantitativeReference: index === 0 ? '1' : '0' },
      }));
      const edges = ['a', 'b'].map((id) => ({
        id,
        shape: 'edge',
        source: { cell: id, port: 'OUTPUT:flow' },
        target: { cell: 'target', port: 'INPUT:flow' },
        data: {
          connection: {
            outputExchange: { '@flowUUID': 'flow', downstreamProcess: { '@flowUUID': 'flow' } },
          },
        },
      }));
      await act(async () => mockContext.initData({ nodes, edges }));
    }
    if (kind === 'sdk')
      (validateDatasetWithSdk as jest.Mock).mockReturnValueOnce({ success: false, issues: [] });
    if (kind === 'read')
      (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValueOnce({ success: false });
    if (kind === 'throw')
      (checkReferences as jest.Mock).mockRejectedValueOnce(
        new Error('Reference service unavailable'),
      );
    await act(async () => controller().runCheck?.());
    expect(getWorkspaceSnapshot().tabs[0].issues.length).toBeGreaterThan(0);
    expect(getWorkspaceSnapshot().tabs[0].checking).toBe(false);
    expect(getWorkspaceSnapshot().problemsOpen).toBe(true);
  },
);

it('deduplicates missing and unverified references, maps targets, and reports version and review issues', async () => {
  renderStudio();
  await ready();
  (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValueOnce(
    detailResponse({ stateCode: 20, ruleVerification: false }),
  );
  const processRef = {
    '@type': 'process data set',
    '@refObjectId': 'process',
    '@version': version,
  };
  const resultRef = { ...processRef, '@refObjectId': 'result' };
  (checkReferences as jest.Mock).mockImplementationOnce(
    async (_refs, _cache, _team, _u, _under, unverified, missing) => {
      unverified.push(processRef, resultRef);
      missing.push(processRef);
      return { findProblemNodes: () => [{ ...processRef, '@refObjectId': 'unknown' }] };
    },
  );
  (checkVersions as jest.Mock).mockResolvedValueOnce({ success: false });
  (getErrRefTab as jest.Mock).mockReturnValueOnce('validation');
  await act(async () => controller().runCheck?.());
  const issues = getWorkspaceSnapshot().tabs[0].issues;
  expect(issues.filter((issue) => issue.source === 'refcheck')).toHaveLength(3);
  expect(issues.find((issue) => issue.source === 'version')).toBeDefined();
  expect(issues.find((issue) => issue.fieldPath === 'processInstance[#7]')).toBeDefined();
  await act(async () =>
    controller().focusIssue?.({ ...issues[0], fieldPath: 'processInstance[#missing]' }),
  );
  await act(async () => controller().focusIssue?.({ ...issues[0], fieldPath: 'unknown' }));
  expect(getWorkspaceSnapshot().tabs[0].studioView).toBe('info');
});

it('checks create drafts without stored primary results and handles sparse validation dependencies', async () => {
  renderStudio('create');
  await ready();
  (checkReferences as jest.Mock).mockResolvedValueOnce(undefined);
  (checkVersions as jest.Mock).mockResolvedValueOnce(undefined);
  await act(async () => controller().runCheck?.());
  expect(getWorkspaceSnapshot().tabs[0].issues[0].id).toBe('canvas-empty');
  expect(dealModel).not.toHaveBeenCalled();
  await act(async () => controller().submitReview?.());
  expect(submitDatasetReview).not.toHaveBeenCalled();
});

it.each(['keep', 'cancel', 'missing', 'throw'])(
  'handles %s during reference refresh',
  async (kind) => {
    renderStudio();
    await ready();
    if (kind === 'throw')
      (getRefsOfNewVersion as jest.Mock).mockRejectedValueOnce(
        new Error('Reference lookup failed'),
      );
    else if (kind === 'missing') (getProcessDetail as jest.Mock).mockResolvedValueOnce(undefined);
    else
      (getRefsOfNewVersion as jest.Mock).mockResolvedValueOnce({
        newRefs: [
          {
            type: 'process data set',
            id: 'process',
            currentVersion: version,
            newVersion: '02.00.000',
          },
        ],
        oldRefs: [],
      });
    await act(async () => controller().updateReference?.());
    if (kind === 'keep' || kind === 'cancel') {
      fireEvent.click(
        screen.getByRole('button', {
          name: kind === 'keep' ? 'Keep references' : 'Cancel references',
        }),
      );
      await act(async () => {});
    }
    expect(screen.queryByText('Apply references')).not.toBeInTheDocument();
    expect(Boolean(screen.queryByText('Reference lookup failed'))).toBe(kind === 'throw');
    expect(Boolean(screen.queryByText('Could not load the dataset. Please retry.'))).toBe(
      kind === 'missing',
    );
    expect(getWorkspaceSnapshot().tabs[0].saving).not.toBe(true);
  },
);

it.each(['error', 'throw', 'invalid'])(
  'keeps the model editable when review submission has %s',
  async (kind) => {
    renderStudio();
    await ready();
    if (kind === 'error')
      (submitDatasetReview as jest.Mock).mockResolvedValueOnce({
        error: new Error('Review denied'),
      });
    if (kind === 'throw')
      (submitDatasetReview as jest.Mock).mockRejectedValueOnce(new Error('Review offline'));
    if (kind === 'invalid')
      (validateDatasetWithSdk as jest.Mock).mockReturnValueOnce({ success: false, issues: [] });
    await act(async () => controller().submitReview?.());
    expect(getWorkspaceSnapshot().tabs[0].disabled).not.toBe(true);
    expect(screen.getByRole('button', { name: 'pages.button.review' })).toBeEnabled();
  },
);

it('runs authoring workflow buttons and ignores authoring commands in view mode', async () => {
  renderStudio();
  await ready();
  fireEvent.click(screen.getByRole('button', { name: 'pages.button.updateReference' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'pages.button.check' })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'pages.button.check' }));
  await waitFor(() => expect(getWorkspaceSnapshot().tabs[0].checking).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'pages.button.review' }));
  await waitFor(() => expect(getWorkspaceSnapshot().tabs[0].disabled).toBe(true));
  const lookupCount = (getRefsOfNewVersion as jest.Mock).mock.calls.length;
  await act(async () => {
    await controller().updateReference?.();
    await controller().submitReview?.();
  });
  expect(getRefsOfNewVersion).toHaveBeenCalledTimes(lookupCount);
});

it.each(['MISSING_REFERENCE_PROCESS', 'INVALID_TARGET_AMOUNT', 'SAVE_STATUS_UNKNOWN', 'FAILED'])(
  'reports save failure %s and preserves normalized metadata',
  async (code) => {
    renderStudio();
    await ready();
    if (code === 'INVALID_TARGET_AMOUNT')
      await act(async () => mockContext.initData({ nodes: [], edges: [] }));
    (models.updateLifeCycleModel as jest.Mock).mockResolvedValueOnce({
      ok: false,
      code,
      message: 'Save failed',
      normalizedJsonOrdered: { lifeCycleModelDataSet: metadata() },
      calculationIssues: [{ instanceIndex: '7' }, {}],
    });
    expect(await saveDirect()).toBe(false);
    expect(getWorkspaceSnapshot().tabs[0].issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: 'allocation', fieldPath: 'processInstance[#7]' }),
        expect.objectContaining({ source: 'allocation', fieldPath: undefined }),
      ]),
    );
  },
);

it('accepts normalized saves, applies saved edge labels, warns for incomplete LCIA and observes mutation guards', async () => {
  renderStudio();
  await ready();
  (models.updateLifeCycleModel as jest.Mock).mockImplementationOnce(async (_payload, options) => {
    expect(options.hasModelChanged()).toBe(false);
    return {
      ok: true,
      modelId: 'model',
      version,
      normalizedJsonOrdered: { lifeCycleModelDataSet: metadata() },
      calculationNotice: 'LCIA_INCOMPLETE',
      lifecycleModel: {
        json_tg: {
          xflow: {
            nodes: [],
            edges: [
              {
                id: 'saved-edge',
                data: { connection: { unbalancedAmount: 1, exchangeAmount: 2 } },
              },
            ],
          },
        },
      },
    };
  });
  expect(await saveDirect()).toBe(true);
  expect(mockContext.updateEdge).toHaveBeenCalledWith(
    'saved-edge',
    expect.objectContaining({ labels: expect.any(Array) }),
    { ignoreHistory: true },
  );
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(false);
});

it('keeps edits made during a pending save dirty and rejects stale clean-state acceptance', async () => {
  renderStudio();
  await ready();
  (models.updateLifeCycleModel as jest.Mock).mockImplementationOnce(async (_payload, options) => {
    const node = mockGraph.getNodes()[0];
    node.setData({ ...node.getData(), targetAmount: '999' });
    expect(options.hasModelChanged()).toBe(true);
    return { ok: true, modelId: 'model', version };
  });
  expect(await saveDirect()).toBe(false);
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
});

it('recovers failed and changed bundle readbacks before allowing another save', async () => {
  renderStudio();
  await ready();
  (models.updateLifeCycleModel as jest.Mock).mockResolvedValueOnce({
    ok: false,
    code: 'SAVE_STATUS_UNKNOWN',
    message: 'Unknown',
    pendingBundleOperation: { operationId: 'pending' },
  });
  expect(await saveDirect()).toBe(false);
  (models.recoverLifecycleModelSave as jest.Mock).mockResolvedValueOnce({
    ok: false,
    code: 'FAILED',
    message: 'Readback failed',
  });
  expect(await saveDirect()).toBe(false);
  (models.recoverLifecycleModelSave as jest.Mock).mockResolvedValueOnce({
    ok: false,
    code: 'MODEL_BUNDLE_READBACK_CHANGED',
    message: 'Changed',
  });
  expect(await saveDirect()).toBe(false);
  expect(await saveDirect()).toBe(true);
  expect(models.updateLifeCycleModel).toHaveBeenCalledTimes(2);
});

it.each([true, false])(
  'completes recovered create drafts and contains callback failures (%s)',
  async (recover) => {
    const callback = jest.fn().mockRejectedValue(new Error('List reload failed'));
    renderStudio('create', callback);
    await ready();
    if (recover) {
      (models.createLifeCycleModel as jest.Mock).mockResolvedValueOnce({
        ok: false,
        code: 'SAVE_STATUS_UNKNOWN',
        message: 'Unknown',
        pendingBundleOperation: { operationId: 'create' },
      });
      await saveDirect();
      (models.recoverLifecycleModelSave as jest.Mock).mockResolvedValueOnce({
        ok: true,
        modelId: 'created',
        version,
      });
    }
    expect(await saveDirect()).toBe(true);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(getWorkspaceSnapshot().tabs[0].id).toBe('created');
  },
);

it('reports thrown saves and releases the busy state', async () => {
  renderStudio();
  await ready();
  (getRefsOfCurrentVersion as jest.Mock).mockRejectedValueOnce(
    new Error('Save preparation failed'),
  );
  expect(await saveDirect()).toBe(false);
  expect(await screen.findByText('Save preparation failed')).toBeVisible();
  expect(screen.getByRole('button', { name: 'pages.button.check' })).toBeEnabled();
});

const deferred = () => {
  let resolve!: (value: any) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<any>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
};

it.each(['resolve', 'reject'] as const)(
  'discards %s from an initial read after unmount',
  async (outcome) => {
    const pending = deferred();
    (models.getLifeCycleModelDetail as jest.Mock).mockReturnValueOnce(pending.promise);
    const { unmount } = renderStudio();
    unmount();
    await act(async () => {
      if (outcome === 'reject') pending.reject(new Error('Late read'));
      else pending.resolve(detailResponse());
    });
    expect(mockGraph.cleanHistory).not.toHaveBeenCalled();
  },
);

it.each(['references', 'node', 'mutation', 'recovery'] as const)(
  'cancels save after unmount during %s',
  async (stage) => {
    const { unmount } = renderStudio();
    await ready();
    const pending = deferred();
    if (stage === 'recovery') {
      (models.updateLifeCycleModel as jest.Mock).mockResolvedValueOnce({
        ok: false,
        code: 'SAVE_STATUS_UNKNOWN',
        pendingBundleOperation: { operationId: 'pending' },
      });
      await saveDirect();
      (models.recoverLifecycleModelSave as jest.Mock).mockReturnValueOnce(pending.promise);
    } else if (stage === 'references')
      (getRefsOfCurrentVersion as jest.Mock).mockReturnValueOnce(pending.promise);
    else if (stage === 'node') (getProcessDetail as jest.Mock).mockReturnValueOnce(pending.promise);
    else (models.updateLifeCycleModel as jest.Mock).mockReturnValueOnce(pending.promise);
    let saving!: Promise<any>;
    await act(async () => {
      saving = Promise.resolve(controller().save());
    });
    const options =
      stage === 'mutation'
        ? (models.updateLifeCycleModel as jest.Mock).mock.calls.slice(-1)[0][1]
        : undefined;
    unmount();
    expect(options?.operation.isCancelled()).toBe(stage === 'mutation' ? true : undefined);
    expect(options?.hasModelChanged()).toBe(stage === 'mutation' ? true : undefined);
    await act(async () =>
      pending.resolve(
        stage === 'references'
          ? { oldRefs: [] }
          : stage === 'node'
            ? { data: { json: {}, version } }
            : { ok: true, modelId: 'model', version },
      ),
    );
    expect(await saving).toBe(false);
  },
);

it.each(['add', 'update', 'apply', 'check', 'reviewCheck', 'reviewSubmit'] as const)(
  'discards %s command completion after unmount',
  async (stage) => {
    const { unmount } = renderStudio();
    await ready();
    const pending = deferred();
    let running!: Promise<any>;
    const command = controller();
    if (stage === 'check')
      (validateDatasetWithSdk as jest.Mock).mockReturnValueOnce({ success: false, issues: [] });
    if (stage === 'add') {
      fireEvent.click(screen.getByRole('button', { name: 'Add process' }));
      (getProcessDetailByIdAndVersion as jest.Mock).mockReturnValueOnce(pending.promise);
      await act(async () => {
        running = latestProps(ModelNodeLibraryDock).onAddProcess([]);
      });
      await act(async () => latestProps(ModelNodeLibraryDock).onAddProcess([]));
    } else if (stage === 'update') {
      (getRefsOfNewVersion as jest.Mock).mockReturnValueOnce(pending.promise);
      await act(async () => {
        running = Promise.resolve(command.updateReference?.());
      });
    } else if (stage === 'apply') {
      (getProcessDetail as jest.Mock).mockReturnValueOnce(pending.promise);
      await act(async () => {
        running = Promise.resolve(command.updateReference?.());
      });
    } else if (stage === 'reviewSubmit') {
      (submitDatasetReview as jest.Mock).mockReturnValueOnce(pending.promise);
      await act(async () => {
        running = Promise.resolve(command.submitReview?.());
      });
      await act(async () => {});
    } else {
      (checkReferences as jest.Mock).mockReturnValueOnce(pending.promise);
      await act(async () => {
        running = Promise.resolve(
          stage === 'check' ? command.runCheck?.() : command.submitReview?.(),
        );
      });
    }
    unmount();
    await act(async () =>
      pending.resolve(
        stage === 'add'
          ? { data: [] }
          : stage === 'update'
            ? { newRefs: [], oldRefs: [] }
            : stage === 'apply'
              ? { data: { json: {}, version } }
              : stage === 'reviewSubmit'
                ? {}
                : { findProblemNodes: () => [] },
      ),
    );
    await running;
    expect(actions.getController(getWorkspaceSnapshot().tabs[0].key)).toBeUndefined();
    expect(mockContext.addNodes).not.toHaveBeenCalled();
  },
);

it('checks and saves graph-store snapshots while the graph instance is unavailable', async () => {
  renderStudio();
  await ready();
  mockContext.graph = null;
  await act(async () => latestProps(ModelCanvasControls).markDirty());
  await act(async () => controller().runCheck?.());
  expect(await saveDirect()).toBe(true);
  mockContext.graph = mockGraph;
});

it('guards validation and saves until graph hydration finishes', async () => {
  const pending = deferred();
  (getProcessDetailByIdAndVersion as jest.Mock).mockReturnValueOnce(pending.promise);
  renderStudio();
  expect(await saveDirect()).toBe(false);
  await act(async () => controller().runCheck?.());
  expect(validateDatasetWithSdk).not.toHaveBeenCalled();
  await act(async () => pending.resolve({ data: [] }));
  await ready();
});

it('maps typed dataset references to workspace targets and ignores incorrect versions', async () => {
  const data: any = metadata();
  data.lifeCycleModelInformation.dataSetInformation.referenceToResultingProcess = [
    { '@type': 'process data set', '@refObjectId': 'first', '@version': version },
    { '@type': 'process data set', '@refObjectId': 'process', '@version': '00.00.000' },
    { '@type': 'process data set', '@refObjectId': 'process', '@version': version },
  ];
  (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValue(
    detailResponse({
      json: { lifeCycleModelDataSet: data },
      json_tg: { ...stored(), submodels: undefined },
    }),
  );
  renderStudio();
  await ready();
  (checkReferences as jest.Mock).mockResolvedValueOnce({
    findProblemNodes: () => [
      { '@type': 'process data set', '@refObjectId': 'process', '@version': version },
    ],
  });
  (normalizeLifeCycleModelSdkValidationDetails as jest.Mock).mockReturnValueOnce([
    { key: 'fallback', fieldLabel: 'Name', fieldPath: 'name', reasonMessage: 'Repair name' },
  ]);
  (getSdkSuggestedFixMessage as jest.Mock).mockReturnValueOnce('');
  await act(async () => controller().runCheck?.());
  const issues = getWorkspaceSnapshot().tabs[0].issues;
  expect(issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ message: 'Name: Repair name' }),
      expect.objectContaining({ targetEntityKey: `process:process:${version}` }),
    ]),
  );
});

it('keeps result groups and fallback versions deterministic for incomplete saved submodels', async () => {
  const data: any = metadata();
  data.lifeCycleModelInformation.dataSetInformation.referenceToResultingProcess = [
    { '@refObjectId': 'model', '@version': version },
    { '@refObjectId': 'other-result', '@version': version },
    { '@refObjectId': 'matched', '@version': version },
  ];
  (models.getLifeCycleModelDetail as jest.Mock).mockResolvedValue(
    detailResponse({
      json: { lifeCycleModelDataSet: data },
      json_tg: {
        ...stored(),
        submodels: [
          { id: 'matched', type: 'secondary' },
          { id: 'model' },
          { id: 'untyped' },
          { id: 'allocated', type: 'allocated' },
        ],
      },
    }),
  );
  renderStudio();
  await ready();
  fireEvent.click(screen.getByText('Results'));
  await screen.findByText('Primary resulting process (1)');
  expect(screen.getByText('Secondary resulting process (3)')).toBeVisible();
  expect(screen.queryByText('allocated')).not.toBeInTheDocument();
});

it('refreshes sparse graph nodes with empty identity fallbacks and checks form identity fallbacks', async () => {
  renderStudio();
  await ready();
  await act(async () => mockContext.initData({ nodes: [{ data: {} }], edges: [] }));
  await act(async () => {
    mockFormProps.formRef.current.setFieldsValue({ id: undefined, version: undefined });
    mockFormProps.onData();
  });
  await act(async () => controller().updateReference?.());
  expect(getProcessDetail).toHaveBeenCalledWith('', '');
  await act(async () => controller().runCheck?.());
  expect(models.getLifeCycleModelDetail).toHaveBeenLastCalledWith('model', version);
});

it('handles unconfigured studio views and graph endpoint shapes without marking pre-hydration changes dirty', async () => {
  actions.openEntity({
    type: 'lifecyclemodel',
    id: 'model',
    version,
    lang: CANONICAL_CONTENT_LANGUAGE,
    mode: 'edit',
  });
  render(
    <ConfigProvider>
      <App>
        <LifeCycleModelStudio
          tab={{ ...getWorkspaceSnapshot().tabs[0], studioView: undefined }}
          surface='tab'
        />
      </App>
    </ConfigProvider>,
  );
  await act(async () => latestProps(ModelCanvasControls).markDirty());
  await ready();
  await act(async () =>
    mockContext.initData({
      nodes: [{ id: 'node', position: { x: 1, y: 2 }, size: { width: 350, height: 80 }, data: {} }],
      edges: [{ id: 'string-edge', shape: 'edge', source: 'node', target: 'node' }],
    }),
  );
  await act(async () => latestProps(ModelCanvasControls).markDirty());
  expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);
});

it('resolves canvas-port labels from the exact matching port and switches to browsing', async () => {
  renderStudio();
  await ready();
  const node = mockCell({
    ...stored().xflow.nodes[0],
    ports: {
      items: [
        { id: 'INPUT:other' },
        {
          id: 'OUTPUT:flow',
          data: {
            flowVersion: version,
            textLang: [{ '@xml:lang': CANONICAL_CONTENT_LANGUAGE, '#text': 'Named flow' }],
          },
        },
      ],
    },
  });
  mockCells = [node];
  await act(async () =>
    mockHandlers.get('node:click')!({
      node,
      e: { target: { closest: () => ({ getAttribute: () => 'OUTPUT:flow' }) } },
    }),
  );
  expect(latestProps(ModelNodeLibraryDock).port).toMatchObject({
    id: 'OUTPUT:flow',
    version,
    label: 'Named flow',
  });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'All processes' })));
  expect(latestProps(ModelNodeLibraryDock).mode).toBe('browse');
});

it('keeps current references when optional old-reference data is absent', async () => {
  renderStudio();
  await ready();
  (getRefsOfNewVersion as jest.Mock).mockResolvedValueOnce({ newRefs: [{}] });
  await act(async () => controller().updateReference?.());
  fireEvent.click(screen.getByRole('button', { name: 'Keep references' }));
  await waitFor(() => expect(screen.queryByText('Keep references')).not.toBeInTheDocument());
  expect(getProcessDetail).toHaveBeenCalledWith('process', version);
});

it('marks a layout-only save explicitly without changing the model content', async () => {
  renderStudio();
  await ready();
  await act(async () =>
    mockContext.initData({ nodes: [{ ...stored().xflow.nodes[0], x: 30, y: 40 }], edges: [] }),
  );
  expect(await saveDirect()).toBe(true);
  expect((models.updateLifeCycleModel as jest.Mock).mock.calls[0][1].guardedSave.layoutOnly).toBe(
    true,
  );
});
