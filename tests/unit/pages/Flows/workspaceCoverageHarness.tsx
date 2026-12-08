// @ts-nocheck
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Exercise the real creators/viewers while controlling their service and UI boundaries.
export const state: any = {};
export const controllers = new Map();
export const actions = {
  registerController: jest.fn((key, controller) => {
    controllers.set(key, controller);
    state.onRegister?.(controller);
    return () => controllers.delete(key);
  }),
  updateTabMeta: jest.fn(),
  setActiveSection: jest.fn(),
  openEntity: jest.fn(),
  openEntityFromSurface: jest.fn(),
  openCreateDraft: jest.fn(),
  closeTab: jest.fn(),
  openPeek: jest.fn(),
  getCreateCallbacks: jest.fn(),
  saveTab: jest.fn((key) => controllers.get(key)?.save()),
};
export const api = {
  detail: jest.fn(),
  create: jest.fn(),
  createVersion: jest.fn(),
  exchanges: jest.fn(),
  flowStates: jest.fn(),
  units: jest.fn(),
};
export const cache = { invalidate: jest.fn(), summary: jest.fn() };
export const message = { success: jest.fn(), error: jest.fn(), warning: jest.fn() };
export const validate = jest.fn();
export const feedback = jest.fn();
export const fromData = jest.fn((value) => value);
export const allocation = { verify: jest.fn(), retain: jest.fn() };
export const comments = jest.fn();

// Mock factory closures use mock-prefixed aliases to respect Jest hoisting.
const mockState = state,
  mockActions = actions,
  mockApi = api,
  mockCache = cache;
const mockMessage = message,
  mockValidate = validate,
  mockFeedback = feedback;
const mockFromData = fromData,
  mockAllocation = allocation,
  mockComments = comments;
