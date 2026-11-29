// @ts-nocheck
import { act as actFeedback, fireEvent as fireFeedback } from '@testing-library/react';
let mockFeedbackForm: any;
import SourceCreate from '@/pages/Sources/Components/create';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, screen, waitFor, within } from '../../../helpers/testUtils';

const toText = (node: any): string => {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (node?.props?.defaultMessage) return node.props.defaultMessage;
  if (node?.props?.id) return node.props.id;
  if (node?.props?.children) return toText(node.props.children);
  return '';
};

jest.mock('umi', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  }),
}));

jest.mock('uuid', () => ({
  v4: jest.fn(() => 'uuid-source-create'),
}));

jest.mock('@/services/general/data', () => ({
  __esModule: true,
  initVersion: '01.00.000',
}));

jest.mock('@/services/general/util', () => ({
  __esModule: true,
  formatDateTime: jest.fn(() => '2024-01-01T00:00:00Z'),
  getImportedId: jest.fn(() => undefined),
  isSupabaseDuplicateKeyError: jest.fn(() => false),
}));

jest.mock('@ant-design/icons', () => ({
  __esModule: true,
  CloseOutlined: () => <span>close</span>,
  CopyOutlined: () => <span>copy</span>,
  PlusOutlined: () => <span>plus</span>,
}));

