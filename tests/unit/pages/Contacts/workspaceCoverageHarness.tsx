// @ts-nocheck
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// Keep the workspace boundary observable without loading its database-backed store.
const mockState: any = {};
const mockControllers = new Map();
const mockActions = {
  registerController: jest.fn((key, controller) => {
    mockControllers.set(key, controller);
    return () => mockControllers.delete(key);
  }),
  updateTabMeta: jest.fn(),
  setActiveSection: jest.fn(),
  openEntity: jest.fn(),
  openEntityFromSurface: jest.fn(),
  openCreateDraft: jest.fn(),
  closeTab: jest.fn(),
  getCreateCallbacks: jest.fn(),
  saveTab: jest.fn((key) => mockControllers.get(key)?.save()),
};
const mockMessage = { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() };
const mockApi = {
  detail: jest.fn(),
  create: jest.fn(),
  createVersion: jest.fn(),
  update: jest.fn(),
};
const mockCache = { invalidate: jest.fn(), summary: jest.fn() };
const mockReview = { submit: jest.fn(), validate: jest.fn(), check: jest.fn() };
const mockFiles = { thumbs: jest.fn(), upload: jest.fn(), remove: jest.fn() };
const mockFormFeedback = jest.fn();
const mockValidate = jest.fn();
const mockScroll = jest.fn();
const mockVisibleValidation = jest.fn(async (_ref, options) => options?.onSettled?.());
const mockSuggestedFix = jest.fn();
const mockFromData = jest.fn((value) => value);
const mockToJson = jest.fn((_id, value) => value);
const mockRefs = jest.fn(async () => ({ oldRefs: [], newRefs: [] }));
const mockRole = jest.fn();