jest.mock('@/contexts/workspaceHostContext', () => ({
  useWorkspaceHost: () => ({ mounted: mockState.mounted }),
  useWorkspaceSurface: () => 'peek',
}));
jest.mock('@/services/workspace/workspaceStore', () => ({ workspaceActions: mockActions }));
jest.mock('@/services/workspace/entityCache', () => ({
  invalidateEntityCache: (...args) => mockCache.invalidate(...args),
  extractEntitySummary: (...args) => mockCache.summary(...args),
  makeEntityKey: (type, id, version) => `${type}:${id}:${version}`,
}));
jest.mock('umi', () => ({
  FormattedMessage: ({ defaultMessage, id }) => defaultMessage ?? id,
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ defaultMessage, id }) => defaultMessage ?? id,
  }),
  useModel: () => mockState.identity,
  getLocale: () => 'en-US',
}));
jest.mock('uuid', () => ({ v4: () => 'new-uuid' }));
jest.mock('@ant-design/icons', () => ({
  CloseOutlined: () => 'close-icon',
  CopyOutlined: () => 'copy-icon',
  PlusOutlined: () => 'plus-icon',
  ProfileOutlined: () => 'view-icon',
  ProductOutlined: () => 'result-icon',
}));
jest.mock('antd', () => {
  const React = require('react');
  const Container = ({ children }) => <div>{children}</div>;
  const Button = ({ children, onClick, disabled, icon, ...props }) => (
    <button type='button' aria-label={props['aria-label']} disabled={disabled} onClick={onClick}>
      {icon}
      {children}
    </button>
  );
  return {
    App: { useApp: () => ({ message: mockMessage }) },
    Button,
    Space: Container,
    Tooltip: Container,
    Divider: Container,
    Typography: { Text: Container, Link: Button },
    Spin: ({ children, spinning }) => (
      <div data-testid='spin' data-spinning={!!spinning}>
        {children}
      </div>
    ),
    Drawer: (props) => {
      mockState.drawer = props;
      props.getContainer?.();
      return props.open ? (
        <div role='dialog'>
          {props.title}
          {props.extra}
          {props.children}
          {props.footer}
        </div>
      ) : null;
    },
    Card: (props) => {
      if (props.activeTabKey) mockState.card = props;
      return (
        <section data-section={props.activeTabKey}>
          {props.tabList?.map(({ key, tab }) => (
            <button type='button' key={key} onClick={() => props.onTabChange(key)}>
              {tab}
            </button>
          ))}
          {props.children}
        </section>
      );
    },
    Collapse: ({ items }) => (
      <div>
        {items.map((item) => (
          <div key={item.key}>
            {item.label}
            {item.children}
          </div>
        ))}
      </div>
    ),
    Descriptions: ({ items = [] }) => (
      <div>
        {items.map((item, i) => (
          <div key={i}>
            {item.label}
            {item.children}
          </div>
        ))}
      </div>
    ),
  };
});
jest.mock('@/components/QuantitativeReferenceIcon', () => ({
  __esModule: true,
  default: ({ value }) => <span>{String(value)}</span>,
}));
jest.mock('@/components/WorkspaceForm', () => ({
  WorkspaceActionBar: ({ children }) => <footer>{children}</footer>,
  WorkspaceFormContainer: ({ children, wide }) => <main data-wide={!!wide}>{children}</main>,
}));
jest.mock('@/components/ToolBarButton', () => ({
  __esModule: true,
  default: ({ onClick, tooltip }) => (
    <button type='button' onClick={onClick}>
      {tooltip}
    </button>
  ),
}));
jest.mock('@ant-design/pro-components', () => {
  const React = require('react');
  return {
    ProForm: (props) => {
      mockState.form = props;
      const values = React.useRef(props.initialValues ?? {});
      const [, update] = React.useReducer((n) => n + 1, 0);
      const form = {
        getFieldsValue: () => values.current,
        getFieldValue: (path) => path.reduce((value, key) => value?.[key], values.current),
        setFieldsValue: (next) => {
          values.current = { ...values.current, ...next };
          update();
        },
        resetFields: () => {
          values.current = {};
          update();
        },
        validateFields: (...args) => mockValidate(...args),
        submit: () => props.onFinish(),
      };
      React.useImperativeHandle(props.formRef, () => form);
      props.submitter?.render?.();
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void props.onFinish();
          }}
        >
          {props.children}
        </form>
      );
    },
    ProTable: (props) => {
      mockState.tables ??= {};
      mockState.tables[props.className ?? 'rows'] = props;
      props.toolBarRender?.();
      return (
        <div data-testid='table'>
          {(props.dataSource ?? mockState.tableRows ?? []).map((row, i) => (
            <div key={i}>
              {props.columns.map((column, j) => (
                <span key={j}>
                  {column.render?.(null, row) ??
                    (typeof row[column.dataIndex] === 'string' ? row[column.dataIndex] : null)}
                </span>
              ))}
            </div>
          ))}
        </div>
      );
    },
  };
});
const mockFields = function MockFields(props) {
  mockState.fields = props;
  React.useLayoutEffect(() => {
    mockState.onFieldsMount?.(props);
  }, []);
  return <div data-testid='fields' data-section={props.activeTabKey} />;
};
jest.mock('@/pages/Flows/Components/form', () => ({ FlowForm: (props) => mockFields(props) }));
jest.mock('@/pages/Flows/Components/workspaceForm', () => ({
  FlowWorkspaceForm: (props) => mockFields(props),
}));
jest.mock('@/pages/Processes/Components/form', () => ({
  ProcessForm: (props) => mockFields(props),
}));
jest.mock('@/pages/Processes/Components/workspaceForm', () => ({
  ProcessWorkspaceForm: (props) => mockFields(props),
}));
jest.mock('@/pages/Unitgroups/Components/form', () => ({
  UnitGroupForm: (props) => mockFields(props),
}));
jest.mock('@/pages/Unitgroups/Components/workspaceForm', () => ({
  UnitGroupWorkspaceForm: (props) => mockFields(props),
}));
jest.mock('@/pages/Utils/validation/formFeedback', () => ({
  ...jest.requireActual('@/pages/Utils/validation/formFeedback'),
  useFormValidationFeedback: () => mockFeedback,
}));
jest.mock('@/services/flows/api', () => ({
  getFlowDetail: (...args) => mockApi.detail(...args),
  createFlows: (...args) => mockApi.create(...args),
  createFlowsVersion: (...args) => mockApi.createVersion(...args),
  getFlowStateCodeByIdsAndVersions: (...args) => mockApi.flowStates(...args),
}));
jest.mock('@/services/flows/util', () => ({
  genFlowFromData: (...args) => mockFromData(...args),
  genFlowPropertyTabTableData: (rows) => rows,
}));
jest.mock('@/services/processes/api', () => ({
  getProcessDetail: (...args) => mockApi.detail(...args),
  createProcess: (...args) => mockApi.create(...args),
  createProcessVersion: (...args) => mockApi.createVersion(...args),
  getProcessExchange: (...args) => mockApi.exchanges(...args),
}));
jest.mock('@/services/processes/util', () => ({
  genProcessFromData: (...args) => mockFromData(...args),
  genProcessExchangeTableData: (rows) => rows,
}));
jest.mock('@/services/unitgroups/api', () => ({
  getUnitGroupDetail: (...args) => mockApi.detail(...args),
  createUnitGroup: (...args) => mockApi.create(...args),
  createUnitGroupVersion: (...args) => mockApi.createVersion(...args),
}));
jest.mock('@/services/unitgroups/util', () => ({
  genUnitGroupFromData: (...args) => mockFromData(...args),
  genUnitTableData: (rows) =>
    rows.map((row) => ({ ...row, dataSetInternalID: String(row['@dataSetInternalID']) })),
}));
jest.mock('@/services/general/util', () => ({
  formatDateTime: () => '2026-12-08',
  getImportedId: () => mockState.importedId,
  isSupabaseDuplicateKeyError: () => mockState.duplicate,
  getUnitData: (...args) => mockApi.units(...args),
  getLangText: (value) => (typeof value === 'string' ? value : ''),
  jsonToList: (value) =>
    value === null || value === undefined ? [] : Array.isArray(value) ? value : [value],
}));
jest.mock('@/services/processes/allocation', () => ({
  canRetainAllocationDraft: (...args) => mockAllocation.retain(...args),
  nextExchangeId: (rows) => String(rows.length),
}));
jest.mock('@/services/processes/allocationTargets', () => ({
  verifyAllocationProductProblems: (...args) => mockAllocation.verify(...args),
}));
jest.mock('@/pages/Processes/Components/Exchange/allocationIssues', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Processes/Components/Exchange/allocationFeedback', () => ({
  allocationProblemText: () => 'Allocation invalid',
}));
jest.mock('@/pages/Utils/review', () => ({
  getRejectedComments: (...args) => mockComments(...args),
  mergeCommentsToData: jest.fn(),
}));
jest.mock('@/pages/Utils', () => ({ getClassificationValues: () => [] }));
jest.mock('@/components/LangTextItem/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/LevelTextItem/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/LocationTextItem/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Contacts/Components/select/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Sources/Components/select/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Flows/Components/select/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Unitgroups/Components/select/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Flows/Components/Property/view', () => ({
  __esModule: true,
  default: () => <span>property-dialog</span>,
}));
jest.mock('@/pages/Unitgroups/Components/Unit/view', () => ({
  __esModule: true,
  default: () => <span>unit-dialog</span>,
}));
jest.mock('@/pages/Processes/Components/Exchange/view', () => ({
  __esModule: true,
  default: () => <span>exchange-dialog</span>,
}));
jest.mock('@/pages/Processes/Components/Exchange/column', () => ({
  getExchangeColumns: () => [],
  PROCESS_EXCHANGE_TABLE_SCROLL: {},
}));
jest.mock('@/pages/Processes/Components/Review/view', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Processes/Components/Compliance/view', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Processes/Components/finalResultsPanel', () => ({
  __esModule: true,
  default: () => <div>final-results</div>,
}));
jest.mock('@/components/DatasetDetailFeedback', () => ({
  __esModule: true,
  default: (props) => {
    mockState.readFeedback = props;
    return <div role='alert'>{props.problem}</div>;
  },
}));

