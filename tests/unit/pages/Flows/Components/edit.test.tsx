// @ts-nocheck
const mockDraftSubmitRules: boolean[] = [];
import { act as actFeedback, fireEvent as fireFeedback } from '@testing-library/react';
let mockFeedbackForm: any;
import FlowsEdit from '@/pages/Flows/Components/edit';
import userEvent from '@testing-library/user-event';
import {
  act,
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from '../../../../helpers/testUtils';

const toText = (node: any): string => {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (node?.props?.defaultMessage) return node.props.defaultMessage;
  if (node?.props?.id) return node.props.id;
  if (node?.props?.children) return toText(node.props.children);
  return '';
};

let latestRefsDrawerProps: any = null;
const mockParentRefCheckContext = { refCheckData: [] as any[] };
const mockCheckData = jest.fn(async () => {});
const mockFindProblemNodes = jest.fn(() => []);
const mockGetErrRefTab = jest.fn(() => '');
const mockBuildValidationIssues = jest.fn(() => []);
const mockMapValidationIssuesToRefCheckData = jest.fn(() => []);
const mockEnrichValidationIssuesWithOwner = jest.fn(async (issues: any[]) => issues);
const mockValidateEnhanced = jest.fn(() => ({ success: true }));
const mockValidateDatasetWithSdk = jest.fn(() => ({ success: true, issues: [] }));
const mockSubmitDatasetReviewApi = jest.fn(async () => ({
  data: [{ review: { id: 'review-1' } }],
  error: null,
}));
const mockJsonToList = jest.fn((value: any) => {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
});
let latestFlowFormProps: any = null;
const mockReadDraftRules = () => latestFlowFormProps?.showRules;
let mockLatestRefCheckProviderValue: any = null;

const flowTypeOfDatasetIssuePath = [
  'flowDataSet',
  'modellingAndValidation',
  'LCIMethod',
  'typeOfDataSet',
];
const flowReferenceToReferenceFlowPropertyIssuePath = [
  'flowDataSet',
  'flowInformation',
  'quantitativeReference',
  'referenceToReferenceFlowProperty',
];

jest.mock(
  'umi',
  () => ({
    __esModule: true,
    FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
    useIntl: () => ({
      formatMessage: ({ defaultMessage, id }: any, values?: Record<string, unknown>) => {
        const messages: Record<string, string> = {
          'pages.validationIssues.sdkDetail.suggestedFix.flow_properties_required':
            'Please select flow properties',
          'pages.validationIssues.sdkDetail.suggestedFix.quantitative_reference_count_invalid':
            'Select exactly one item as the quantitative reference.',
        };
        const template = messages[id] ?? defaultMessage ?? id;

        return template.replace(/\{(\w+)\}/g, (_match: string, key: string) =>
          String(values?.[key] ?? `{${key}}`),
        );
      },
    }),
  }),
  { virtual: true },
);

jest.mock('@ant-design/icons', () => ({
  __esModule: true,
  CloseOutlined: () => <span>close</span>,
  FormOutlined: () => <span>edit</span>,
}));

jest.mock('@/components/ValidationIssueModal', () => ({
  __esModule: true,
  showValidationIssueModal: jest.fn(),
}));

jest.mock('@/services/reviews/api', () => ({
  __esModule: true,
  submitDatasetReviewApi: (...args: any[]) => mockSubmitDatasetReviewApi(...args),
}));

jest.mock('antd', () => {
  const React = require('react');

  const ConfigProvider = ({ children }: any) => <div>{children}</div>;
  const message = {
    success: jest.fn(),
    error: jest.fn(),
  };

  const Button = ({ children, onClick, disabled, icon, type }: any) => (
    <button
      type='button'
      data-button-type={type}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
    >
      {icon}
      {toText(children)}
    </button>
  );

  const Drawer = ({ open, title, extra, footer, children, onClose, getContainer }: any) => {
    if (!open) return null;
    getContainer?.();
    return (
      <section role='dialog' aria-label={toText(title) || 'drawer'}>
        <header>{extra}</header>
        <div>{children}</div>
        <footer>{footer}</footer>
        <button type='button' onClick={onClose}>
          Close
        </button>
      </section>
    );
  };

  const Space = ({ children }: any) => <div>{children}</div>;
  const Spin = ({ spinning, children }: any) =>
    spinning ? <div data-testid='spinning'>{children}</div> : <div>{children}</div>;
  const Tooltip = ({ children }: any) => <>{children}</>;

  return (() => {
    const antdModuleMock = {
      __esModule: true,
      ConfigProvider,
      Button,
      Drawer,
      Space,
      Spin,
      Tooltip,
      message,
    };
    return {
      ...antdModuleMock,
      App: {
        useApp: () => ({
          message: antdModuleMock.message,
        }),
      },
    };
  })();
});

const mockAntdMessage = jest.requireMock('antd').message as Record<string, jest.Mock>;
const { showValidationIssueModal: mockShowValidationIssueModal } = jest.requireMock(
  '@/components/ValidationIssueModal',
);

jest.mock('@ant-design/pro-components', () => {
  const React = require('react');

  const mergeDeep = (target: any, source: any) => {
    const next = { ...(target ?? {}) };
    Object.entries(source ?? {}).forEach(([key, value]) => {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        next[key] = mergeDeep(next[key], value);
      } else {
        next[key] = value;
      }
    });
    return next;
  };

  const ProForm = ({
    formRef,
    initialValues = {},
    onFinish,
    onFinishFailed,
    onValuesChange,
    submitter,
    children,
  }: any) => {
    mockFeedbackForm = { onFinish, onFinishFailed, formRef };
    const [values, setValues] = React.useState<any>(initialValues ?? {});
    const initialValuesSerialized = JSON.stringify(initialValues ?? {});

    React.useEffect(() => {
      setValues((previous: any) => {
        return JSON.stringify(previous ?? {}) === initialValuesSerialized
          ? previous
          : (initialValues ?? {});
      });
    }, [initialValues, initialValuesSerialized]);

    React.useEffect(() => {
      if (!formRef) return;
      formRef.current = {
        submit: async () => {
          mockDraftSubmitRules.push(mockReadDraftRules());
          await onFinish?.();
        },
        validateFields: async () => values,
        getFieldsValue: () => values,
        setFieldsValue: (next: any) => {
          setValues((previous: any) => {
            const merged = mergeDeep(previous, next);
            onValuesChange?.({}, merged);
            return merged;
          });
        },
        setFieldValue: (name: any, value: any) => {
          setValues((previous: any) => {
            const key = Array.isArray(name) ? name[name.length - 1] : name;
            const merged = { ...previous, [key]: value };
            onValuesChange?.({}, merged);
            return merged;
          });
        },
        resetFields: () => {
          setValues(initialValues ?? {});
        },
      };
    }, [formRef, initialValues, onValuesChange, values]);

    return (
      <form
        data-testid='flow-edit-form'
        onSubmit={(event) => {
          event.preventDefault();
          void onFinish?.();
        }}
      >
        {submitter?.render?.()}
        {typeof children === 'function' ? children(values) : children}
      </form>
    );
  };

  return {
    __esModule: true,
    ProForm,
  };
});