jest.mock('@/contexts/workspaceHostContext', () => ({
  useWorkspaceHost: () => ({ mounted: mockState.mounted }),
  useWorkspaceSurface: () => 'peek',
}));
jest.mock('@/services/workspace/workspaceStore', () => ({
  workspaceActions: mockActions,
  // A controllable module-loading boundary for Sources' lazy runtime.
  then: (resolve) => {
    if (mockState.deferStore)
      mockState.storeResolvers.push(() => resolve({ workspaceActions: mockActions }));
    else resolve({ workspaceActions: mockActions });
  },
}));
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
  useModel: () => mockState.identity ?? {},
  getLocale: () => 'en-US',
}));
jest.mock('uuid', () => ({ v4: () => 'new-uuid' }));
jest.mock('@ant-design/icons', () => ({
  CloseOutlined: () => 'close-icon',
  CopyOutlined: () => 'copy-icon',
  PlusOutlined: () => 'plus-icon',
  FormOutlined: () => 'edit-icon',
  ProfileOutlined: () => 'view-icon',
}));
jest.mock('antd', () => {
  const React = require('react');
  const Container = ({ children }) => <div>{children}</div>;
  return {
    App: { useApp: () => ({ message: mockMessage }) },
    Button: ({ children, onClick, disabled, icon }) => (
      <button type='button' disabled={disabled} onClick={onClick}>
        {icon}
        {children}
      </button>
    ),
    Space: Container,
    Spin: ({ children, spinning }) => (
      <div data-testid='spin' data-spinning={!!spinning}>
        {children}
      </div>
    ),
    Tooltip: Container,
    Divider: Container,
    Drawer: (props) => {
      mockState.drawer = props;
      return props.open ? (
        <div role='dialog'>
          {props.title}
          {props.extra}
          {props.children}
          {props.footer}
        </div>
      ) : null;
    },
    Card: ({ children, tabList, onTabChange, activeTabKey }) => (
      <section data-section={activeTabKey}>
        {tabList?.map(({ key, tab }) => (
          <button type='button' key={key} onClick={() => onTabChange(key)}>
            {tab}
          </button>
        ))}
        {children}
      </section>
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
    Image: ({ src }) => <img alt='' src={src} />,
    theme: { useToken: () => ({ token: {} }) },
  };
});
jest.mock('@/components/WorkspaceForm', () => ({
  WorkspaceActionBar: ({ children }) => <footer>{children}</footer>,
  WorkspaceFormContainer: ({ children }) => <main>{children}</main>,
}));
jest.mock('@/components/LoadingDisabledActionGroup', () => ({
  __esModule: true,
  default: ({ children }) => <div>{children}</div>,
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
      const api = {
        getFieldsValue: () => values.current,
        getFieldValue: (path) => path.reduce((value, key) => value?.[key], values.current),
        resetFields: () => {
          values.current = {};
          update();
        },
        setFieldsValue: (next) => {
          values.current = { ...values.current, ...next };
          update();
        },
        validateFields: (...args) => mockValidate(...args),
        scrollToField: mockScroll,
        submit: () => {
          if (mockState.submitThrows) throw new Error('submit failed');
          return props.onFinish();
        },
      };
      React.useImperativeHandle(props.formRef, () => api);
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void props.onFinish();
          }}
        >
          {props.submitter?.render?.()}
          {props.children}
        </form>
      );
    },
  };
});
const mockFields = (props) => {
  mockState.fields = props;
  return <div data-testid='fields' data-section={props.activeTabKey} />;
};
jest.mock('@/pages/Contacts/Components/form', () => ({
  ContactForm: (props) => mockFields(props),
}));
jest.mock('@/pages/Contacts/Components/workspaceForm', () => ({
  ContactWorkspaceForm: (props) => mockFields(props),
}));
jest.mock('@/pages/Flowproperties/Components/form', () => ({
  FlowpropertyForm: (props) => mockFields(props),
}));
jest.mock('@/pages/Flowproperties/Components/workspaceForm', () => ({
  FlowpropertyWorkspaceForm: (props) => mockFields(props),
}));
jest.mock('@/pages/Sources/Components/form', () => ({ SourceForm: (props) => mockFields(props) }));
jest.mock('@/pages/Sources/Components/workspaceForm', () => ({
  SourceWorkspaceForm: (props) => mockFields(props),
}));
jest.mock('@/components/DatasetSubmitReviewButton', () => ({
  __esModule: true,
  default: (props) => {
    mockState.reviewButton = props;
    return (
      <button type='button' onClick={props.onSuccess}>
        review-success
      </button>
    );
  },
}));
jest.mock('@/components/RefsOfNewVersionDrawer', () => ({
  __esModule: true,
  default: (props) => {
    mockState.refsDrawer = props;
    return null;
  },
}));
jest.mock('@/components/ValidationIssueModal', () => ({
  showValidationIssueModal: (options) => {
    mockState.modal = options;
  },
}));
jest.mock('@/pages/Utils/validation/formFeedback', () => ({
  ...jest.requireActual('@/pages/Utils/validation/formFeedback'),
  useFormValidationFeedback: () => mockFormFeedback,
  useDeferredDraftSubmit:
    ({ formRef }) =>
    () =>
      formRef.current?.submit(),
}));
jest.mock('@/pages/Utils/validation/formSupport', () => ({
  ...jest.requireActual('@/pages/Utils/validation/formSupport'),
  validateVisibleFormFields: (...args) => mockVisibleValidation(...args),
}));
jest.mock('@/pages/Utils/validation/messages', () => ({
  ...jest.requireActual('@/pages/Utils/validation/messages'),
  getSdkSuggestedFixMessage: (...args) => mockSuggestedFix(...args),
}));
jest.mock('@/pages/Utils/review', () => ({
  ReffPath: jest.fn().mockImplementation(() => ({ findProblemNodes: () => mockState.problems })),
  checkData: (...args) => mockReview.check(...args),
  validateDatasetWithSdk: (...args) => mockReview.validate(...args),
  submitDatasetReview: (...args) => mockReview.submit(...args),
  getErrRefTab: () => mockState.refTab,
  getAllRefObj: () => [],
  getRefTableName: () => '',
  buildValidationIssues: () => mockState.validationIssues,
  enrichValidationIssuesWithOwner: async (issues) => issues,
  collectValidationIssueRefTabNames: ({ refs, resolveTabName }) => {
    refs.forEach(resolveTabName);
    return { getRefTabNames: () => mockState.refTabs, tabNames: mockState.refTabs };
  },
}));
jest.mock('@/pages/Utils/updateReference', () => ({
  getRefsOfCurrentVersion: (...args) => mockRefs(...args),
  getRefsOfNewVersion: (...args) => mockRefs(...args),
  updateRefsData: (data) => data,
}));
jest.mock('@/pages/Contacts/sdkValidation', () => ({
  normalizeContactSdkValidationDetails: () => mockState.sdkDetails,
}));
jest.mock('@/pages/Flowproperties/sdkValidation', () => ({
  normalizeFlowpropertySdkValidationDetails: () => mockState.sdkDetails,
}));
jest.mock('@/pages/Sources/sdkValidation', () => ({
  normalizeSourceSdkValidationDetails: () => mockState.sdkDetails,
}));
jest.mock('@/services/contacts/api', () => ({
  getContactDetail: (...args) => mockApi.detail(...args),
  createContact: (...args) => mockApi.create(...args),
  createContactVersion: (...args) => mockApi.createVersion(...args),
  updateContact: (...args) => mockApi.update(...args),
}));
jest.mock('@/services/contacts/util', () => ({
  genContactFromData: (...args) => mockFromData(...args),
  genContactJsonOrdered: (...args) => mockToJson(...args),
}));
jest.mock('@/services/flowproperties/api', () => ({
  getFlowpropertyDetail: (...args) => mockApi.detail(...args),
  createFlowproperties: (...args) => mockApi.create(...args),
  createFlowpropertiesVersion: (...args) => mockApi.createVersion(...args),
  updateFlowproperties: (...args) => mockApi.update(...args),
}));
jest.mock('@/services/flowproperties/util', () => ({
  genFlowpropertyFromData: (...args) => mockFromData(...args),
  genFlowpropertyJsonOrdered: (...args) => mockToJson(...args),
}));
jest.mock('@/services/sources/api', () => ({
  getSourceDetail: (...args) => mockApi.detail(...args),
  createSource: (...args) => mockApi.create(...args),
  createSourceVersion: (...args) => mockApi.createVersion(...args),
  updateSource: (...args) => mockApi.update(...args),
}));
jest.mock('@/services/sources/util', () => ({
  genSourceFromData: (...args) => mockFromData(...args),
  genSourceJsonOrdered: (...args) => mockToJson(...args),
}));
jest.mock('@/services/general/api', () => ({
  hasLangNormalizationDraftChanges: (result) => !!result?.normalizedJsonOrdered,
  getRefData: jest.fn(),
  publishDatasetApi: async () => ({ data: [{}] }),
}));
jest.mock('@/services/general/util', () => ({
  isValidURL: () => false,
  formatDateTime: () => '2026-01-01',
  getImportedId: () => mockState.importedId,
  isSupabaseDuplicateKeyError: () => mockState.duplicate,
  getLangList: (value) => value ?? [],
  jsonToList: (value) => value ?? [],
  listToJson: (value) => (Array.isArray(value) ? value[0] : value),
}));
jest.mock('@/services/roles/api', () => ({
  getReviewUserRoleApi: (...args) => mockRole(...args),
  getUserTeamId: async () => '',
}));
jest.mock('@/services/supabase/key', () => ({ supabaseStorageBucket: 'sources' }));
jest.mock('@/services/supabase/storage', () => ({
  getThumbFileUrls: (...args) => mockFiles.thumbs(...args),
  uploadFile: (...args) => mockFiles.upload(...args),
  removeFile: (...args) => mockFiles.remove(...args),
}));
jest.mock('@/components/LangTextItem/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/LevelTextItem/description', () => ({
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
jest.mock('@/components/FileViewer/gallery', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/Flowproperties/Components/select/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Unitgroups/Components/select/description', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Utils', () => ({ getClassificationValues: () => [], getUnitData: () => [] }));

export const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

export function workspaceCoverage({
  type,
  dataset,
  section,
  Create,
  CreateWorkspace,
  Edit,
  EditWorkspace,
  View,
  ViewWorkspace,
}) {
  const tabKey = `${type}:record:1.0`;
  const tab = (extra = {}) => ({ key: tabKey, id: 'record', version: '1.0', lang: 'en', ...extra });
  const props = {
    id: 'record',
    version: '1.0',
    lang: 'en',
    buttonType: 'text',
    setViewDrawerVisible: jest.fn(),
  };
  const makeData = () => ({
    id: 'record',
    [section]: {
      dataSetInformation: {
        'common:UUID': 'record',
        telephone: '123',
        telefax: '456',
        email: 'a@example.com',
        WWWAddress: 'https://example.com',
      },
    },
    administrativeInformation: {
      dataEntryBy: { 'common:timeStamp': 'today' },
      publicationAndOwnership: {
        'common:dataSetVersion': '1.0',
        'common:permanentDataSetURI': 'uri:record',
      },
    },
  });
  const controller = () => mockControllers.get(tabKey);
  const meta = () =>
    mockActions.updateTabMeta.mock.calls.filter(([key]) => key === tabKey).at(-1)?.[1];
  const flush = async (fn = () => {}) => {
    await act(async () => {
      await fn();
    });
  };
  const mountedEditor = async (extra = {}, surface = 'tab') => {
    const view = render(<EditWorkspace tab={tab(extra)} surface={surface} />);
    await waitFor(() => expect(controller()).toBeTruthy());
    await waitFor(() =>
      expect(screen.getByTestId('spin')).toHaveAttribute('data-spinning', 'false'),
    );
    await screen.findByTestId('fields');
    return view;
  };
  const mountedCreator = async (extra = {}, surface = 'tab') => {
    const view = render(<CreateWorkspace tab={tab(extra)} surface={surface} />);
    await waitFor(() => expect(controller()).toBeTruthy());
    await screen.findByTestId('fields');
    return view;
  };
  describe(`${type} workspace CRUD`, () => {
    beforeEach(() => {
      jest.clearAllMocks();
      mockControllers.clear();
      Object.keys(mockState).forEach((key) => delete mockState[key]);
      Object.assign(mockState, {
        mounted: false,
        identity: { initialState: { currentUser: { userid: 'owner' } } },
        problems: [],
        sdkDetails: [],
        validationIssues: [],
        refTabs: [],
        refTab: section,
        storeResolvers: [],
      });
      mockFromData.mockReset().mockImplementation((value) => value);
      mockToJson.mockReset().mockImplementation((_id, value) => ({ [dataset]: value }));
      mockApi.detail
        .mockReset()
        .mockResolvedValue({ data: { stateCode: 0, json: { [dataset]: makeData() } } });
      mockApi.update
        .mockReset()
        .mockResolvedValue({ data: [{ state_code: 0, rule_verification: true }] });
      mockApi.create.mockReset().mockResolvedValue({ data: [{ id: 'new-uuid' }] });
      mockApi.createVersion.mockReset().mockResolvedValue({ data: [{}] });
      mockCache.summary.mockReset().mockImplementation(() => ({
        name: 'Workspace record',
        references: [],
        userId: 'owner',
        stateCode: 0,
      }));
      mockActions.getCreateCallbacks.mockReset().mockReturnValue(undefined);
      mockReview.submit.mockReset().mockResolvedValue({ data: [{}] });
      mockReview.validate.mockReset().mockReturnValue({ success: true, issues: [] });
      mockReview.check.mockReset().mockResolvedValue(undefined);
      mockValidate.mockReset().mockResolvedValue({});
      mockRefs.mockReset().mockResolvedValue({ oldRefs: [], newRefs: [] });
      mockRole.mockReset().mockResolvedValue(null);
      mockFiles.thumbs.mockReset().mockResolvedValue([]);
      mockFiles.upload.mockReset().mockResolvedValue({});
      mockFiles.remove.mockReset().mockResolvedValue({});
      mockVisibleValidation
        .mockReset()
        .mockImplementation(async (_ref, options) => options?.onSettled?.());
      mockSuggestedFix.mockReset().mockReturnValue('');
    });
    afterEach(cleanup);

    it.each(['create', 'copy', 'createVersion'])(
      'routes %s actions to the mounted workspace and keeps the reload callback',
      async (actionType) => {
        mockState.mounted = true;
        const reload = jest.fn();
        render(
          <Create
            {...props}
            actionType={actionType}
            newVersion='2.0'
            actionRef={{ current: { reload } }}
          />,
        );
        fireEvent.click(screen.getByRole('button'));
        await waitFor(() => expect(mockActions.openCreateDraft).toHaveBeenCalled());
        expect(mockActions.openCreateDraft).toHaveBeenCalledWith(
          expect.objectContaining({
            type,
            actionType,
            sourceId: 'record',
            sourceVersion: '1.0',
            newVersion: '2.0',
          }),
        );
        await mockActions.openCreateDraft.mock.calls.at(-1)[0].onCreated();
        expect(reload).toHaveBeenCalledWith(true);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      },
    );

    it('consumes each imported payload once when routing to the workspace', async () => {
      mockState.mounted = true;
      const onClose = jest.fn();
      const importData = [{ [dataset]: makeData() }];
      const view = render(<Create {...props} importData={importData} onClose={onClose} />);
      await waitFor(() => expect(mockActions.openCreateDraft).toHaveBeenCalledTimes(1));
      view.rerender(<Create {...props} importData={importData} onClose={onClose} />);
      expect(mockActions.openCreateDraft).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalled();
    });

    it('keeps the explicit standalone creator available inside a workspace host', async () => {
      mockState.mounted = true;
      render(<Create {...props} disableWorkspace />);
      fireEvent.click(screen.getByRole('button'));
      await screen.findByRole('dialog');
      expect(mockActions.openCreateDraft).not.toHaveBeenCalled();
    });

    it('publishes edited creator metadata, validates and saves, calls the create callback, and closes', async () => {
      const onCreated = jest.fn();
      mockActions.getCreateCallbacks.mockReturnValue({ onCreated });
      const view = await mountedCreator({}, 'peek');
      expect(meta().dirty).toBe(false);
      await flush(() => {
        mockState.form.formRef.current.setFieldsValue({ [section]: { changed: true } });
        mockState.form.onValuesChange();
        mockState.fields.onData();
      });
      expect(meta().dirty).toBe(true);
      await flush(() => mockState.fields.onTabChange('administrativeInformation'));
      expect(mockActions.setActiveSection).toHaveBeenCalledWith(
        tabKey,
        'administrativeInformation',
      );
      await flush(async () => expect(await controller().save()).toBe(true));
      expect(mockValidate).toHaveBeenCalled();
      expect(mockCache.invalidate).toHaveBeenCalledWith(type, 'new-uuid', expect.any(String));
      expect(onCreated).toHaveBeenCalledTimes(1);
      expect(mockActions.closeTab).toHaveBeenCalledWith(tabKey);
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(mockActions.saveTab).toHaveBeenCalledWith(tabKey));
      await flush();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(mockActions.closeTab).toHaveBeenCalledWith(tabKey);
      view.unmount();
      expect(controller()).toBeUndefined();
    });

    it.each(['2.0', undefined])(
      'uses the configured version or the original version after creating a version (%s)',
      async (newVersion) => {
        await mountedCreator({
          activeSection: 'administrativeInformation',
          createConfig: {
            actionType: 'createVersion',
            sourceId: 'record',
            sourceVersion: '1.0',
            newVersion,
          },
        });
        await waitFor(() => expect(mockApi.detail).toHaveBeenCalled());
        await flush(async () => expect(await controller().save()).toBe(true));
        expect(mockApi.createVersion).toHaveBeenCalledWith('record', '1.0', expect.anything());
        expect(mockCache.invalidate).toHaveBeenCalledWith(type, 'record', newVersion ?? '1.0');
      },
    );

    it('reports callback errors but still closes a successfully saved creator', async () => {
      mockActions.getCreateCallbacks.mockReturnValue({
        onCreated: jest.fn().mockRejectedValue(new Error('refresh failed')),
      });
      await mountedCreator();
      await flush(async () => expect(await controller().save()).toBe(true));
      expect(mockMessage.error).toHaveBeenCalledWith('refresh failed');
      expect(mockActions.closeTab).toHaveBeenCalledWith(tabKey);
    });

    it('rejects invalid and failed creator saves without closing the tab', async () => {
      await mountedCreator();
      mockValidate.mockRejectedValueOnce({ errorFields: [] });
      await flush(async () => expect(await controller().save()).toBe(false));
      expect(mockFormFeedback).toHaveBeenCalledWith({ errorFields: [] });
      mockApi.create.mockResolvedValueOnce({ data: null, error: { message: 'create rejected' } });
      await flush(async () => expect(await controller().save()).toBe(false));
      expect(mockMessage.error).toHaveBeenCalledWith('create rejected');
      expect(mockActions.closeTab).not.toHaveBeenCalled();
    });

    it('blocks a creator save before detail hydration and while a save is pending', async () => {
      const detail = deferred();
      mockApi.detail.mockReturnValueOnce(detail.promise);
      await mountedCreator({
        createConfig: { actionType: 'copy', sourceId: 'record', sourceVersion: '1.0' },
      });
      await flush(async () => expect(await controller().save()).toBe(false));
      await flush(() => detail.resolve({ data: { json: { [dataset]: makeData() } } }));
      const saving = deferred();
      mockApi.create.mockReturnValueOnce(saving.promise);
      let pending;
      await flush(() => {
        pending = controller().save();
      });
      await flush(async () => expect(await controller().save()).toBe(false));
      await flush(() => saving.resolve({ data: [{}] }));
      expect(await pending).toBe(true);
    });

    it('routes editor and viewer triggers and auto-open identities through the host', async () => {
      mockState.mounted = true;
      const view = render(<Edit {...props} />);
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      await waitFor(() =>
        expect(mockActions.openEntity).toHaveBeenCalledWith(
          expect.objectContaining({ type, mode: 'edit' }),
        ),
      );
      view.rerender(<Edit {...props} autoOpen />);
      await waitFor(() => expect(mockActions.openEntity).toHaveBeenCalledTimes(2));
      view.rerender(<Edit {...props} autoOpen lang='de' />);
      expect(mockActions.openEntity).toHaveBeenCalledTimes(2);
      view.unmount();
      render(<View {...props} />);
      fireEvent.click(screen.getByRole('button', { name: 'View' }));
      expect(mockActions.openEntityFromSurface).toHaveBeenCalledWith(
        'peek',
        expect.objectContaining({ type, mode: 'view' }),
      );
    });

    it('keeps a registered editor controller current, saves the draft once, and clears dirty state', async () => {
      const view = await mountedEditor({ activeSection: 'administrativeInformation' }, 'peek');
      const registered = controller();
      await flush(() => {
        mockState.form.formRef.current.setFieldsValue({ [section]: { changed: true } });
        mockState.form.onValuesChange({}, {});
        mockState.fields.onData();
        mockState.fields.onTabChange(section);
      });
      expect(controller()).toBe(registered);
      expect(meta().dirty).toBe(true);
      const update = deferred();
      mockApi.update.mockReturnValueOnce(update.promise);
      let first, second;
      await flush(() => {
        first = registered.save();
        second = registered.save();
      });
      expect(first).toBe(second);
      expect(meta().saving).toBe(true);
      await flush(() => update.resolve({ data: [{ state_code: 0, rule_verification: true }] }));
      expect(await first).toBe(true);
      expect(meta().dirty).toBe(false);
      expect(meta().saving).toBe(false);
      expect(mockCache.invalidate).toHaveBeenCalledWith(type, 'record', '1.0');
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await flush();
      expect(mockActions.saveTab).toHaveBeenCalledWith(tabKey);
      view.unmount();
      expect(controller()).toBeUndefined();
    });

    it('settles pending saves on form validation failure, synchronous submit failure, and unmount', async () => {
      const view = await mountedEditor();
      mockState.submitThrows = true;
      await flush(async () => expect(await controller().save()).toBe(false));
      mockState.submitThrows = false;
      const submit = mockState.form.formRef.current.submit;
      mockState.form.formRef.current.submit = jest.fn();
      let pending;
      await flush(() => {
        pending = controller().save();
      });
      await flush(() => mockState.form.onFinishFailed({ errorFields: [] }));
      expect(await pending).toBe(false);
      mockState.form.formRef.current.submit = jest.fn();
      await flush(() => {
        pending = controller().save();
      });
      view.unmount();
      expect(await pending).toBe(false);
      expect(submit).toEqual(expect.any(Function));
    });

    it('blocks disabled editor commands and review-hidden tabs', async () => {
      const view = await mountedEditor({ disabled: true });
      await flush(async () => {
        expect(await controller().save()).toBe(false);
        await controller().runCheck();
        await controller().submitReview();
        await controller().updateReference();
      });
      expect(mockApi.update).not.toHaveBeenCalled();
      view.rerender(<EditWorkspace tab={tab({ hideReviewButton: true })} surface='tab' />);
      await flush(() => controller().submitReview());
      expect(mockReview.submit).not.toHaveBeenCalled();
    });

    it.each([{ message: 'review denied' }, {}, null])(
      'reports review rejection or locks a successfully submitted tab: %j',
      async (error) => {
        mockReview.submit.mockResolvedValue({ error, data: error ? null : [{}] });
        await mountedEditor();
        await flush(() => controller().submitReview());
        expect(mockReview.submit).toHaveBeenCalled();
        if (error)
          expect(mockMessage.error).toHaveBeenCalledWith(
            error.message || 'pages.review.submit.error',
          );
        else {
          expect(mockActions.updateTabMeta).toHaveBeenCalledWith(tabKey, { disabled: true });
          expect(mockCache.invalidate).toHaveBeenCalledWith(type, 'record', '1.0');
          expect(meta().actionState.reviewDisabled).toBe(true);
          await flush(() => controller().submitReview());
          expect(mockReview.submit).toHaveBeenCalledTimes(1);
        }
      },
    );

    it('blocks review when data validation fails and updates references through the controller', async () => {
      mockState.problems = [{ '@refObjectId': 'missing', '@version': '1', nonExistent: true }];
      await mountedEditor();
      await flush(() => controller().submitReview());
      expect(mockReview.submit).not.toHaveBeenCalled();
      await flush(() => controller().updateReference());
      expect(mockRefs).toHaveBeenCalled();
    });

    it.each([undefined, 'original'])(
      'falls back to the source version or empty version when the created form has no version: %s',
      async (sourceVersion) => {
        await mountedCreator({ createConfig: { sourceVersion } });
        await flush(() =>
          mockState.form.formRef.current.setFieldsValue({ administrativeInformation: {} }),
        );
        await flush(async () => expect(await controller().save()).toBe(true));
        expect(mockCache.invalidate).toHaveBeenCalledWith(type, 'new-uuid', sourceVersion ?? '');
      },
    );

    it('uses changed form values when the editor instance cannot supply a snapshot', async () => {
      await mountedEditor();
      const values = mockState.form.formRef.current.getFieldsValue;
      mockState.form.formRef.current.getFieldsValue = () => undefined;
      await flush(() => mockState.form.onValuesChange({}, { [section]: { fallback: true } }));
      mockState.form.formRef.current.getFieldsValue = values;
      await flush(() => controller().runCheck());
      expect(mockToJson).toHaveBeenCalledWith(
        'record',
        expect.objectContaining({ [section]: { fallback: true } }),
      );
    });

    it.each([true, false])(
      'hydrates a normalized validation draft only when the dataset exists (%s)',
      async (hasDataset) => {
        const normalized = { ...makeData(), [section]: { normalized: true } };
        mockApi.update.mockResolvedValue({
          data: [{}],
          normalizedJsonOrdered: hasDataset ? { [dataset]: normalized } : {},
        });
        await mountedEditor();
        await flush(() => controller().runCheck());
        if (hasDataset) {
          expect(mockFromData).toHaveBeenCalledWith(normalized);
          expect(mockState.form.formRef.current.getFieldsValue()[section]).toEqual({
            normalized: true,
          });
        } else expect(mockFromData).toHaveBeenCalledTimes(1);
      },
    );

    it('navigates a validation summary with no SDK detail and settles empty field validation', async () => {
      mockState.problems = [{ '@refObjectId': 'a', '@version': '1', nonExistent: true }];
      mockState.validationIssues = [{}];
      await mountedEditor();
      await flush(() => controller().runCheck());
      expect(mockState.modal).toBeTruthy();
      await flush(() => mockState.modal.onNavigate({ tabName: 'administrativeInformation' }));
      expect(mockState.fields.sdkValidationFocus).toBeNull();
      expect(mockVisibleValidation).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ onSettled: expect.any(Function) }),
      );
    });

    it('ignores a validation callback after its tab has been superseded', async () => {
      mockState.problems = [{ '@refObjectId': 'a', '@version': '1', nonExistent: true }];
      mockState.validationIssues = [{}];
      const settled = [];
      mockVisibleValidation.mockImplementation(async (_ref, options) => {
        if (options) settled.push(options.onSettled);
      });
      const view = await mountedEditor();
      await flush(() => controller().runCheck());
      await flush(() => mockState.modal.onNavigate({ tabName: 'administrativeInformation' }));
      expect(settled).toHaveLength(1);
      view.unmount();
      await flush(() => settled[0]());
    });

    it('uses the localized SDK suggestion and allows unmapped reference tabs', async () => {
      mockSuggestedFix.mockReturnValue('localized fix');
      mockState.sdkDetails = [{ key: 'issue', tabName: section }];
      mockState.refTab = '';
      mockState.problems = [{ '@refObjectId': 'a', '@version': '2', nonExistent: true }];
      mockCache.summary.mockReturnValue({
        name: '-',
        references: [{ type: 'source', id: 'a', version: '1' }],
      });
      await mountedEditor();
      await flush(() => controller().runCheck());
      expect(meta().issues[0].message).toBe('localized fix');
      expect(meta().issues[1].tabName).toBeUndefined();
      expect(meta().issues[1].targetEntityKey).toBeUndefined();
    });

    it('auto-opens a viewer only once per identity and skips incomplete identities', async () => {
      const onDrawerClose = jest.fn();
      const view = render(<View {...props} autoOpen id='' onDrawerClose={onDrawerClose} />);
      expect(mockApi.detail).not.toHaveBeenCalled();
      view.rerender(<View {...props} autoOpen version='' onDrawerClose={onDrawerClose} />);
      expect(mockApi.detail).not.toHaveBeenCalled();
      view.rerender(<View {...props} autoOpen onDrawerClose={onDrawerClose} />);
      await waitFor(() => expect(mockApi.detail).toHaveBeenCalledTimes(1));
      view.rerender(<View {...props} autoOpen lang='de' onDrawerClose={onDrawerClose} />);
      expect(mockApi.detail).toHaveBeenCalledTimes(1);
      await flush(() => mockState.drawer.onClose());
      expect(onDrawerClose).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    if (type === 'source') {
      it('tracks attachments in creator metadata and passes uploaded files to storage', async () => {
        await mountedCreator({}, 'peek');
        const raw = { uid: 'local', name: 'new.pdf' };
        await flush(() => {
          mockState.fields.setLoadFiles([raw]);
          mockState.fields.setFileList([raw]);
        });
        expect(meta().dirty).toBe(true);
        expect(meta().draftSignature).toContain('new.pdf');
        await flush(async () => expect(await controller().save()).toBe(true));
        expect(mockFiles.upload).toHaveBeenCalledWith('new-uuid.pdf', raw);
      });

      it('retains existing attachment IDs, uploads new attachments, and marks saved files clean', async () => {
        const existing = { uid: '../sources/existing.pdf', name: 'existing.pdf' };
        mockFiles.thumbs.mockResolvedValue([existing]);
        await mountedEditor();
        const raw = { uid: 'local', name: 'new.pdf' };
        await flush(() => {
          mockState.fields.setLoadFiles([raw]);
          mockState.fields.setFileList([existing, raw]);
        });
        expect(meta().dirty).toBe(true);
        expect(meta().draftSignature).toContain('local');
        await flush(async () => expect(await controller().save()).toBe(true));
        expect(mockFiles.upload).toHaveBeenCalledWith('new-uuid.pdf', raw);
        expect(mockState.fields.fileList.map((file) => file.uid)).toEqual([
          '../sources/existing.pdf',
          '../sources/new-uuid.pdf',
        ]);
        expect(mockState.fields.loadFiles).toEqual([]);
        expect(meta().dirty).toBe(false);
        await flush(() =>
          mockState.fields.setFileList([
            { uid: '../sources/replacement.pdf', name: 'replacement.pdf' },
            mockState.fields.fileList[1],
          ]),
        );
        expect(meta().dirty).toBe(true);
      });

      it('reports embedded upload errors and keeps the unsaved file for retry', async () => {
        await mountedEditor();
        const raw = { uid: 'local', name: 'new.pdf' };
        await flush(() => {
          mockState.fields.setLoadFiles([raw]);
          mockState.fields.setFileList([raw]);
        });
        mockFiles.upload.mockResolvedValue({ error: new Error('upload failed') });
        await flush(async () => expect(await controller().save()).toBe(false));
        expect(mockMessage.error).toHaveBeenCalledWith('upload failed');
        expect(mockState.fields.fileList).toEqual([raw]);
        expect(meta().dirty).toBe(true);
      });

      it('routes editor auto-open before the lazy runtime is hydrated', async () => {
        mockState.mounted = true;
        render(<Edit {...props} autoOpen />);
        await waitFor(() =>
          expect(mockActions.openEntity).toHaveBeenCalledWith(
            expect.objectContaining({ type, mode: 'edit' }),
          ),
        );
        expect(mockApi.detail).not.toHaveBeenCalled();
      });

      it('routes editor clicks after the lazy runtime is hydrated', async () => {
        mockState.mounted = true;
        render(<Edit {...props} />);
        await flush();
        fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
        expect(mockActions.openEntity).toHaveBeenCalled();
      });

      it('publishes loading metadata before delayed source detail hydration', async () => {
        const detail = deferred();
        mockApi.detail.mockReturnValueOnce(detail.promise);
        render(<EditWorkspace tab={tab()} surface='tab' />);
        await waitFor(() => expect(controller()).toBeTruthy());
        expect(meta().actionState.busy).toBe(true);
        expect(meta().dirty).toBe(false);
        await flush(() => detail.resolve({ data: { json: { [dataset]: makeData() } } }));
        expect(meta().actionState.busy).toBe(false);
      });

      it('uses lazy cache invalidation when the footer completes before workspace runtime hydration', async () => {
        const view = render(<Edit {...props} autoOpen />);
        await screen.findByTestId('fields');
        await flush();
        mockState.mounted = true;
        mockState.deferStore = true;
        view.rerender(<Edit {...props} autoOpen />);
        await flush(() => mockState.form.onFinish());
        expect(mockCache.invalidate).toHaveBeenCalledWith('source', 'record', '1.0');
        // Reopen locally before testing the review callback at the same import boundary.
        mockState.mounted = false;
        view.rerender(<Edit {...props} />);
        fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
        await flush();
        mockState.mounted = true;
        view.rerender(<Edit {...props} />);
        await flush(() => mockState.reviewButton.onSuccess());
        expect(mockCache.invalidate).toHaveBeenCalledTimes(2);
        view.unmount();
        await flush(() => mockState.storeResolvers.forEach((resolve) => resolve()));
      });
    }

    it('projects SDK and reference issues, dependencies and focus navigation into workspace metadata', async () => {
      const references = ['a', 'b', 'c', 'd', 'e'].map((id, index) => ({
        type: ['source', 'contact', 'unitgroup', 'flowproperty', 'process'][index],
        id,
        version: '1',
        label: id,
      }));
      mockCache.summary.mockReturnValue({ name: '-', references, userId: 'owner', stateCode: 0 });
      const issues = [
        {
          key: 'field',
          tabName: 'administrativeInformation',
          fieldPath: 'path',
          formName: ['administrativeInformation', 'field'],
          suggestedFix: 'fix',
          reasonMessage: 'reason',
        },
        {
          key: 'section',
          tabName: section,
          fieldPath: 'section',
          presentation: 'section',
          reasonMessage: 'reason',
        },
        { key: 'unmapped', reasonMessage: 'reason' },
      ];
      mockState.sdkDetails = issues;
      mockReview.validate.mockReturnValue({
        success: false,
        issues: [{ path: [dataset, 'otherTab'] }, { path: [] }, null],
      });
      mockState.refTabs = [section, section];
      mockState.problems = references.map((ref, i) => ({
        '@refObjectId': ref.id,
        '@version': ref.version,
        ruleVerification: i !== 1,
        nonExistent: i === 0,
      }));
      mockState.problems.push({ '@refObjectId': 'unknown', '@version': '1' });
      mockState.validationIssues = [{ message: 'blocked' }];
      await mountedEditor();
      await flush(() => controller().runCheck());
      expect(meta().title).toBe('record');
      expect(meta().issues).toHaveLength(9);
      expect(meta().dependencies).toHaveLength(5);
      expect(meta().issues[0].message).toBe('fix');
      expect(meta().issues[1].message).toBe('reason');
      expect(mockState.modal).toBeTruthy();
      await flush(() => controller().focusIssue({ id: 'sdk:field', tabName: section }));
      expect(mockScroll).toHaveBeenCalledWith(issues[0].formName, { focus: true });
      await flush(() => controller().focusIssue({ fieldPath: 'section' }));
      expect(mockState.fields.sdkValidationFocus).toBeNull();
      await flush(() => controller().focusIssue({ id: 'unknown', tabName: section }));
      expect(mockState.fields.activeTabKey).toBe(section);
    });

    it('checks the current draft before footer review and blocks saves during review submission', async () => {
      await mountedEditor({}, 'peek');
      await flush(async () => expect(await mockState.reviewButton.beforeSubmit()).toBe(true));
      expect(mockApi.update).toHaveBeenCalledWith('record', '1.0', expect.anything(), {
        intent: 'validation',
      });
      await flush(() => mockState.reviewButton.onSubmittingChange(true));
      expect(meta().actionState.busy).toBe(true);
      await flush(async () => expect(await controller().save()).toBe(false));
      await flush(() => mockState.reviewButton.onSubmittingChange(false));
      expect(meta().actionState.busy).toBe(false);
    });

    it('refreshes the embedded review state through the footer review callback', async () => {
      await mountedEditor({}, 'peek');
      await flush(() => mockState.reviewButton.onSuccess());
      expect(mockActions.updateTabMeta).toHaveBeenCalledWith(tabKey, { disabled: true });
      expect(mockCache.invalidate).toHaveBeenCalledWith(type, 'record', '1.0');
      expect(screen.getByTestId('fields')).toBeInTheDocument();
    });

    it('publishes viewer sections and dependencies and opens an editable owner record', async () => {
      const references = [{ type: 'source', id: 'ref', version: '1', label: 'Reference' }];
      mockCache.summary.mockReturnValue({
        name: 'Visible record',
        references,
        userId: 'owner',
        stateCode: 0,
      });
      const view = render(
        <ViewWorkspace tab={tab({ activeSection: 'administrativeInformation' })} surface='tab' />,
      );
      await waitFor(() => expect(meta()?.title).toBe('Visible record'));
      expect(meta().dependencies).toEqual([expect.objectContaining({ entityKey: 'source:ref:1' })]);
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      expect(mockActions.openEntity).toHaveBeenCalledWith(
        expect.objectContaining({ type, mode: 'edit' }),
      );
      view.rerender(
        <ViewWorkspace tab={tab({ canEdit: true, activeSection: section })} surface='peek' />,
      );
      expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
      view.rerender(
        <ViewWorkspace tab={tab({ canEdit: false, activeSection: 'invalid' })} surface='tab' />,
      );
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
      expect(mockActions.setActiveSection).toHaveBeenCalledWith(tabKey, section);
    });

    it.each([
      { userId: 'other', stateCode: 0 },
      { userId: 'owner', stateCode: undefined },
      { userId: 'owner', stateCode: 20 },
      { userId: 'owner', stateCode: 0, disabled: true },
      { userId: undefined, stateCode: 0, identity: undefined },
    ])(
      'hides viewer editing when ownership, review state, or tab permissions prohibit it: %j',
      async ({ userId, stateCode, disabled, identity }) => {
        if (!userId) mockState.identity = identity;
        mockCache.summary.mockReturnValue({ name: '-', references: [], userId, stateCode });
        render(<ViewWorkspace tab={tab({ disabled })} surface='tab' />);
        await waitFor(() => expect(mockApi.detail).toHaveBeenCalled());
        await flush();
        expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
        expect(meta().title).toBe('record');
      },
    );

    it('ignores a superseded viewer response and a rejected response after unmount', async () => {
      const stale = deferred();
      mockApi.detail.mockReturnValueOnce(stale.promise);
      const view = render(<ViewWorkspace tab={tab()} surface='tab' />);
      view.rerender(<ViewWorkspace tab={tab({ id: 'next' })} surface='tab' />);
      await flush();
      await flush(() => stale.resolve({ data: { json: { [dataset]: makeData() } } }));
      expect(mockCache.summary).toHaveBeenCalledTimes(1);
      view.unmount();
      const rejected = deferred();
      mockApi.detail.mockReturnValueOnce(rejected.promise);
      const second = render(<ViewWorkspace tab={tab()} surface='tab' />);
      second.unmount();
      await flush(() => rejected.reject(new Error('late failure')));
      expect(mockCache.summary).toHaveBeenCalledTimes(1);
    });

    it('releases viewer loading after a current request fails', async () => {
      mockApi.detail.mockRejectedValueOnce(new Error('failed'));
      render(<ViewWorkspace tab={tab()} surface='tab' />);
      await waitFor(() =>
        expect(screen.getByTestId('spin')).toHaveAttribute('data-spinning', 'false'),
      );
      expect(meta().title).toBe('record');
    });
  });
}
