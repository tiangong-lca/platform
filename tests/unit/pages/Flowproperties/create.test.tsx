// @ts-nocheck
import { act as actFeedback, fireEvent as fireFeedback } from '@testing-library/react';
let mockFeedbackForm: any;
import FlowpropertiesCreate from '@/pages/Flowproperties/Components/create';
import userEvent from '@testing-library/user-event';
import { act, renderWithProviders, screen, waitFor } from '../../../helpers/testUtils';

const toText = (node: any): string => {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (node?.props?.defaultMessage) return node.props.defaultMessage;
  if (node?.props?.id) return node.props.id;
  if (node?.props?.children) return toText(node.props.children);
  return '';
};

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
};
const mockGetImportedId = jest.fn(() => undefined);
const mockIsSupabaseDuplicateKeyError = jest.fn(() => false);
const mockGetFlowpropertyDetail = jest.fn(async () => ({
  data: {
    json: {
      flowPropertyDataSet: {
        administrativeInformation: {
          publicationAndOwnership: {
            'common:dataSetVersion': '01.00.000',
          },
        },
      },
    },
    version: '1.0.0',
  },
}));

jest.mock('umi', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  useIntl: () => mockIntl,
}));

jest.mock('uuid', () => ({
  __esModule: true,
  v4: jest.fn(() => 'generated-flowproperty-id'),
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

  const ConfigProvider = ({ children }: any) => <div>{children}</div>;

  const Button = ({ children, onClick, disabled, icon, ...rest }: any) => (
    <button type='button' onClick={disabled ? undefined : onClick} disabled={disabled} {...rest}>
      {icon}
      {children}
    </button>
  );

  const Drawer = ({ open, title, extra, footer, onClose, children, getContainer }: any) => {
    if (!open) return null;
    getContainer?.();
    return (
      <div
        role='dialog'
        aria-label={toText(title) || 'drawer'}
        data-has-container={String(Boolean(getContainer?.()))}
      >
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

  const Spin = ({ spinning, children }: any) =>
    spinning ? <div data-testid='spin'>{children}</div> : <div>{children}</div>;

  return (() => {
    const antdModuleMock = {
      __esModule: true,
      Button,
      Drawer,
      Space,
      Tooltip,
      Spin,
      message,
      ConfigProvider,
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

jest.mock('@ant-design/pro-components', () => {
  const React = require('react');

  const setNestedValue = (source: any, path: any[], value: any) => {
    const next = { ...source };
    let cursor = next;
    for (let index = 0; index < path.length - 1; index += 1) {
      const key = path[index];
      cursor[key] = cursor[key] ? { ...cursor[key] } : {};
      cursor = cursor[key];
    }
    cursor[path[path.length - 1]] = value;
    return next;
  };

  const ProForm = ({
    formRef,
    initialValues = {},
    onFinish,
    onFinishFailed,
    children,
    submitter,
    onValuesChange,
  }: any) => {
    mockFeedbackForm = { onFinish, onFinishFailed, formRef };
    const [values, setValues] = React.useState<any>(initialValues ?? {});

    const setFieldValue = React.useCallback((path: any[], value: any) => {
      setValues((prev: any) => setNestedValue(prev, path, value));
    }, []);

    React.useEffect(() => {
      if (!formRef) return;
      formRef.current = {
        submit: async () => {
          await onFinish?.();
        },
        setFieldsValue: (next: any) => {
          setValues((prev: any) => {
            const merged = { ...prev, ...next };
            onValuesChange?.({}, merged);
            return merged;
          });
        },
        resetFields: () => {
          setValues(initialValues ?? {});
        },
        getFieldsValue: () => ({ ...values }),
        setFieldValue,
      };
    }, [formRef, onFinish, initialValues, onValuesChange, setFieldValue, values]);

    return (
      <form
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

jest.mock('@/components/ToolBarButton', () => ({
  __esModule: true,
  default: ({ tooltip, onClick }: any) => (
    <button type='button' onClick={onClick}>
      {toText(tooltip) || 'button'}
    </button>
  ),
}));

jest.mock('@/pages/Flowproperties/Components/form', () => {
  const React = require('react');
  return {
    __esModule: true,
    FlowpropertyForm: ({ formRef, onTabChange, onData }: any) => {
      const [name, setName] = React.useState('');
      React.useEffect(() => {
        formRef.current?.setFieldsValue({
          flowPropertiesInformation: {
            dataSetInformation: {
              'common:name': [{ '#text': name, '@lang': 'en' }],
            },
          },
        });
      }, [formRef, name]);
      return (
        <div>
          <label htmlFor='flowproperty-name-input'>Flow property name</label>
          <input
            id='flowproperty-name-input'
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button type='button' onClick={() => formRef.current?.setFieldsValue({})}>
            merge-empty
          </button>
          <button type='button' onClick={() => onTabChange?.('administrativeInformation')}>
            switch-tab
          </button>
          <button type='button' onClick={() => onData?.()}>
            sync-tab
          </button>
        </div>
      );
    },
  };
});

const mockCreateFlowproperties = jest.fn(async () => ({
  data: [{ id: 'fp-created', version: '1.0.0' }],
}));
const mockCreateFlowpropertiesVersion = jest.fn(async () => ({
  data: [{ id: 'fp-created', version: '1.0.0' }],
}));
const mockGenFlowpropertyFromData = jest.fn((payload: any) => payload ?? {});

jest.mock('@/services/flowproperties/api', () => ({
  __esModule: true,
  createFlowproperties: (...args: any[]) => mockCreateFlowproperties(...args),
  createFlowpropertiesVersion: (...args: any[]) => mockCreateFlowpropertiesVersion(...args),
  getFlowpropertyDetail: (...args: any[]) => mockGetFlowpropertyDetail(...args),
}));

jest.mock('@/services/flowproperties/util', () => ({
  __esModule: true,
  genFlowpropertyFromData: (...args: any[]) => mockGenFlowpropertyFromData(...args),
}));

jest.mock('@/services/general/util', () => ({
  __esModule: true,
  formatDateTime: jest.fn(() => '2024-01-01T00:00:00Z'),
  getImportedId: (...args: any[]) => mockGetImportedId(...args),
  isSupabaseDuplicateKeyError: (...args: any[]) => mockIsSupabaseDuplicateKeyError(...args),
}));

describe('FlowpropertiesCreate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetImportedId.mockReturnValue(undefined);
    mockIsSupabaseDuplicateKeyError.mockReturnValue(false);
    mockCreateFlowproperties.mockResolvedValue({ data: [{ id: 'fp-created', version: '1.0.0' }] });
    mockCreateFlowpropertiesVersion.mockResolvedValue({
      data: [{ id: 'fp-created', version: '1.0.0' }],
    });
  });

  it('reports form validation failures and scrolls to the invalid field', async () => {
    mockFeedbackForm = undefined;
    renderWithProviders(
      <FlowpropertiesCreate lang='en' actionRef={{ current: { reload: jest.fn() } }} />,
    );
    fireFeedback.click(screen.getByRole('button', { name: /create/i }));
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
      expect(mockCreateFlowproperties).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([new Error('  Save interrupted  '), {}])(
    'handles unexpected save errors and releases loading: %j',
    async (error) => {
      mockCreateFlowproperties.mockRejectedValueOnce(error);
      mockFeedbackForm = undefined;
      renderWithProviders(
        <FlowpropertiesCreate lang='en' actionRef={{ current: { reload: jest.fn() } }} />,
      );
      fireFeedback.click(screen.getByRole('button', { name: /create/i }));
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
      expect(mockCreateFlowproperties).toHaveBeenCalledTimes(1);
    },
  );

  it('creates a flow property and reloads table on success', async () => {
    const actionRef: any = { current: { reload: jest.fn() } };

    await act(async () => {
      renderWithProviders(
        <FlowpropertiesCreate actionRef={actionRef} lang='en' onClose={jest.fn()} />,
      );
    });

    await userEvent.click(screen.getByRole('button', { name: /create/i }));

    const nameInput = await screen.findByLabelText(/flow property name/i);
    await userEvent.type(nameInput, 'GWP');

    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(mockCreateFlowproperties).toHaveBeenCalledWith(
        'generated-flowproperty-id',
        expect.objectContaining({
          flowPropertiesInformation: expect.any(Object),
        }),
      ),
    );

    const { message } = jest.requireMock('antd');
    expect(message.success).toHaveBeenCalledWith('Created successfully!');
    expect(actionRef.current.reload).toHaveBeenCalledWith(true);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('loads the existing flow property when creating a new version and reuses the original id', async () => {
    const actionRef: any = { current: { reload: jest.fn() } };

    await act(async () => {
      renderWithProviders(
        <FlowpropertiesCreate
          actionRef={actionRef}
          lang='en'
          actionType='createVersion'
          id='fp-1'
          version='1.0.0'
          newVersion='02.00.000'
        />,
      );
    });

    await userEvent.click(screen.getByRole('button', { name: /create/i }));

    await waitFor(() => expect(mockGetFlowpropertyDetail).toHaveBeenCalledWith('fp-1', '1.0.0'));

    const nameInput = await screen.findByLabelText(/flow property name/i);
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, 'Versioned flow property');

    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(mockCreateFlowpropertiesVersion).toHaveBeenCalledWith(
        'fp-1',
        '1.0.0',
        expect.objectContaining({
          flowPropertiesInformation: expect.any(Object),
        }),
      ),
    );
  });

  it('falls back to empty create-version identifiers when runtime props are missing', async () => {
    const actionRef: any = { current: { reload: jest.fn() } };

    await act(async () => {
      renderWithProviders(
        <FlowpropertiesCreate
          actionRef={actionRef}
          lang='en'
          actionType='createVersion'
          {...({ id: undefined, version: undefined } as any)}
        />,
      );
    });

    await userEvent.click(screen.getByRole('button', { name: /create/i }));
    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(mockCreateFlowpropertiesVersion).toHaveBeenCalledWith('', '', expect.any(Object)),
    );
  });

  it('opens automatically for imported data and reuses the imported uuid on submit', async () => {
    const actionRef: any = { current: { reload: jest.fn() } };
    mockGetImportedId.mockReturnValue('123e4567-e89b-12d3-a456-426614174000');

    await act(async () => {
      renderWithProviders(
        <FlowpropertiesCreate
          actionRef={actionRef}
          lang='en'
          importData={[
            {
              flowPropertyDataSet: {
                flowPropertiesInformation: {
                  dataSetInformation: {
                    'common:name': [{ '#text': 'Imported property', '@lang': 'en' }],
                  },
                },
              },
            },
          ]}
        />,
      );
    });

    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: /create flow property/i })).toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(mockCreateFlowproperties).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        expect.any(Object),
      ),
    );
  });

  it('shows the duplicate-id error when createFlowproperties returns a unique constraint error', async () => {
    const actionRef: any = { current: { reload: jest.fn() } };
    mockCreateFlowproperties.mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate key value violates unique constraint' },
    });
    mockIsSupabaseDuplicateKeyError.mockReturnValue(true);

    await act(async () => {
      renderWithProviders(
        <FlowpropertiesCreate actionRef={actionRef} lang='en' onClose={jest.fn()} />,
      );
    });

    await userEvent.click(screen.getByRole('button', { name: /create/i }));
    const nameInput = await screen.findByLabelText(/flow property name/i);
    await userEvent.type(nameInput, 'Duplicate property');
    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    const { message } = jest.requireMock('antd');
    await waitFor(() =>
      expect(message.error).toHaveBeenCalledWith(
        'Data with the same ID and version already exists.',
      ),
    );
    expect(actionRef.current.reload).not.toHaveBeenCalled();
  });

  it('shows the backend error message for non-duplicate create failures', async () => {
    const actionRef: any = { current: { reload: jest.fn() } };
    mockCreateFlowproperties.mockResolvedValue({
      data: null,
      error: { message: 'create failed' },
    });

    await act(async () => {
      renderWithProviders(
        <FlowpropertiesCreate actionRef={actionRef} lang='en' onClose={jest.fn()} />,
      );
    });

    await userEvent.click(screen.getByRole('button', { name: /create/i }));
    const nameInput = await screen.findByLabelText(/flow property name/i);
    await userEvent.type(nameInput, 'Broken property');
    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    const { message } = jest.requireMock('antd');
    await waitFor(() => expect(message.error).toHaveBeenCalledWith('create failed'));
    expect(actionRef.current.reload).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /create flow property/i })).toBeInTheDocument();
  });

  it('supports the copy path, sparse detail payloads, and close handlers', async () => {
    const actionRef: any = { current: { reload: jest.fn() } };
    mockGetFlowpropertyDetail.mockResolvedValueOnce({
      data: {},
      version: '1.0.0',
    });
    mockGenFlowpropertyFromData.mockImplementationOnce(() => ({
      flowPropertiesInformation: {
        dataSetInformation: {
          'common:name': [{ '#text': 'Copied property', '@lang': 'en' }],
        },
      },
    }));

    await act(async () => {
      renderWithProviders(
        <FlowpropertiesCreate
          actionRef={actionRef}
          lang='en'
          actionType='copy'
          id='fp-copy'
          version='1.0.0'
        />,
      );
    });

    await userEvent.click(screen.getByRole('button', { name: /copy/i }));
    await waitFor(() => expect(mockGetFlowpropertyDetail).toHaveBeenCalledWith('fp-copy', '1.0.0'));
    expect(screen.getByRole('dialog')).toHaveAttribute('data-has-container', 'true');
    expect(mockGenFlowpropertyFromData).toHaveBeenCalledWith({});
    await userEvent.click(screen.getByRole('button', { name: /sync-tab/i }));
    await userEvent.click(screen.getByRole('button', { name: /switch-tab/i }));
    await act(async () => {
      const form = screen.getByLabelText(/flow property name/i);
      expect(form).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /merge-empty/i }));
    await userEvent.click(screen.getByRole('button', { name: /sync-tab/i }));

    const headerCloseButton = screen
      .getAllByRole('button')
      .find((button) => button.textContent === 'close');
    expect(headerCloseButton).toBeTruthy();
    await userEvent.click(headerCloseButton!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: /copy/i }));
    await screen.findByRole('dialog');
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: /copy/i }));
    await screen.findByRole('dialog');
    const drawerCloseButton = screen
      .getAllByRole('button')
      .find((button) => button.textContent === 'Close');
    expect(drawerCloseButton).toBeTruthy();
    await userEvent.click(drawerCloseButton!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('falls back to empty tab state during manual sync and to a generic error message', async () => {
    const actionRef: any = { current: { reload: jest.fn() } };
    mockCreateFlowproperties.mockResolvedValueOnce({
      data: null,
      error: {},
    });

    await act(async () => {
      renderWithProviders(
        <FlowpropertiesCreate actionRef={actionRef} lang='en' onClose={jest.fn()} />,
      );
    });

    await userEvent.click(screen.getByRole('button', { name: /create/i }));
    await screen.findByRole('dialog');
    await userEvent.click(screen.getByRole('button', { name: /merge-empty/i }));
    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    const { message } = jest.requireMock('antd');
    await waitFor(() => expect(message.error).toHaveBeenCalledWith('Action failed'));
    expect(actionRef.current.reload).not.toHaveBeenCalled();
  });
});