jest.mock('antd', () => {
  const React = require('react');

  const message = {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warning: jest.fn(),
    loading: jest.fn(),
  };

  const Button = React.forwardRef(
    (
      { children, onClick, icon, disabled, type = 'button', ...rest }: any,
      ref: React.Ref<HTMLButtonElement>,
    ) => (
      <button
        ref={ref}
        type='button'
        onClick={disabled ? undefined : onClick}
        disabled={disabled}
        data-button-type={type}
        {...rest}
      >
        {icon}
        {children}
      </button>
    ),
  );
  Button.displayName = 'MockButton';

  const Drawer = ({ open, onClose, title, extra, footer, children, getContainer }: any) => {
    if (!open) return null;
    getContainer?.();
    const label = toText(title) || 'drawer';
    return (
      <div role='dialog' aria-label={label}>
        <div>{extra}</div>
        <div>{children}</div>
        <div>{footer}</div>
        <button type='button' onClick={onClose}>
          Close
        </button>
      </div>
    );
  };

  const Space = ({ children }: any) => <div>{children}</div>;
  const Tooltip = ({ title, children }: any) => {
    const label = toText(title);
    if (React.isValidElement(children)) {
      return React.cloneElement(children, {
        'aria-label': children.props['aria-label'] ?? label,
      });
    }
    return <span title={label}>{children}</span>;
  };
  const Spin = ({ spinning, children }: any) => (spinning ? <div>Loading...</div> : children);

  const ConfigProvider = ({ children }: any) => <>{children}</>;

  const theme = {
    useToken: () => ({
      token: {
        colorPrimary: '#1677ff',
        colorTextDescription: '#8c8c8c',
      },
    }),
  };

  return (() => {
    const antdModuleMock = {
      __esModule: true,
      Button,
      Drawer,
      ConfigProvider,
      Space,
      Spin,
      Tooltip,
      message,
      theme,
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

const getMockAntdMessage = () => jest.requireMock('antd').message as Record<string, jest.Mock>;

jest.mock('@ant-design/pro-components', () => {
  const React = require('react');

  const ProFormContext = React.createContext<any>(null);

  const deepMerge = (target: any, source: any): any => {
    const base = Array.isArray(target) ? [...target] : { ...(target ?? {}) };
    Object.entries(source ?? {}).forEach(([key, value]) => {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        base[key] = deepMerge(base[key], value);
      } else {
        base[key] = value;
      }
    });
    return base;
  };

  const setDeepValue = (object: any, path: any[], value: any) => {
    if (!path.length) return;
    const [head, ...rest] = path;
    if (rest.length === 0) {
      object[head] = value;
      return;
    }
    if (!object[head] || typeof object[head] !== 'object') {
      object[head] = {};
    }
    setDeepValue(object[head], rest, value);
  };

  const buildNestedValue = (path: any[], value: any): any => {
    if (!path.length) {
      return value;
    }
    const [head, ...rest] = path;
    if (!rest.length) {
      return { [head]: value };
    }
    return { [head]: buildNestedValue(rest, value) };
  };

  const ProForm = ({
    formRef,
    initialValues = {},
    onValuesChange,
    onFinish,
    onFinishFailed,
    submitter,
    children,
  }: any) => {
    mockFeedbackForm = { onFinish, onFinishFailed, formRef };
    const initialRef = React.useRef(initialValues);
    const [values, setValues] = React.useState<any>(initialValues ?? {});
    const pendingChangeRef = React.useRef<any>(null);

    const handleSetFieldValue = React.useCallback((pathInput: any, nextValue: any) => {
      const path = Array.isArray(pathInput) ? pathInput : [pathInput];
      setValues((previous: any) => {
        const draft = JSON.parse(JSON.stringify(previous ?? {}));
        setDeepValue(draft, path, nextValue);
        const changed = buildNestedValue(path, nextValue);
        pendingChangeRef.current = { changed, nextValues: draft };
        return draft;
      });
    }, []);

    const handleSetFieldsValue = React.useCallback((next: any = {}) => {
      setValues((previous: any) => {
        const merged = deepMerge(previous, next);
        pendingChangeRef.current = { changed: next, nextValues: merged };
        return merged;
      });
    }, []);

    const handleResetFields = React.useCallback(() => {
      setValues(initialRef.current ?? {});
    }, []);

    const handleGetFieldsValue = React.useCallback(() => values, [values]);

    const handleSubmit = React.useCallback(async () => {
      return onFinish?.();
    }, [onFinish]);

    React.useImperativeHandle(formRef, () => ({
      getFieldsValue: handleGetFieldsValue,
      setFieldsValue: handleSetFieldsValue,
      resetFields: handleResetFields,
      setFieldValue: handleSetFieldValue,
      submit: handleSubmit,
      validateFields: async () => values,
    }));

    React.useEffect(() => {
      if (pendingChangeRef.current) {
        const { changed, nextValues } = pendingChangeRef.current;
        pendingChangeRef.current = null;
        onValuesChange?.(changed, nextValues);
      }
    }, [values, onValuesChange]);

    const contextValue = React.useMemo(
      () => ({
        values,
        setFieldValue: handleSetFieldValue,
        setFieldsValue: handleSetFieldsValue,
      }),
      [values, handleSetFieldValue, handleSetFieldsValue],
    );

    return (
      <ProFormContext.Provider value={contextValue}>
        <div data-testid='submitter-render'>{JSON.stringify(submitter?.render?.() ?? null)}</div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void onFinish?.();
          }}
        >
          {typeof children === 'function' ? children(values) : children}
        </form>
      </ProFormContext.Provider>
    );
  };

  return {
    __esModule: true,
    ProForm,
    __ProFormContext: ProFormContext,
  };
});

jest.mock('@/components/ToolBarButton', () => ({
  __esModule: true,
  default: ({ tooltip, onClick }: any) => (
    <button type='button' onClick={onClick}>
      {toText(tooltip) || 'button'}
    </button>
  ),
}));

jest.mock('@/pages/Sources/Components/form', () => {
  const React = require('react');
  const { __ProFormContext } = jest.requireMock('@ant-design/pro-components');
  return {
    __esModule: true,
    SourceForm: ({ onData, onTabChange, setFileList, setLoadFiles }: any) => {
      const context =
        React.useContext(__ProFormContext) ?? ({ values: {}, setFieldValue: () => {} } as any);

      const shortName =
        context.values?.sourceInformation?.dataSetInformation?.['common:shortName'] ?? '';

      return (
        <div>
          <label htmlFor='source-short-name'>Short Name</label>
          <input
            id='source-short-name'
            value={shortName}
            onChange={(event) => {
              context.setFieldValue?.(
                ['sourceInformation', 'dataSetInformation', 'common:shortName'],
                event.target.value,
              );
              onData?.();
            }}
          />
          <button
            type='button'
            onClick={() => {
              setFileList?.([{ uid: 'file-existing', name: 'existing.pdf' }]);
              setLoadFiles?.([{ uid: 'file-existing', name: 'existing.pdf' }]);
            }}
          >
            mock-file
          </button>
          <button
            type='button'
            onClick={() => {
              setFileList?.([]);
            }}
          >
            clear-files
          </button>
          <button
            type='button'
            onClick={() => {
              onData?.();
            }}
          >
            sync-tab
          </button>
          <button
            type='button'
            onClick={() => {
              onTabChange?.('administrativeInformation');
            }}
          >
            tab-admin
          </button>
        </div>
      );
    },
  };
});

jest.mock('@/services/sources/api', () => ({
  __esModule: true,
  createSource: jest.fn(),
  createSourceVersion: jest.fn(),
  getSourceDetail: jest.fn(),
}));

jest.mock('@/services/sources/util', () => ({
  __esModule: true,
  genSourceFromData: jest.fn(() => ({})),
}));

jest.mock('@/services/supabase/storage', () => ({
  __esModule: true,
  getThumbFileUrls: jest.fn(() => Promise.resolve([])),
  removeFile: jest.fn(() => Promise.resolve({ error: null })),
  uploadFile: jest.fn(() => Promise.resolve({ error: null })),
}));

jest.mock('@/services/supabase/key', () => ({
  __esModule: true,
  supabaseStorageBucket: 'sources',
}));

const {
  createSource: mockCreateSource,
  createSourceVersion: mockCreateSourceVersion,
  getSourceDetail: mockGetSourceDetail,
} = jest.requireMock('@/services/sources/api');
const { genSourceFromData: mockGenSourceFromData } = jest.requireMock('@/services/sources/util');
const {
  getThumbFileUrls: mockGetThumbFileUrls,
  removeFile: mockRemoveFile,
  uploadFile: mockUploadFile,
} = jest.requireMock('@/services/supabase/storage');
const {
  getImportedId: mockGetImportedId,
  isSupabaseDuplicateKeyError: mockIsSupabaseDuplicateKeyError,
} = jest.requireMock('@/services/general/util');

describe('SourceCreate component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateSource.mockResolvedValue({ data: [{ id: 'source-new' }] });
    mockCreateSourceVersion.mockResolvedValue({ data: [{ id: 'source-new' }] });
    mockGetSourceDetail.mockResolvedValue({
      data: { json: { sourceDataSet: {} } },
    });
    mockGenSourceFromData.mockReturnValue({
      sourceInformation: {
        dataSetInformation: {
          'common:shortName': 'Existing Source',
          referenceToDigitalFile: [],
        },
      },
      administrativeInformation: {
        publicationAndOwnership: {
          'common:dataSetVersion': '01.00.000',
        },
      },
    });
    mockGetThumbFileUrls.mockResolvedValue([]);
    mockRemoveFile.mockResolvedValue({ error: null });
    mockUploadFile.mockResolvedValue({ error: null });
    mockGetImportedId.mockReturnValue(undefined);
    mockIsSupabaseDuplicateKeyError.mockReturnValue(false);
    Object.values(getMockAntdMessage()).forEach((fn) => fn.mockClear());
  });

  it('reports form validation failures and scrolls to the invalid field', async () => {
    mockFeedbackForm = undefined;
    renderWithProviders(<SourceCreate lang='en' actionRef={{ current: { reload: jest.fn() } }} />);
    fireFeedback.click(screen.getByRole('button', { name: 'Create' }));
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
      expect(mockCreateSource).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([new Error('  Save interrupted  '), {}])(
    'handles unexpected save errors and releases loading: %j',
    async (error) => {
      mockCreateSource.mockRejectedValueOnce(error);
      mockFeedbackForm = undefined;
      renderWithProviders(
        <SourceCreate lang='en' actionRef={{ current: { reload: jest.fn() } }} />,
      );
      fireFeedback.click(screen.getByRole('button', { name: 'Create' }));
      await waitFor(() => expect(mockFeedbackForm?.formRef.current).toBeTruthy());
      let result;
      await actFeedback(async () => {
        result = await mockFeedbackForm.onFinish();
      });
      expect(result).toBe(false);
      expect(jest.requireMock('antd').message.error).toHaveBeenCalledWith(
        error instanceof Error ? 'Save interrupted' : 'Action failed',
      );
      expect(screen.queryByTestId('spin')).not.toBeInTheDocument();
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
      expect(mockCreateSource).toHaveBeenCalledTimes(1);
    },
  );

  it('submits new source and triggers reload', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    renderWithProviders(
      <SourceCreate lang='en' actionRef={actionRef as any} onClose={jest.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: 'Create' }));

    const drawer = await screen.findByRole('dialog', { name: 'Create Source' });

    const shortNameInput = within(drawer).getByLabelText('Short Name');
    await user.clear(shortNameInput);
    await user.type(shortNameInput, 'My Source');

    await user.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(mockCreateSource).toHaveBeenCalledTimes(1));
    expect(mockCreateSource).toHaveBeenCalledWith(
      'uuid-source-create',
      expect.objectContaining({
        sourceInformation: expect.objectContaining({
          dataSetInformation: expect.objectContaining({
            'common:shortName': 'My Source',
          }),
        }),
      }),
    );

    await waitFor(() =>
      expect(getMockAntdMessage().success).toHaveBeenCalledWith('Created successfully!'),
    );
    expect(actionRef.current.reload).toHaveBeenCalledWith(true);

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Create Source' })).not.toBeInTheDocument(),
    );
  });

  it('loads the existing record for createVersion and reuses the original id', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <SourceCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        actionType='createVersion'
        id='source-1'
        version='1.0.0'
        newVersion='02.00.000'
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create Version' }));

    const drawer = await screen.findByRole('dialog', { name: 'Create Version' });
    await waitFor(() => expect(mockGetSourceDetail).toHaveBeenCalledWith('source-1', '1.0.0'));
    expect(mockGetThumbFileUrls).toHaveBeenCalledWith([]);
    expect(within(drawer).getByLabelText('Short Name')).toHaveValue('Existing Source');

    await user.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockCreateSourceVersion).toHaveBeenCalledWith(
        'source-1',
        '1.0.0',
        expect.objectContaining({
          sourceInformation: expect.objectContaining({
            dataSetInformation: expect.objectContaining({
              'common:shortName': 'Existing Source',
              referenceToDigitalFile: [],
            }),
          }),
          administrativeInformation: expect.objectContaining({
            publicationAndOwnership: expect.objectContaining({
              'common:dataSetVersion': '02.00.000',
            }),
          }),
        }),
      ),
    );
  });

  it('falls back to empty create-version identifiers when runtime props are missing', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <SourceCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        actionType='createVersion'
        {...({ id: undefined, version: undefined } as any)}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create Version' }));

    const drawer = await screen.findByRole('dialog', { name: 'Create Version' });
    await user.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockCreateSourceVersion).toHaveBeenCalledWith('', '', expect.any(Object)),
    );
  });

  it('uploads newly attached files after a successful save', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <SourceCreate lang='en' actionRef={{ current: { reload: jest.fn() } } as any} />,
    );

    await user.click(screen.getByRole('button', { name: 'Create' }));

    const drawer = await screen.findByRole('dialog', { name: 'Create Source' });
    await user.click(within(drawer).getByRole('button', { name: 'mock-file' }));
    await user.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockUploadFile).toHaveBeenCalledWith(
        'uuid-source-create.pdf',
        expect.objectContaining({ uid: 'file-existing', name: 'existing.pdf' }),
      ),
    );
  });

  it('shows the duplicate-id error and keeps the drawer open on failure', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    mockCreateSource.mockResolvedValue({
      data: null,
      error: { message: 'duplicate' },
    });
    mockIsSupabaseDuplicateKeyError.mockReturnValue(true);

    renderWithProviders(
      <SourceCreate lang='en' actionRef={actionRef as any} onClose={jest.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: 'Create' }));

    const drawer = await screen.findByRole('dialog', { name: 'Create Source' });
    await user.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(getMockAntdMessage().error).toHaveBeenCalledWith(
        'Data with the same ID and version already exists.',
      ),
    );
    expect(actionRef.current.reload).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Create Source' })).toBeInTheDocument();
  });

  it('shows the backend error message when create fails for another reason', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    mockCreateSource.mockResolvedValue({
      data: null,
      error: { message: 'create failed' },
    });

    renderWithProviders(
      <SourceCreate lang='en' actionRef={actionRef as any} onClose={jest.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: 'Create' }));

    const drawer = await screen.findByRole('dialog', { name: 'Create Source' });
    await user.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(getMockAntdMessage().error).toHaveBeenCalledWith('create failed'));
    expect(actionRef.current.reload).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Create Source' })).toBeInTheDocument();
  });

  it('falls back to the generic error label when the backend does not include a message', async () => {
    const user = userEvent.setup();

    mockCreateSource.mockResolvedValue({
      data: null,
      error: {},
    });

    renderWithProviders(
      <SourceCreate lang='en' actionRef={{ current: { reload: jest.fn() } } as any} />,
    );

    await user.click(screen.getByRole('button', { name: 'Create' }));
    const drawer = await screen.findByRole('dialog', { name: 'Create Source' });
    await user.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(getMockAntdMessage().error).toHaveBeenCalledWith('Action failed'));
  });

  it('opens in copy mode and closes from both header and footer actions', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();

    renderWithProviders(
      <SourceCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        actionType='copy'
        id='source-1'
        version='1.0.0'
        onClose={onClose}
      />,
    );

    const initialCloseCount = onClose.mock.calls.length;

    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('dialog', { name: 'Copy Source' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'close' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(initialCloseCount + 1));

    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('dialog', { name: 'Copy Source' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(initialCloseCount + 2));

    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('dialog', { name: 'Copy Source' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(initialCloseCount + 3));
  });

  it('auto-opens imported data and reuses the imported id on save', async () => {
    const user = userEvent.setup();
    mockGetImportedId.mockReturnValue('imported-source-id');
    mockGenSourceFromData.mockReturnValueOnce({
      sourceInformation: {
        dataSetInformation: {
          'common:shortName': 'Imported Source',
          referenceToDigitalFile: [],
        },
      },
      administrativeInformation: {
        publicationAndOwnership: {
          'common:dataSetVersion': '01.00.000',
        },
      },
    });

    renderWithProviders(
      <SourceCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        importData={[{ sourceDataSet: { sourceInformation: {} } } as any]}
      />,
    );

    const drawer = await screen.findByRole('dialog', { name: 'Create Source' });
    expect(mockGenSourceFromData).toHaveBeenCalledWith({ sourceInformation: {} });
    expect(within(drawer).getByLabelText('Short Name')).toHaveValue('Imported Source');

    await user.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockCreateSource).toHaveBeenCalledWith(
        'imported-source-id',
        expect.objectContaining({
          sourceInformation: expect.objectContaining({
            dataSetInformation: expect.objectContaining({
              'common:shortName': 'Imported Source',
            }),
          }),
        }),
      ),
    );
  });

  it('falls back to an empty dataset object when the detail response omits sourceDataSet', async () => {
    const user = userEvent.setup();
    mockGetSourceDetail.mockResolvedValueOnce({
      data: { json: {} },
    });

    renderWithProviders(
      <SourceCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        actionType='copy'
        id='source-1'
        version='1.0.0'
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Copy' }));

    await waitFor(() => expect(mockGenSourceFromData).toHaveBeenCalledWith({}));
  });

  it.each([
    ['copy', 'blob:preview'],
    ['copy', '.'],
    ['createVersion', 'blob:preview'],
    ['createVersion', ''],
  ] as const)(
    'preserves canonical attachment uid during %s with UI url %s',
    async (actionType, previewUrl) => {
      const user = userEvent.setup();
      mockGetThumbFileUrls.mockResolvedValueOnce([
        {
          uid: '../sources/existing.pdf',
          name: 'existing.pdf',
          url: previewUrl,
        },
      ]);

      renderWithProviders(
        <SourceCreate
          lang='en'
          actionRef={{ current: { reload: jest.fn() } } as any}
          actionType={actionType}
          id='source-1'
          version='1.0.0'
        />,
      );

      await user.click(
        screen.getByRole('button', { name: actionType === 'copy' ? 'Copy' : 'Create Version' }),
      );
      const drawer = await screen.findByRole('dialog', {
        name: actionType === 'copy' ? 'Copy Source' : 'Create Version',
      });
      await user.click(within(drawer).getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(
          actionType === 'copy' ? mockCreateSource : mockCreateSourceVersion,
        ).toHaveBeenCalledWith(
          actionType === 'copy' ? 'uuid-source-create' : 'source-1',
          ...(actionType === 'copy' ? [] : ['1.0.0']),
          expect.objectContaining({
            sourceInformation: expect.objectContaining({
              dataSetInformation: expect.objectContaining({
                referenceToDigitalFile: [{ '@uri': '../sources/existing.pdf' }],
              }),
            }),
          }),
        ),
      );
      expect(mockUploadFile).not.toHaveBeenCalled();
    },
  );

  it.each(['https://example.org/file.pdf', './relative/file.pdf', 'javascript:alert(1)'])(
    'removes reference %s from a copied Source without deleting a Storage object',
    async (uri) => {
      const user = userEvent.setup();
      mockGetThumbFileUrls.mockResolvedValueOnce([{ uid: uri, name: 'reference', url: '' }]);
      renderWithProviders(
        <SourceCreate
          lang='en'
          actionRef={{ current: { reload: jest.fn() } } as any}
          actionType='copy'
          id='source-1'
          version='1.0.0'
        />,
      );
      await user.click(screen.getByRole('button', { name: 'Copy' }));
      const drawer = await screen.findByRole('dialog', { name: 'Copy Source' });
      await user.click(within(drawer).getByRole('button', { name: 'clear-files' }));
      await user.click(within(drawer).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(mockCreateSource).toHaveBeenCalled());
      expect(mockRemoveFile).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['remove failed', 'remove failed'],
    ['   ', 'Action failed'],
  ])(
    'removes deleted original files and normalizes storage errors: %s',
    async (backendMessage, expected) => {
      const user = userEvent.setup();
      mockGetThumbFileUrls.mockResolvedValueOnce([
        {
          uid: '../sources/old.pdf',
          name: 'old.pdf',
          url: '../sources/old.pdf',
        },
      ]);
      mockRemoveFile.mockResolvedValueOnce({ error: { message: backendMessage } });

      renderWithProviders(
        <SourceCreate
          lang='en'
          actionRef={{ current: { reload: jest.fn() } } as any}
          actionType='copy'
          id='source-1'
          version='1.0.0'
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Copy' }));
      const drawer = await screen.findByRole('dialog', { name: 'Copy Source' });
      await user.click(within(drawer).getByRole('button', { name: 'clear-files' }));
      await user.click(within(drawer).getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(mockRemoveFile).toHaveBeenCalledWith(['old.pdf']));
      expect(getMockAntdMessage().error).toHaveBeenCalledWith(expected);
      expect(mockCreateSource).toHaveBeenCalledTimes(1);
    },
  );

  it('syncs the active tab back into form state when the child requests it', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <SourceCreate lang='en' actionRef={{ current: { reload: jest.fn() } } as any} />,
    );

    await user.click(screen.getByRole('button', { name: 'Create' }));
    const drawer = await screen.findByRole('dialog', { name: 'Create Source' });

    await user.click(within(drawer).getByRole('button', { name: 'sync-tab' }));
    await user.click(within(drawer).getByRole('button', { name: 'tab-admin' }));
    await user.click(within(drawer).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(mockCreateSource).toHaveBeenCalledTimes(1));
  });
});