jest.mock('@/components/AISuggestion', () => ({
  __esModule: true,
  default: ({ onApply, onClose }: any) => (
    <div>
      <button
        type='button'
        onClick={() =>
          onApply?.({
            flowDataSet: {
              ai: true,
            },
          })
        }
      >
        apply-ai-json
      </button>
      <button type='button' onClick={() => onApply?.({})}>
        apply-empty-ai-json
      </button>
      <button type='button' onClick={() => onClose?.()}>
        ai-suggestion
      </button>
    </div>
  ),
}));

jest.mock('@/components/RefsOfNewVersionDrawer', () => ({
  __esModule: true,
  default: (props: any) => {
    latestRefsDrawerProps = props;
    if (!props.open) return null;
    return (
      <div data-testid='refs-drawer'>
        <button type='button' onClick={props.onKeep}>
          keep-current
        </button>
        <button type='button' onClick={() => props.onUpdate(props.dataSource)}>
          update-latest
        </button>
      </div>
    );
  },
}));

jest.mock('@/contexts/refCheckContext', () => ({
  __esModule: true,
  RefCheckContext: {
    Provider: ({ children, value }: any) => {
      mockLatestRefCheckProviderValue = value;
      return <div>{children}</div>;
    },
  },
  useRefCheckContext: () => mockParentRefCheckContext,
}));

const mockGetFlowDetail = jest.fn(async () => ({
  data: {
    json: {
      flowDataSet: {
        flowInformation: {
          dataSetInformation: {
            name: { baseName: [{ '@xml:lang': 'en', '#text': 'Existing flow' }] },
          },
        },
      },
    },
    version: '1.0.0',
  },
}));

const mockUpdateFlows = jest.fn(async () => ({
  data: [{ rule_verification: true }],
}));

jest.mock('@/services/flows/api', () => ({
  __esModule: true,
  getFlowDetail: (...args: any[]) => mockGetFlowDetail(...args),
  updateFlows: (...args: any[]) => mockUpdateFlows(...args),
}));

const loadedFlowData = {
  id: 'flow-1',
  flowInformation: {
    dataSetInformation: {
      name: { baseName: [{ '@xml:lang': 'en', '#text': 'Existing flow' }] },
    },
  },
  modellingAndValidation: {
    LCIMethod: {
      typeOfDataSet: 'product flow',
    },
  },
  flowProperties: {
    flowProperty: [
      {
        quantitativeReference: true,
        referenceToFlowPropertyDataSet: {
          '@refObjectId': 'fp-1',
          '@version': '1.0.0',
          'common:shortDescription': [],
        },
      },
    ],
  },
};

jest.mock('@/services/flows/util', () => ({
  __esModule: true,
  genFlowFromData: jest.fn(() => loadedFlowData),
  genFlowJsonOrdered: jest.fn(() => ({ mocked: true })),
}));

const mockGetFlowpropertyDetail = jest.fn(async () => ({
  success: true,
  data: {
    json: {
      flowPropertyDataSet: {
        flowPropertiesInformation: {
          dataSetInformation: {
            'common:name': [{ '@xml:lang': 'en', '#text': 'Mass' }],
          },
        },
      },
    },
    version: '2.0.0',
  },
}));

jest.mock('@/services/flowproperties/api', () => ({
  __esModule: true,
  getFlowpropertyDetail: (...args: any[]) => mockGetFlowpropertyDetail(...args),
}));

const mockGetRefsOfCurrentVersion = jest.fn(async () => ({ oldRefs: [] }));
const mockGetRefsOfNewVersion = jest.fn(async () => ({ newRefs: [], oldRefs: [] }));
const mockUpdateRefsData = jest.fn((data: any) => data);

jest.mock('@/pages/Utils/updateReference', () => ({
  __esModule: true,
  getRefsOfCurrentVersion: (...args: any[]) => mockGetRefsOfCurrentVersion(...args),
  getRefsOfNewVersion: (...args: any[]) => mockGetRefsOfNewVersion(...args),
  updateRefsData: (...args: any[]) => mockUpdateRefsData(...args),
}));