export const flush = async (fn = () => {}) => {
  await act(async () => {
    await fn();
  });
};
export const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
export const baseTab = (extra = {}) => ({
  key: 'draft',
  id: 'record',
  version: '1.0',
  lang: 'en',
  ...extra,
});
export const baseProps = {
  id: 'record',
  version: '1.0',
  lang: 'en',
  buttonType: 'text',
  disabled: false,
};
export const meta = () => actions.updateTabMeta.mock.calls.at(-1)?.[1];
export function setup({ dataset, section, rowsKey, rowKey }) {
  beforeEach(() => {
    jest.clearAllMocks();
    controllers.clear();
    Object.keys(state).forEach((key) => delete state[key]);
    Object.assign(state, {
      mounted: false,
      identity: { initialState: { currentUser: { userid: 'owner' } } },
    });
    fromData.mockReset().mockImplementation((value) => value);
    api.detail.mockReset().mockResolvedValue({
      data: {
        stateCode: 0,
        json: {
          [dataset]: {
            [section]: { dataSetInformation: { 'common:UUID': 'record' } },
            administrativeInformation: {
              publicationAndOwnership: { 'common:dataSetVersion': '1.0' },
            },
            [rowsKey]: { [rowKey]: [] },
          },
        },
      },
    });
    api.create.mockReset().mockResolvedValue({ data: [{ id: 'new-uuid' }] });
    api.createVersion.mockReset().mockResolvedValue({ data: [{}] });
    api.units.mockReset().mockImplementation(async (_type, rows) => rows);
    api.exchanges.mockReset().mockImplementation(async (rows) => ({ data: rows, success: true }));
    api.flowStates.mockReset().mockResolvedValue({ data: [], error: null });
    cache.summary
      .mockReset()
      .mockReturnValue({ name: 'Workspace record', references: [], userId: 'owner', stateCode: 0 });
    actions.getCreateCallbacks.mockReset().mockReturnValue(undefined);
    validate.mockReset().mockResolvedValue({});
    allocation.verify.mockReset().mockResolvedValue([]);
    allocation.retain.mockReset().mockReturnValue(false);
    comments.mockReset().mockResolvedValue([]);
  });
  afterEach(cleanup);
}

export async function mount(Component, tab = {}, surface = 'tab') {
  const result = render(<Component tab={baseTab(tab)} surface={surface} />);
  await flush();
  return result;
}
export { act, cleanup, fireEvent, render, screen, waitFor };

export function workspaceCoverage({
  type,
  dataset,
  section,
  rowsKey,
  rowKey,
  Create,
  CreateWorkspace,
  View,
  ViewWorkspace,
}) {
  const isProcess = type === 'process';
  const rowsMethod = isProcess
    ? 'getExchanges'
    : type === 'flow'
      ? 'getFlowProperties'
      : 'getUnits';
  const rowMethod = isProcess ? 'getExchange' : type === 'flow' ? 'getFlowProperty' : 'getUnit';
  const contextMethod = isProcess
    ? 'getProcessContext'
    : type === 'flow'
      ? 'getFlowContext'
      : 'getUnitGroupContext';
  const addMethod = type === 'flow' ? 'addFlowProperty' : 'addUnit';
  const updateMethod = isProcess
    ? 'updateExchange'
    : type === 'flow'
      ? 'updateFlowProperty'
      : 'updateUnit';
  const rowsProp = isProcess
    ? 'exchangeDataSource'
    : type === 'flow'
      ? 'propertyDataSource'
      : 'unitDataSource';
  const onRows = isProcess ? 'onExchangeData' : type === 'flow' ? 'onPropertyData' : 'onUnitData';
  const onAdd = isProcess
    ? 'onExchangeDataCreate'
    : type === 'flow'
      ? 'onPropertyDataCreate'
      : 'onUnitDataCreate';
  const controller = () => controllers.get('draft');
  const row = (id, name = 'row') => ({
    '@dataSetInternalID': id,
    name,
    meanValue: '1',
    quantitativeReference: false,
  });
  const change = async (values = {}, key = section) => {
    await flush(() => state.fields.formRef.current.setFieldsValue(values));
    await flush(() => state.fields.onTabChange(key));
    await flush(() => state.fields.onData());
    await flush(() => state.form.onValuesChange());
  };
  describe(`${type} workspace create and view`, () => {
    setup({ dataset, section, rowsKey, rowKey });
    it.each(['create', 'copy', 'createVersion'])(
      'routes %s to the host with reload callback',
      async (actionType) => {
        state.mounted = true;
        const reload = jest.fn();
        render(
          <Create
            {...baseProps}
            actionType={actionType}
            newVersion='2.0'
            actionRef={{ current: { reload } }}
          />,
        );
        fireEvent.click(screen.getByRole('button'));
        expect(actions.openCreateDraft).toHaveBeenCalledWith(
          expect.objectContaining({
            type,
            actionType,
            sourceId: 'record',
            sourceVersion: '1.0',
            newVersion: '2.0',
          }),
        );
        await actions.openCreateDraft.mock.calls.at(-1)[0].onCreated();
        expect(reload).toHaveBeenCalledWith(true);
      },
    );
    it('imports once into the host and reload tolerates missing actionRef', async () => {
      state.mounted = true;
      const onClose = jest.fn();
      const data = [{ [dataset]: {} }];
      const view = render(<Create lang='en' importData={data} onClose={onClose} />);
      await flush();
      expect(actions.openCreateDraft).toHaveBeenCalledTimes(1);
      await actions.openCreateDraft.mock.calls[0][0].onCreated();
      view.rerender(<Create lang='fr' importData={data} onClose={onClose} />);
      expect(actions.openCreateDraft).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalled();
    });
    it('keeps explicitly disabled workspace imports in a drawer', async () => {
      state.mounted = true;
      render(<Create lang='en' disableWorkspace importData={[{ [dataset]: {} }]} />);
      await flush();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(actions.openCreateDraft).not.toHaveBeenCalled();
      await change();
      await flush(() => state.fields[onAdd](row('9')));
      await flush(() => state.fields[onRows]([row('3')]));
      expect(state.fields[rowsProp]).toEqual([row('3')]);
      await flush(() => state.drawer.onClose());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    it('creates a draft, tracks edits and preserves row identities on updates', async () => {
      await mount(CreateWorkspace, {}, 'peek');
      await screen.findByTestId('fields');
      expect(controller()[contextMethod]()).toEqual({ lang: 'en', disabled: false });
      expect(meta().dirty).toBe(false);
      await change({ [section]: { name: 'changed' } });
      expect(meta().dirty).toBe(true);
      await flush(() => state.fields[onAdd](row('8')));
      expect(state.fields[rowsProp][0]['@dataSetInternalID']).toBe('0');
      await flush(() => state.fields[onRows]([row('2'), row('bad')]));
      if (isProcess) await flush(() => controller().replaceExchanges([row('2'), row('bad')]));
      else await flush(() => controller()[addMethod]({ name: 'added' }));
      expect(controller()[rowMethod]('2')).toEqual(row('2'));
      expect(controller()[rowMethod]('missing')).toBeUndefined();
      await flush(() =>
        controller()[updateMethod]('2', { name: 'updated', '@dataSetInternalID': '999' }),
      );
      expect(controller()[rowMethod]('2').name).toBe('updated');
      expect(controller()[rowMethod]('2')['@dataSetInternalID']).toBe('2');
      if (isProcess) {
        await flush(() => controller().updateExchange('2', { quantitativeReference: true }));
        expect(controller().getExchange('bad').quantitativeReference).toBe(false);
      } else expect(controller()[rowsMethod]().at(-1)['@dataSetInternalID']).toBe('3');
      await flush(() => state.fields.onTabChange(rowsKey));
      expect(actions.setActiveSection).toHaveBeenCalledWith('draft', rowsKey);
      await flush(() => state.fields.onData());
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(actions.closeTab).toHaveBeenCalledWith('draft');
    });
    it('saves through the workspace action bar and runs the creation callback', async () => {
      const onCreated = jest.fn();
      actions.getCreateCallbacks.mockReturnValue({ onCreated });
      await mount(CreateWorkspace, { createConfig: { newVersion: '2.0' } }, 'peek');
      await screen.findByTestId('fields');
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(actions.closeTab).toHaveBeenCalledWith('draft'));
      expect(onCreated).toHaveBeenCalled();
      expect(cache.invalidate).toHaveBeenCalledWith(type, 'new-uuid', '2.0');
    });
    it.each(['callback', 'empty-callback', 'validation', 'duplicate', 'error', 'throw'])(
      'handles %s on workspace save',
      async (kind) => {
        if (kind === 'callback')
          actions.getCreateCallbacks.mockReturnValue({
            onCreated: jest.fn().mockRejectedValue(new Error('callback failed')),
          });
        if (kind === 'empty-callback') actions.getCreateCallbacks.mockReturnValue({});
        if (kind === 'validation') validate.mockRejectedValue(new Error('invalid fields'));
        if (kind === 'duplicate' || kind === 'error') {
          state.duplicate = kind === 'duplicate';
          api.create.mockResolvedValue({ error: { message: 'service failed' } });
        }
        if (kind === 'throw') api.create.mockRejectedValue(new Error('network failed'));
        await mount(CreateWorkspace);
        await screen.findByTestId('fields');
        let saved;
        await flush(async () => {
          saved = await controller().save();
        });
        expect(saved).toBe(kind === 'callback' || kind === 'empty-callback');
        if (kind === 'validation') expect(feedback).toHaveBeenCalled();
        else if (kind !== 'empty-callback') expect(message.error).toHaveBeenCalled();
        if (kind === 'callback') expect(actions.closeTab).toHaveBeenCalledWith('draft');
      },
    );
    it('blocks controller writes until the detail has loaded and rejects a missing form', async () => {
      const pending = deferred();
      api.detail.mockReturnValue(pending.promise);
      await mount(CreateWorkspace, {
        createConfig: { actionType: 'copy', sourceId: 'record', sourceVersion: '1.0' },
      });
      await screen.findByTestId('fields');
      await flush(async () => {
        expect(await controller().save()).toBe(false);
        if (isProcess) controller().replaceExchanges([row('4')]);
        else controller()[addMethod](row('4'));
        controller()[updateMethod]('4', { name: 'ignored' });
      });
      expect(controller()[rowsMethod]()).toEqual([]);
      expect(controller()[contextMethod]().disabled).toBe(true);
      await flush(() => pending.resolve({ data: { json: { [dataset]: {} } } }));
      expect(controller()[contextMethod]().disabled).toBe(false);
      const ref = state.fields.formRef;
      const form = ref.current;
      ref.current = null;
      await flush(async () => expect(await controller().save()).toBe(false));
      ref.current = form;
    });
    it.each([
      {},
      { actionType: 'copy', sourceId: 'record' },
      { actionType: 'copy', sourceVersion: '1.0' },
    ])('guards incomplete detail identity %j', async (createConfig) => {
      if (!createConfig.actionType) createConfig.actionType = 'copy';
      await mount(CreateWorkspace, { createConfig });
      await screen.findByTestId('fields');
      expect(api.detail).not.toHaveBeenCalled();
      await flush(async () => expect(await controller().save()).toBe(false));
      expect(controller()[contextMethod]().disabled).toBe(true);
    });
    it.each([undefined, '1.5'])(
      'uses version fallback %s and closes successful workspace draft',
      async (version) => {
        await mount(CreateWorkspace, { createConfig: { sourceVersion: version } });
        await screen.findByTestId('fields');
        await flush(() => state.fields.formRef.current.resetFields());
        await flush(async () => expect(await controller().save()).toBe(true));
        expect(cache.invalidate).toHaveBeenCalledWith(type, 'new-uuid', version ?? '');
      },
    );
    it('copies a singleton row and changes the version for createVersion', async () => {
      const data = {
        administrativeInformation: { publicationAndOwnership: {} },
        [rowsKey]: { [rowKey]: type === 'flow' ? row('7') : [row('7')] },
      };
      api.detail.mockResolvedValue({ data: { json: { [dataset]: data } } });
      await mount(CreateWorkspace, {
        activeSection: rowsKey,
        createConfig: {
          actionType: 'createVersion',
          sourceId: 'record',
          sourceVersion: '1.0',
          newVersion: '2.0',
        },
      });
      await screen.findByTestId('fields');
      await waitFor(() => expect(controller()[rowsMethod]()).toHaveLength(1));
      expect(state.fields.activeTabKey).toBe(rowsKey);
      await flush(async () => expect(await controller().save()).toBe(true));
      expect(api.createVersion).toHaveBeenCalledWith('record', '1.0', expect.any(Object));
      expect(cache.invalidate).toHaveBeenCalledWith(type, 'record', '2.0');
    });
    it('imports into a workspace and reports the version from form values', async () => {
      state.importedId = 'imported';
      const data = {
        administrativeInformation: { publicationAndOwnership: { 'common:dataSetVersion': '3.0' } },
        [rowsKey]: { [rowKey]: [] },
      };
      await mount(CreateWorkspace, { createConfig: { importData: [{ [dataset]: data }] } });
      await screen.findByTestId('fields');
      await flush(async () => expect(await controller().save()).toBe(true));
      expect(api.create).toHaveBeenCalledWith('imported', expect.any(Object));
      expect(cache.invalidate).toHaveBeenCalledWith(type, 'imported', '3.0');
    });
    it('preserves local drawer cancellation and close icon behavior', async () => {
      render(<Create lang='en' />);
      fireEvent.click(screen.getByRole('button'));
      await screen.findByTestId('fields');
      await change();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button'));
      await screen.findByTestId('fields');
      fireEvent.click(screen.getByRole('button', { name: 'close-icon' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    it('supports a successful drawer submission without a reload ref', async () => {
      render(<Create lang='en' />);
      fireEvent.click(screen.getByRole('button'));
      await screen.findByTestId('fields');
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(api.create).toHaveBeenCalled();
    });
    it('registers a readonly view controller and metadata with deduplicated references', async () => {
      const reference = { type: 'source', id: 'source-id', version: '1.0', label: 'Source' };
      cache.summary.mockReturnValue({
        name: 'Workspace record',
        references: [reference, reference],
        userId: 'owner',
        stateCode: 0,
      });
      api.detail.mockResolvedValue({
        data: {
          stateCode: 0,
          json: { [dataset]: { [rowsKey]: { [rowKey]: [row('0'), row('1')] } } },
        },
      });
      const result = await mount(ViewWorkspace, { activeSection: rowsKey });
      await waitFor(() => expect(controller()[rowsMethod]()).toHaveLength(2));
      expect(await controller().save()).toBe(false);
      expect(controller()[rowMethod]('1')).toEqual(row('1'));
      expect(controller()[contextMethod]()).toEqual({ lang: 'en', disabled: true });
      expect(meta().title).toBe('Workspace record');
      expect(meta().dependencies).toHaveLength(1);
      expect(state.card.activeTabKey).toBe(rowsKey);
      const peek = screen
        .queryAllByRole('button')
        .find((button) => button.textContent === 'view-icon');
      if (peek) {
        fireEvent.click(peek);
        expect(actions.openPeek).toHaveBeenCalled();
      }
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      expect(actions.openEntity).toHaveBeenCalledWith(
        expect.objectContaining({ type, mode: 'edit' }),
      );
      result.unmount();
      expect(controllers.size).toBe(0);
    });
    it.each([
      { canEdit: true, surface: 'peek', editable: true },
      { canEdit: false, editable: false },
      { canEdit: true, disabled: true, editable: false },
      { owner: 'other', editable: false },
      { identity: {}, owner: undefined, editable: false },
      { identity: { initialState: {} }, editable: false },
      { stateCode: 'draft', editable: false },
      { stateCode: 20, editable: false },
      { name: '-', references: undefined, editable: true },
    ])('applies edit permission and metadata fallback %j', async (testCase) => {
      if (testCase.identity) state.identity = testCase.identity;
      cache.summary.mockReturnValue({
        name: testCase.name ?? 'Record',
        references: testCase.references,
        userId: 'owner',
        stateCode: testCase.stateCode ?? 0,
        ...('owner' in testCase ? { userId: testCase.owner } : {}),
      });
      await mount(
        ViewWorkspace,
        { canEdit: testCase.canEdit, disabled: testCase.disabled },
        testCase.surface ?? 'tab',
      );
      await flush();
      expect(!!screen.queryByRole('button', { name: 'Edit' })).toBe(testCase.editable);
      if (testCase.name === '-') expect(meta().title).toBe('record');
    });
    it('routes normal and automatic view actions to the host once', async () => {
      state.mounted = true;
      const result = render(<View {...baseProps} />);
      fireEvent.click(screen.getByRole('button'));
      expect(actions.openEntityFromSurface).toHaveBeenCalledWith(
        'peek',
        expect.objectContaining({ type, mode: 'view' }),
      );
      result.unmount();
      actions.openEntityFromSurface.mockClear();
      const auto = render(<View {...baseProps} autoOpen />);
      await flush();
      auto.rerender(<View {...baseProps} lang='fr' autoOpen />);
      await flush();
      expect(actions.openEntityFromSurface).toHaveBeenCalledTimes(1);
    });
    it('keeps section selection synchronized and tolerates invalid sections', async () => {
      const result = await mount(ViewWorkspace, { activeSection: 'unknown' });
      expect(actions.setActiveSection).toHaveBeenCalledWith('draft', section);
      result.rerender(
        <ViewWorkspace
          tab={baseTab({ activeSection: 'administrativeInformation' })}
          surface='tab'
        />,
      );
      await flush();
      expect(state.card.activeTabKey).toBe('administrativeInformation');
      await flush(() => state.card.onTabChange(section));
      expect(actions.setActiveSection).toHaveBeenCalledWith('draft', section);
    });
    it('rejects late view detail completions after unmount', async () => {
      const pending = deferred();
      api.detail.mockReturnValue(pending.promise);
      const view = await mount(ViewWorkspace);
      view.unmount();
      await flush(() => pending.resolve({ data: { json: { [dataset]: {} } } }));
      expect(cache.summary).not.toHaveBeenCalled();
    });
    it('handles active and cancelled detail failures', async () => {
      api.detail.mockRejectedValue(new Error('read failed'));
      const view = await mount(ViewWorkspace);
      expect(screen.getByTestId('spin')).toHaveAttribute('data-spinning', 'false');
      view.unmount();
      const pending = deferred();
      api.detail.mockReturnValue(pending.promise);
      const cancelled = await mount(ViewWorkspace);
      cancelled.unmount();
      await flush(() => pending.reject(new Error('late error')));
    });
  });
}

export function specializedCoverage({
  type,
  dataset,
  section,
  rowsKey,
  rowKey,
  CreateWorkspace,
  View,
  ViewWorkspace,
}) {
  describe(`${type} workspace edge cases`, () => {
    setup({ dataset, section, rowsKey, rowKey });
    if (type === 'process') {
      it.each(['create', 'createVersion'])(
        'retains existing allocation drafts on %s',
        async (actionType) => {
          allocation.verify.mockResolvedValue([{ code: 'invalid' }]);
          allocation.retain.mockReturnValue(true);
          await mount(CreateWorkspace, {
            createConfig: { actionType, sourceId: 'record', sourceVersion: '1.0' },
          });
          await screen.findByTestId('fields');
          let saved;
          await flush(async () => {
            saved = await controllers.get('draft').save();
          });
          expect(saved).toBe(true);
          expect(message.warning).toHaveBeenCalled();
          expect(
            (actionType === 'create' ? api.create : api.createVersion).mock.calls.at(-1).at(-1),
          ).toEqual({ allocationDraft: true });
        },
      );
      it.each(['unverified', 'invalid'])('blocks %s allocation problems', async (code) => {
        allocation.verify.mockResolvedValue([{ code }]);
        await mount(CreateWorkspace);
        await screen.findByTestId('fields');
        await flush(async () => expect(await controllers.get('draft').save()).toBe(false));
        expect(api.create).not.toHaveBeenCalled();
        expect(message.error).toHaveBeenCalledWith('Allocation invalid');
      });
      it('merges validation and compliance form slices through both change callbacks', async () => {
        await mount(CreateWorkspace);
        await screen.findByTestId('fields');
        for (const key of ['validation', 'complianceDeclarations']) {
          await flush(() => state.fields.onTabChange(key));
          await flush(() => state.fields.onData());
          await flush(() => state.form.onValuesChange());
          await flush(() =>
            state.fields.formRef.current.setFieldsValue({
              modellingAndValidation: { [key]: { value: key } },
            }),
          );
          await flush(() => state.fields.onData());
          await flush(() => state.form.onValuesChange());
        }
        await flush(() => state.fields.formRef.current.resetFields());
        await flush(() => state.fields.onData());
        await flush(() => state.form.onValuesChange());
        expect(meta().dirty).toBe(true);
      });
      it('ignores allocation verification after unmount', async () => {
        const pending = deferred();
        allocation.verify.mockReturnValue(pending.promise);
        const result = await mount(CreateWorkspace);
        result.unmount();
        await flush(() => pending.resolve([{ code: 'invalid' }]));
        expect(message.error).not.toHaveBeenCalled();
      });
      it('loads published calculation results and updates metadata', async () => {
        api.detail.mockResolvedValue({ data: { stateCode: 100, json: { processDataSet: {} } } });
        await mount(ViewWorkspace, { activeSection: 'calculationResults' });
        await flush();
        expect(screen.getByText('final-results')).toBeInTheDocument();
        expect(meta().sections).toContainEqual(
          expect.objectContaining({ key: 'calculationResults' }),
        );
      });
      it('retries a failed detail read and does not merge late review comments', async () => {
        api.detail.mockResolvedValueOnce({ success: false });
        const result = await mount(ViewWorkspace);
        expect(screen.getByRole('alert')).toHaveTextContent('failed');
        await flush(() => state.readFeedback.onRetry());
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        result.unmount();
        const pending = deferred();
        comments.mockReturnValue(pending.promise);
        const late = await mount(ViewWorkspace);
        late.unmount();
        await flush(() => pending.resolve([{}]));
      });
      it('opens row details in the workspace and keeps readonly rows accessible in peeks', async () => {
        state.tableRows = [{ dataSetInternalID: '0', referenceToFlowDataSet: 'Flow' }];
        const result = await mount(ViewWorkspace, { activeSection: 'exchanges' });
        fireEvent.click(screen.getAllByRole('button', { name: 'Details' })[0]);
        expect(actions.openPeek).toHaveBeenCalledWith(
          expect.objectContaining({ kind: 'exchange', label: 'Flow' }),
        );
        state.tableRows = [{ dataSetInternalID: '0', referenceToFlowDataSet: '' }];
        result.rerender(
          <ViewWorkspace tab={baseTab({ activeSection: 'exchanges' })} surface='tab' />,
        );
        await flush();
        fireEvent.click(screen.getAllByRole('button', { name: 'Details' })[0]);
        expect(actions.openPeek).toHaveBeenLastCalledWith(expect.objectContaining({ label: '#0' }));
        result.rerender(
          <ViewWorkspace tab={baseTab({ activeSection: 'exchanges' })} surface='peek' />,
        );
        await flush();
        expect(screen.getAllByText('exchange-dialog')).toHaveLength(2);
      });
    }
    if (type === 'unitgroup') {
      it('opens a unit without a name using its internal id', async () => {
        api.detail.mockResolvedValue({
          data: {
            json: {
              unitGroupDataSet: { units: { unit: [{ '@dataSetInternalID': '5', name: '' }] } },
            },
          },
        });
        await mount(ViewWorkspace, { activeSection: 'units' });
        fireEvent.click(screen.getByRole('button', { name: 'View' }));
        expect(actions.openPeek).toHaveBeenCalledWith(
          expect.objectContaining({ kind: 'unit', internalId: '5', label: '#5' }),
        );
      });
      it('defers field updates when queueMicrotask is unavailable', async () => {
        await mount(CreateWorkspace);
        await screen.findByTestId('fields');
        const original = globalThis.queueMicrotask;
        try {
          await flush(() => {
            globalThis.queueMicrotask = undefined;
            try {
              state.form.onValuesChange();
            } finally {
              globalThis.queueMicrotask = original;
            }
          });
        } finally {
          globalThis.queueMicrotask = original;
        }
        expect(state.fields.activeTabKey).toBe(section);
      });
    }
    it('opens a local automatic viewer and handles both close controls', async () => {
      const onDrawerClose = jest.fn();
      const result = render(<View {...baseProps} autoOpen onDrawerClose={onDrawerClose} />);
      await flush();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await flush(() => state.drawer.onClose());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      result.unmount();
      render(<View {...baseProps} />);
      fireEvent.click(screen.getByRole('button'));
      await flush();
      fireEvent.click(screen.getByRole('button', { name: 'close-icon' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
}