jest.mock('@/pages/Utils/review', () => ({
  __esModule: true,
  buildValidationIssues: (...args: any[]) => mockBuildValidationIssues(...args),
  collectValidationIssueRefTabNames: ({ refs, resolveTabName }: any) => {
    const tabNames: string[] = [];
    const tabNamesByKey = new Map<string, string[]>();

    refs.forEach((ref: any) => {
      const tabName = resolveTabName(ref);
      if (!tabName) return;
      if (!tabNames.includes(tabName)) tabNames.push(tabName);
      const key = `${ref['@type']}:${ref['@refObjectId']}:${ref['@version']}`;
      const refTabNames = tabNamesByKey.get(key) ?? [];
      if (!refTabNames.includes(tabName)) tabNamesByKey.set(key, [...refTabNames, tabName]);
    });

    return {
      getRefTabNames: (ref: any) =>
        tabNamesByKey.get(`${ref['@type']}:${ref['@refObjectId']}:${ref['@version']}`),
      tabNames,
    };
  },
  enrichValidationIssuesWithOwner: (...args: any[]) => mockEnrichValidationIssuesWithOwner(...args),
  ReffPath: jest.fn(() => ({
    findProblemNodes: (...args: any[]) => mockFindProblemNodes(...args),
  })),
  checkData: (...args: any[]) => mockCheckData(...args),
  getErrRefTab: (...args: any[]) => mockGetErrRefTab(...args),
  mapValidationIssuesToRefCheckData: (...args: any[]) =>
    mockMapValidationIssuesToRefCheckData(...args),
  validateDatasetWithSdk: (...args: any[]) => mockValidateDatasetWithSdk(...args),
}));

jest.mock('@/services/general/util', () => ({
  __esModule: true,
  jsonToList: (...args: any[]) => mockJsonToList(...args),
}));

jest.mock('@/style/custom.less', () => ({
  __esModule: true,
  default: {
    footer_right: 'footer_right',
  },
}));

jest.mock(
  '@tiangong-lca/tidas-sdk',
  () => ({
    __esModule: true,
    createFlow: jest.fn(() => ({
      validateEnhanced: (...args: any[]) => mockValidateEnhanced(...args),
    })),
  }),
  { virtual: true },
);

jest.mock('@/pages/Flows/Components/form', () => ({
  __esModule: true,
  FlowForm: (props: any) => {
    latestFlowFormProps = props;
    return (
      <div data-testid='flow-form'>
        <div data-testid='flow-type'>{String(props.flowType ?? '')}</div>
        <div data-testid='property-count'>{String(props.propertyDataSource?.length ?? 0)}</div>
        <button type='button' onClick={() => props.onTabChange?.('modellingAndValidation')}>
          switch-flow-tab
        </button>
        <button type='button' onClick={() => props.onData?.()}>
          sync-flow-data
        </button>
        <button type='button' onClick={() => props.onPropertyData?.([])}>
          clear-flow-properties
        </button>
        <button
          type='button'
          onClick={() =>
            props.onPropertyData?.([
              {
                quantitativeReference: false,
                referenceToFlowPropertyDataSet: {
                  '@refObjectId': 'fp-1',
                  '@version': '1.0.0',
                  'common:shortDescription': [],
                },
              },
              {
                quantitativeReference: false,
                referenceToFlowPropertyDataSet: {
                  '@refObjectId': 'fp-2',
                  '@version': '1.0.0',
                  'common:shortDescription': [],
                },
              },
            ])
          }
        >
          set-non-quant-properties
        </button>
        <button
          type='button'
          onClick={() =>
            props.onPropertyDataCreate?.({
              quantitativeReference: false,
              referenceToFlowPropertyDataSet: {
                '@refObjectId': 'fp-new',
                '@version': '3.0.0',
                'common:shortDescription': [],
              },
            })
          }
        >
          append-property
        </button>
        {props.showRules ? <span>flow-rules-visible</span> : null}
      </div>
    );
  },
}));

describe('FlowsEdit', () => {
  beforeEach(() => {
    latestRefsDrawerProps = null;
    latestFlowFormProps = null;
    mockLatestRefCheckProviderValue = null;
    jest.clearAllMocks();
    mockBuildValidationIssues.mockReturnValue([]);
    mockMapValidationIssuesToRefCheckData.mockReturnValue([]);
    mockEnrichValidationIssuesWithOwner.mockImplementation(async (issues: any[]) => issues);
    mockCheckData.mockResolvedValue(undefined);
    mockFindProblemNodes.mockReturnValue([]);
    mockGetErrRefTab.mockReturnValue('');
    mockValidateEnhanced.mockReturnValue({ success: true });
    mockValidateDatasetWithSdk.mockReturnValue({ success: true, issues: [] });
    mockSubmitDatasetReviewApi.mockResolvedValue({
      data: [{ review: { id: 'review-1' } }],
      error: null,
    });
    mockJsonToList.mockImplementation((value: any) => {
      if (!value) return [];
      return Array.isArray(value) ? value : [value];
    });
  });

  it('saves for Data Check without validating visible form rules or showing form failure feedback', async () => {
    renderWithProviders(<FlowsEdit id='flow-1' version='1.0.0' buttonType='text' lang='en' />);
    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    const validateFields = jest.fn(() => {
      throw new Error('Form rules must not gate Data Check saving');
    });
    mockFeedbackForm.formRef.current.validateFields = validateFields;
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));
    await waitFor(() =>
      expect(mockUpdateFlows).toHaveBeenCalledWith('flow-1', '1.0.0', expect.anything(), {
        intent: 'validation',
      }),
    );
    expect(validateFields).not.toHaveBeenCalled();
    expect(mockAntdMessage.error).not.toHaveBeenCalledWith(
      expect.stringContaining('Please complete required fields'),
    );
    expect(mockAntdMessage.error).not.toHaveBeenCalledWith(
      'Please check the highlighted form fields before continuing.',
    );
  });

  it('submits the first draft Save after Data Check has committed hidden rules', async () => {
    renderWithProviders(<FlowsEdit id='flow-1' version='1.0.0' buttonType='text' lang='en' />);
    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await waitFor(() => expect(latestFlowFormProps?.showRules).toBe(false));
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));
    await waitFor(() => expect(latestFlowFormProps.showRules).toBe(true));
    await waitFor(() => {
      expect(screen.queryByTestId('spin')).not.toBeInTheDocument();
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    });
    mockUpdateFlows.mockClear();
    mockDraftSubmitRules.length = 0;
    await userEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(mockUpdateFlows).toHaveBeenCalledTimes(1));
    expect(mockDraftSubmitRules).toEqual([false]);
  });

  it('keeps unexpected silent saves quiet and releases validation loading', async () => {
    mockUpdateFlows.mockRejectedValueOnce(new Error('Save interrupted'));
    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        autoOpen
        autoCheckRequired
      />,
    );
    await waitFor(() => expect(mockUpdateFlows).toHaveBeenCalledTimes(1));
    await waitFor(() => {
      expect(screen.queryByTestId('spin')).not.toBeInTheDocument();
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    });
    expect(jest.requireMock('antd').message.error).not.toHaveBeenCalled();
    expect(jest.requireMock('antd').message.success).not.toHaveBeenCalled();
  });

  it('reports form validation failures and scrolls to the invalid field', async () => {
    mockFeedbackForm = undefined;
    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        actionRef={{ current: { reload: jest.fn() } }}
      />,
    );
    fireFeedback.click(screen.getByRole('button', { name: /edit/i }));
    await waitFor(() => expect(mockFeedbackForm?.formRef.current).toBeTruthy());
    jest.useFakeTimers();
    try {
      const scrollToField = jest.fn();
      mockFeedbackForm.formRef.current.scrollToField = scrollToField;
      await actFeedback(async () => {
        mockFeedbackForm.onFinishFailed({
          errorFields: [
            { name: ['unmapped'], errors: ['Required'] },
            {
              name: ['administrativeInformation', 'publicationAndOwnership'],
              errors: ['Required'],
            },
          ],
        });
      });
      expect(jest.requireMock('antd').message.error).toHaveBeenCalledWith(
        expect.stringContaining('Please complete required fields'),
      );
      expect(scrollToField).not.toHaveBeenCalled();
      mockFeedbackForm.formRef.current.scrollToField = scrollToField;
      actFeedback(() => jest.advanceTimersByTime(0));
      expect(scrollToField).toHaveBeenCalledWith(
        ['administrativeInformation', 'publicationAndOwnership'],
        { focus: true },
      );
      expect(mockUpdateFlows).not.toHaveBeenCalled();
      expect(latestFlowFormProps.activeTabKey).toBe('administrativeInformation');
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([new Error('  Save interrupted  '), {}])(
    'handles unexpected save errors and releases loading: %j',
    async (error) => {
      mockUpdateFlows.mockRejectedValueOnce(error);
      mockFeedbackForm = undefined;
      renderWithProviders(
        <FlowsEdit
          id='flow-1'
          version='1.0.0'
          buttonType='text'
          lang='en'
          actionRef={{ current: { reload: jest.fn() } }}
        />,
      );
      fireFeedback.click(screen.getByRole('button', { name: /edit/i }));
      await waitFor(() => expect(mockFeedbackForm?.formRef.current).toBeTruthy());
      let result;
      await actFeedback(async () => {
        result = await mockFeedbackForm.onFinish();
      });
      expect(result).toBe(true);
      expect(jest.requireMock('antd').message.error).toHaveBeenCalledWith(
        error instanceof Error ? 'Save interrupted' : 'Action failed',
      );
      expect(screen.queryByTestId('spin')).not.toBeInTheDocument();
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
      expect(mockUpdateFlows).toHaveBeenCalledTimes(1);
    },
  );

  it('loads flow detail and saves successfully', async () => {
    const actionRef = { current: { reload: jest.fn() } };
    const updateErrRef = jest.fn();

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        actionRef={actionRef as any}
        updateErrRef={updateErrRef}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));

    await waitFor(() => expect(mockGetFlowDetail).toHaveBeenCalledWith('flow-1', '1.0.0'));
    expect(await screen.findByTestId('flow-form')).toBeInTheDocument();
    expect(latestFlowFormProps.formType).toBe('edit');

    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => expect(mockUpdateFlows).toHaveBeenCalled());
    expect(mockGetRefsOfCurrentVersion).toHaveBeenCalled();
    expect(mockUpdateRefsData).toHaveBeenCalledWith(expect.any(Object), [], false);
    expect(updateErrRef).toHaveBeenCalledWith(null);
    expect(mockAntdMessage.success).toHaveBeenCalledWith('Saved successfully!');
    expect(actionRef.current.reload).toHaveBeenCalled();
  });

  it('marks invalid flow saves and supports datasets without flow properties', async () => {
    const flowUtils = jest.requireMock('@/services/flows/util');
    const updateErrRef = jest.fn();

    flowUtils.genFlowFromData.mockImplementationOnce(() => ({
      ...loadedFlowData,
      flowProperties: undefined,
    }));
    mockUpdateFlows.mockResolvedValueOnce({
      data: [{ rule_verification: false }],
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={updateErrRef}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByTestId('property-count')).toHaveTextContent('0');

    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(updateErrRef).toHaveBeenCalledWith({
        id: 'flow-1',
        version: '1.0.0',
        ruleVerification: false,
        nonExistent: false,
      }),
    );
    expect(mockAntdMessage.success).toHaveBeenCalledWith('Saved successfully!');
  });

  it('opens the refs drawer and applies latest reference versions', async () => {
    const newRefs = [
      {
        key: 'ref-1',
        id: 'source-1',
        type: 'source data set',
        currentVersion: '1.0.0',
        newVersion: '2.0.0',
      },
    ];
    mockGetRefsOfNewVersion.mockResolvedValueOnce({
      newRefs,
      oldRefs: [
        {
          key: 'ref-1-current',
          id: 'source-1',
          type: 'source data set',
          currentVersion: '1.0.0',
          newVersion: '1.0.0',
        },
      ],
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByTestId('flow-form')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /update reference/i }));

    expect(await screen.findByTestId('refs-drawer')).toBeInTheDocument();
    expect(latestRefsDrawerProps.dataSource).toEqual(newRefs);

    await userEvent.click(screen.getByRole('button', { name: /update-latest/i }));

    await waitFor(() =>
      expect(mockUpdateRefsData).toHaveBeenCalledWith(expect.any(Object), newRefs, true),
    );
  });

  it('keeps current reference versions when requested from the refs drawer', async () => {
    const oldRefs = [
      {
        key: 'ref-1-current',
        id: 'source-1',
        type: 'source data set',
        currentVersion: '1.0.0',
        newVersion: '1.0.0',
      },
    ];
    mockGetRefsOfNewVersion.mockResolvedValueOnce({
      newRefs: [
        {
          key: 'ref-1',
          id: 'source-1',
          type: 'source data set',
          currentVersion: '1.0.0',
          newVersion: '2.0.0',
        },
      ],
      oldRefs,
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByTestId('flow-form')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /update reference/i }));
    expect(await screen.findByTestId('refs-drawer')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /keep-current/i }));

    await waitFor(() =>
      expect(mockUpdateRefsData).toHaveBeenCalledWith(expect.any(Object), oldRefs, false),
    );
  });

  it('shows an open-data error when the save request is rejected by state code', async () => {
    mockUpdateFlows.mockResolvedValueOnce({
      data: undefined,
      error: {
        state_code: 100,
        message: 'open data',
      },
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByTestId('flow-form')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith('This data is open data, save failed'),
    );
  });

  it('shows an under-review error when the save request is rejected by state code 20', async () => {
    mockUpdateFlows.mockResolvedValueOnce({
      data: undefined,
      error: {
        state_code: 20,
        message: 'under review',
      },
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByTestId('flow-form')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith('Data is under review, save failed'),
    );
  });

  it('shows the backend message for other save failures', async () => {
    mockUpdateFlows.mockResolvedValueOnce({
      data: undefined,
      error: {
        message: 'save failed',
      },
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByTestId('flow-form')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => expect(mockAntdMessage.error).toHaveBeenCalledWith('save failed'));
  });

  it('updates references inline when there are no newer versions and refreshes property metadata', async () => {
    const oldRefs = [
      {
        key: 'ref-1-current',
        id: 'source-1',
        type: 'source data set',
        currentVersion: '1.0.0',
        newVersion: '1.0.0',
      },
    ];
    mockGetRefsOfNewVersion.mockResolvedValueOnce({ newRefs: [], oldRefs });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');

    await userEvent.click(screen.getByRole('button', { name: /update reference/i }));

    await waitFor(() =>
      expect(mockUpdateRefsData).toHaveBeenCalledWith(expect.any(Object), oldRefs, false),
    );
    await waitFor(() => expect(mockGetFlowpropertyDetail).toHaveBeenCalledWith('fp-1', '2.0.0'));
    expect(screen.queryByTestId('refs-drawer')).not.toBeInTheDocument();
  });

  it('runs flow data check successfully without closing the drawer', async () => {
    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /switch-flow-tab/i }));
    await userEvent.click(screen.getByRole('button', { name: /sync-flow-data/i }));
    await userEvent.click(screen.getByRole('button', { name: /append-property/i }));
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() => expect(mockUpdateFlows).toHaveBeenCalled());
    await waitFor(() => expect(mockCheckData).toHaveBeenCalled());
    expect(mockValidateDatasetWithSdk).toHaveBeenCalled();
    expect(mockAntdMessage.success).toHaveBeenCalledWith('Data validation passed.');
    expect(screen.getByText('flow-rules-visible')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: /edit/i })).toBeInTheDocument();
  });

  it('runs review-mode reference checks and blocks flow submission on a version problem', async () => {
    mockGetFlowDetail.mockResolvedValueOnce({
      data: {
        json: {
          flowDataSet: {
            flowInformation: {
              dataSetInformation: {
                name: { baseName: [{ '@xml:lang': 'en', '#text': 'Existing flow' }] },
              },
            },
          },
        },
        stateCode: 0,
        version: '1.0.0',
      },
    });
    const versionProblem = {
      '@refObjectId': 'source-review',
      '@version': '01',
      '@type': 'source data set',
      ruleVerification: true,
      nonExistent: false,
      underReviewVersion: '02',
      versionUnderReview: true,
    };
    mockFindProblemNodes.mockReturnValueOnce([versionProblem]);
    mockBuildValidationIssues.mockReturnValueOnce([{ id: 'version-under-review' }]);

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: 'Submit Review' }));

    await waitFor(() =>
      expect(mockBuildValidationIssues).toHaveBeenCalledWith(
        expect.objectContaining({
          actionFrom: 'review',
          problemNodes: [versionProblem],
        }),
      ),
    );
    expect(mockCheckData).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(Array),
      expect.any(Array),
      expect.any(Object),
      expect.objectContaining({ actionFrom: 'review' }),
    );
    expect(mockFindProblemNodes).toHaveBeenCalledWith('review');
    expect(mockShowValidationIssueModal).toHaveBeenCalledWith(
      expect.objectContaining({
        title: {
          id: 'pages.validationIssues.modal.reviewTitle',
          defaultMessage: 'Review submission blocked',
        },
      }),
    );
    expect(mockSubmitDatasetReviewApi).not.toHaveBeenCalled();
  });

  it('keeps the drawer busy until the review request settles', async () => {
    let resolveSubmit!: (value: unknown) => void;
    const pendingSubmit = new Promise((resolve) => {
      resolveSubmit = resolve;
    });
    const actionRef = { current: { reload: jest.fn() } };
    mockGetFlowDetail.mockResolvedValueOnce({
      data: {
        json: {
          flowDataSet: {
            flowInformation: {
              dataSetInformation: {
                name: { baseName: [{ '@xml:lang': 'en', '#text': 'Existing flow' }] },
              },
            },
          },
        },
        stateCode: 0,
        version: '1.0.0',
      },
    });
    mockSubmitDatasetReviewApi.mockReturnValueOnce(pendingSubmit);

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        actionRef={actionRef as any}
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: 'Submit Review' }));

    await waitFor(() => expect(mockSubmitDatasetReviewApi).toHaveBeenCalled());
    expect(screen.getByTestId('spinning')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: /edit/i })).toBeInTheDocument();
    expect(actionRef.current.reload).not.toHaveBeenCalled();

    await act(async () => {
      resolveSubmit({ data: [{ review: { id: 'review-1' } }], error: null });
      await pendingSubmit;
    });

    await waitFor(() => expect(actionRef.current.reload).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog', { name: /edit/i })).not.toBeInTheDocument();
  });

  it('keeps flow data checks running when the background save fails', async () => {
    mockUpdateFlows.mockResolvedValueOnce({
      data: undefined,
      error: {
        message: 'check blocked',
      },
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() => expect(mockAntdMessage.error).toHaveBeenCalledWith('check blocked'));
    expect(mockCheckData).toHaveBeenCalled();
    expect(mockAntdMessage.success).not.toHaveBeenCalledWith('Data validation passed.');
  });

  it('reports flow data-check errors from refs and validation issues', async () => {
    mockCheckData.mockImplementation(async (_ref: any, unRule: any[], nonExistent: any[]) => {
      unRule.push({ '@refObjectId': 'source-1', '@version': '1.0.0' });
      nonExistent.push({ '@refObjectId': 'process-2', '@version': '2.0.0' });
    });
    mockFindProblemNodes.mockReturnValue([
      {
        '@refObjectId': 'contact-3',
        '@version': '3.0.0',
        ruleVerification: false,
        nonExistent: false,
      },
    ]);
    mockGetErrRefTab.mockReturnValue('flowInformation');
    mockValidateDatasetWithSdk.mockReturnValue({
      success: false,
      issues: [
        { path: flowTypeOfDatasetIssuePath },
        { path: ['flowDataSet', 'modellingAndValidation'] },
      ],
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith(
        expect.stringContaining('Data check failed in '),
      ),
    );
    expect(mockGetErrRefTab).toHaveBeenCalled();
  });

  it('maps flow-property reference validation issues back into ref-check context', async () => {
    const flowPropertyRef = {
      '@type': 'flow property data set',
      '@refObjectId': 'fp-1',
      '@version': '1.0.0',
    };
    const validationIssues = [
      {
        code: 'nonExistentRef',
        link: '/mydata/flowproperties?id=fp-1&version=1.0.0',
        ref: flowPropertyRef,
        tabName: 'flowProperties',
      },
    ];
    const mappedRefCheckData = [
      {
        id: 'fp-1',
        version: '1.0.0',
        ruleVerification: true,
        nonExistent: true,
      },
    ];

    mockCheckData.mockImplementation(async (_ref: any, _unRule: any[], nonExistent: any[]) => {
      nonExistent.push(flowPropertyRef);
    });
    mockGetErrRefTab.mockReturnValue('flowProperties');
    mockBuildValidationIssues.mockReturnValueOnce(validationIssues);
    mockMapValidationIssuesToRefCheckData.mockReturnValueOnce(mappedRefCheckData);

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() =>
      expect(mockMapValidationIssuesToRefCheckData).toHaveBeenCalledWith(validationIssues),
    );
    await waitFor(() =>
      expect(mockLatestRefCheckProviderValue?.refCheckData).toEqual(mappedRefCheckData),
    );
    expect(latestFlowFormProps.validationIssueTabNames).toEqual(['flowProperties']);
  });

  it('shows the generic flow data-check error when issues do not map to tabs', async () => {
    mockValidateDatasetWithSdk.mockReturnValue({
      success: false,
      issues: [{ path: ['flowDataSet'] }],
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith(
        'Data check failed, please check the data!',
      ),
    );
  });

  it('blocks data check when no flow properties are selected', async () => {
    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /clear-flow-properties/i }));
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith('Please select flow properties'),
    );
  });

  it('blocks data check when quantitative references are invalid', async () => {
    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /set-non-quant-properties/i }));
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith(
        'Select exactly one item as the quantitative reference',
      ),
    );
  });

  it('keeps derived reference-flow-property issues on flowProperties only', async () => {
    mockValidateDatasetWithSdk.mockReturnValue({
      success: false,
      issues: [{ path: flowReferenceToReferenceFlowPropertyIssuePath }],
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /set-non-quant-properties/i }));
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith(
        'Select exactly one item as the quantitative reference',
      ),
    );

    const latestBuildValidationIssuesArgs =
      mockBuildValidationIssues.mock.calls[mockBuildValidationIssues.mock.calls.length - 1]?.[0];

    expect(latestBuildValidationIssuesArgs.sdkInvalidTabNames).toEqual(['flowProperties']);
    expect(latestBuildValidationIssuesArgs.sdkInvalidDetails).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldPath: 'flowProperties.quantitativeReferenceSummary',
          tabName: 'flowProperties',
        }),
      ]),
    );
    expect(latestBuildValidationIssuesArgs.sdkInvalidDetails).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldPath: 'flowInformation.quantitativeReference.referenceToReferenceFlowProperty',
        }),
      ]),
    );
  });

  it('reports ProForm failure without calling the save API', async () => {
    renderWithProviders(<FlowsEdit id='flow-1' version='1.0.0' buttonType='text' lang='en' />);
    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await actFeedback(async () => {
      mockFeedbackForm.onFinishFailed({
        errorFields: [{ name: ['unmapped'], errors: ['Required'] }],
      });
    });
    expect(mockAntdMessage.error).toHaveBeenCalledWith(
      'Please check the highlighted form fields before continuing.',
    );
    expect(mockUpdateFlows).not.toHaveBeenCalled();
  });

  it('hydrates form state from AI suggestions when the assistant panel closes', async () => {
    const aiFlowData = {
      flowInformation: {
        dataSetInformation: {
          name: { baseName: [{ '@xml:lang': 'en', '#text': 'AI Flow' }] },
        },
      },
      flowProperties: {
        flowProperty: [
          {
            quantitativeReference: true,
            referenceToFlowPropertyDataSet: {
              '@refObjectId': 'fp-ai',
              '@version': '4.0.0',
              'common:shortDescription': [],
            },
          },
          {
            quantitativeReference: false,
            referenceToFlowPropertyDataSet: {
              '@refObjectId': 'fp-ai-2',
              '@version': '4.1.0',
              'common:shortDescription': [],
            },
          },
        ],
      },
    };
    const flowUtils = jest.requireMock('@/services/flows/util');
    flowUtils.genFlowFromData
      .mockImplementationOnce(() => loadedFlowData)
      .mockImplementationOnce(() => aiFlowData);

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /ai-suggestion/i }));
    expect(flowUtils.genFlowFromData).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: /apply-ai-json/i }));

    await waitFor(() => expect(screen.getByTestId('property-count')).toHaveTextContent('2'));
    expect(flowUtils.genFlowFromData).toHaveBeenCalledWith({ ai: true });
  });

  it('submits through the embedded form and closes refs and drawer from cancel actions', async () => {
    const actionRef = { current: { reload: jest.fn() } };
    const newRefs = [
      {
        key: 'ref-1',
        id: 'source-1',
        type: 'source data set',
        currentVersion: '1.0.0',
        newVersion: '2.0.0',
      },
    ];
    mockGetRefsOfNewVersion.mockResolvedValueOnce({ newRefs, oldRefs: [] });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        actionRef={actionRef as any}
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await act(async () => {
      fireEvent.submit(screen.getByTestId('flow-edit-form'));
    });

    await waitFor(() => expect(mockUpdateFlows).toHaveBeenCalled());
    expect(actionRef.current.reload).toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /edit/i })).not.toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    const reopenedDrawer = await screen.findByRole('dialog', { name: /edit/i });
    await userEvent.click(
      within(reopenedDrawer).getByRole('button', { name: /update reference/i }),
    );
    expect(await screen.findByTestId('refs-drawer')).toBeInTheDocument();

    await act(async () => {
      latestRefsDrawerProps.onCancel();
    });
    await waitFor(() => expect(screen.queryByTestId('refs-drawer')).not.toBeInTheDocument());

    const headerCloseButton = within(reopenedDrawer)
      .getAllByRole('button')
      .find((button) => button.textContent === 'close');
    expect(headerCloseButton).toBeTruthy();
    await userEvent.click(headerCloseButton!);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /edit/i })).not.toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    const reopenedAfterHeaderClose = await screen.findByRole('dialog', { name: /edit/i });
    await userEvent.click(
      within(reopenedAfterHeaderClose).getByRole('button', { name: /cancel/i }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /edit/i })).not.toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    const drawerAgain = await screen.findByRole('dialog', { name: /edit/i });
    const drawerCloseButton = within(drawerAgain)
      .getAllByRole('button')
      .find((button) => button.textContent === 'Close');
    expect(drawerCloseButton).toBeTruthy();
    await userEvent.click(drawerCloseButton!);

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /edit/i })).not.toBeInTheDocument(),
    );
  });

  it('handles sparse detail payloads, single flow-property objects, and missing active-tab values', async () => {
    const flowUtils = jest.requireMock('@/services/flows/util');

    mockGetFlowDetail.mockResolvedValueOnce({
      data: {},
      version: '1.0.0',
    });
    flowUtils.genFlowFromData.mockImplementationOnce(() => ({
      id: 'flow-1',
      flowInformation: {
        dataSetInformation: {
          name: { baseName: [{ '@xml:lang': 'en', '#text': 'Sparse flow' }] },
        },
      },
      flowProperties: {
        flowProperty: {
          quantitativeReference: true,
          referenceToFlowPropertyDataSet: {
            'common:shortDescription': [],
          },
        },
      },
    }));
    mockGetRefsOfNewVersion.mockResolvedValueOnce({ newRefs: [], oldRefs: [] });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(await screen.findByTestId('property-count')).toHaveTextContent('1');
    expect(flowUtils.genFlowFromData).toHaveBeenCalledWith({});

    await userEvent.click(screen.getByRole('button', { name: /switch-flow-tab/i }));
    await act(async () => {
      latestFlowFormProps.formRef.current.setFieldsValue({ unrelated: true });
    });
    await userEvent.click(screen.getByRole('button', { name: /sync-flow-data/i }));
    await userEvent.click(screen.getByRole('button', { name: /update reference/i }));

    await waitFor(() => expect(mockGetFlowpropertyDetail).toHaveBeenCalledWith('', ''));
  });

  it('dedupes repeated error tabs during data checks', async () => {
    mockCheckData.mockImplementation(async (_ref: any, unRule: any[], nonExistent: any[]) => {
      unRule.push({ '@refObjectId': 'source-1', '@version': '1.0.0' });
      nonExistent.push({ '@refObjectId': 'process-1', '@version': '1.0.0' });
    });
    mockFindProblemNodes.mockReturnValue([
      {
        '@refObjectId': 'contact-1',
        '@version': '1.0.0',
        ruleVerification: false,
        nonExistent: false,
      },
    ]);
    mockGetErrRefTab.mockReturnValue('flowInformation');
    mockValidateDatasetWithSdk.mockReturnValue({
      success: false,
      issues: [{ path: flowTypeOfDatasetIssuePath }],
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith(
        expect.stringContaining('Data check failed in '),
      ),
    );
    expect(mockGetErrRefTab).toHaveBeenCalledTimes(3);
  });

  it('adds new error tabs from refs, problem nodes, and type-of-dataset issues', async () => {
    mockCheckData.mockImplementation(async (_ref: any, unRule: any[], nonExistent: any[]) => {
      unRule.push({ '@refObjectId': 'source-2', '@version': '1.0.0' });
      expect(nonExistent).toEqual([]);
    });
    mockFindProblemNodes.mockReturnValue([
      {
        '@refObjectId': 'contact-2',
        '@version': '2.0.0',
        ruleVerification: false,
        nonExistent: false,
      },
    ]);
    mockGetErrRefTab
      .mockImplementationOnce(() => 'modellingAndValidation')
      .mockImplementationOnce(() => 'administrativeInformation');
    mockValidateDatasetWithSdk.mockReturnValue({
      success: false,
      issues: [{ path: flowTypeOfDatasetIssuePath }],
    });

    renderWithProviders(<FlowsEdit id='flow-1' version='1.0.0' buttonType='text' lang='en' />);

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith(
        expect.stringContaining('Flow information'),
      ),
    );
    expect(mockGetErrRefTab).toHaveBeenCalledTimes(2);
    expect(mockBuildValidationIssues).toHaveBeenCalledWith(
      expect.objectContaining({
        sdkInvalidDetails: expect.arrayContaining([
          expect.objectContaining({
            fieldPath: 'modellingAndValidation.LCIMethod.typeOfDataSet',
            tabName: 'flowInformation',
          }),
        ]),
        sdkInvalidTabNames: ['flowInformation'],
      }),
    );
  });

  it('supports icon triggers and closes AI suggestions without dataset payloads', async () => {
    const flowUtils = jest.requireMock('@/services/flows/util');

    flowUtils.genFlowFromData
      .mockImplementationOnce(() => loadedFlowData)
      .mockImplementationOnce(() => ({
        flowInformation: {
          dataSetInformation: {
            name: { baseName: [{ '@xml:lang': 'en', '#text': 'Empty AI flow' }] },
          },
        },
      }));

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='icon'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    const callsBeforeClose = flowUtils.genFlowFromData.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: /ai-suggestion/i }));
    await userEvent.click(screen.getByRole('button', { name: /apply-empty-ai-json/i }));

    expect(flowUtils.genFlowFromData).toHaveBeenCalledTimes(callsBeforeClose);
  });

  it('falls back to the default edit label when buttonType is empty', async () => {
    renderWithProviders(
      <FlowsEdit id='flow-1' version='1.0.0' buttonType='' lang='en' updateErrRef={jest.fn()} />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    expect(await screen.findByRole('dialog', { name: /edit/i })).toBeInTheDocument();
  });

  it('opens automatically and triggers silent auto-check when requested', async () => {
    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        autoOpen
        autoCheckRequired
        updateErrRef={jest.fn()}
      />,
    );

    await screen.findByRole('dialog', { name: /edit/i });
    await waitFor(() => expect(mockUpdateFlows).toHaveBeenCalled());
    expect(mockCheckData).toHaveBeenCalled();
  });

  it('blocks flow data checks when the current dataset is under review', async () => {
    mockGetFlowDetail.mockResolvedValueOnce({
      data: {
        stateCode: 20,
        json: {
          flowDataSet: loadedFlowData,
        },
      },
    });

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() =>
      expect(mockAntdMessage.error).toHaveBeenCalledWith(
        'This data set is under review and cannot be validated',
      ),
    );
    expect(mockCheckData).not.toHaveBeenCalled();
  });

  it('shows the validation-issue modal when structured flow validation issues exist', async () => {
    mockCheckData.mockImplementationOnce(async (_ref: any, unRule: any[]) => {
      unRule.push({ '@refObjectId': 'source-1', '@version': '1.0.0' });
    });
    mockBuildValidationIssues.mockReturnValueOnce([
      {
        code: 'ruleVerificationFailed',
        link: '/mydata/flows?id=flow-1&version=1.0.0',
        ref: {
          '@type': 'flow data set',
          '@refObjectId': 'flow-1',
          '@version': '1.0.0',
        },
      },
    ]);

    renderWithProviders(
      <FlowsEdit
        id='flow-1'
        version='1.0.0'
        buttonType='text'
        lang='en'
        updateErrRef={jest.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /edit/i }));
    await screen.findByTestId('flow-form');
    await userEvent.click(screen.getByRole('button', { name: /^data check$/i }));

    await waitFor(() => expect(mockShowValidationIssueModal).toHaveBeenCalledTimes(1));
  });
});
