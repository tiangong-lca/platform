// @ts-nocheck
import { act as actFeedback, fireEvent as fireFeedback } from '@testing-library/react';
let mockFeedbackForm: any;
import UnitGroupCreate from '@/pages/Unitgroups/Components/create';
import UnitGroupDelete from '@/pages/Unitgroups/Components/delete';
import UnitCreate from '@/pages/Unitgroups/Components/Unit/create';
import UnitDelete from '@/pages/Unitgroups/Components/Unit/delete';
import UnitEdit from '@/pages/Unitgroups/Components/Unit/edit';
import ReferenceUnit from '@/pages/Unitgroups/Components/Unit/reference';
import userEvent from '@testing-library/user-event';
import { act, renderWithProviders, screen, waitFor, within } from '../../../helpers/testUtils';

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

jest.mock('umi', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  useIntl: () => mockIntl,
}));

jest.mock('uuid', () => ({
  __esModule: true,
  v4: jest.fn(() => 'generated-unit-group-id'),
}));

jest.mock('@ant-design/icons', () => ({
  __esModule: true,
  CloseOutlined: () => <span data-testid='icon-close' />,
  CopyOutlined: () => <span data-testid='icon-copy' />,
  DeleteOutlined: () => <span data-testid='icon-delete' />,
  FormOutlined: () => <span data-testid='icon-edit' />,
  PlusOutlined: () => <span data-testid='icon-plus' />,
}));

jest.mock('@/style/custom.less', () => ({}));

jest.mock('@/components/ToolBarButton', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ tooltip, onClick, icon }: any) => (
      <button type='button' onClick={onClick}>
        {icon}
        {toText(tooltip) || 'button'}
      </button>
    ),
  };
});

jest.mock('@/components/LangTextItem/form', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ label }: any) => (
      <div>
        <label>{toText(label)}</label>
        <textarea aria-label={`${toText(label)} text`} />
      </div>
    ),
  };
});

jest.mock('@/services/general/util', () => ({
  __esModule: true,
  formatDateTime: jest.fn(() => '2023-09-10T00:00:00Z'),
  getImportedId: jest.fn(() => undefined),
  isSupabaseDuplicateKeyError: jest.fn(() => false),
  getLangText: jest.fn((value: any) => {
    if (typeof value === 'string') return value;
    if (!value) return '';
    if (value.en) return value.en;
    return JSON.stringify(value);
  }),
}));

const mockCreateUnitGroup = jest.fn();
const mockCreateUnitGroupVersion = jest.fn();
const mockDeleteUnitGroup = jest.fn();
const mockGetUnitGroupDetail = jest.fn();
const mockGetReferenceUnit = jest.fn();
let lastUnitEditFormApi: any = null;

jest.mock('@/services/unitgroups/api', () => ({
  __esModule: true,
  createUnitGroup: (...args: any[]) => mockCreateUnitGroup(...args),
  createUnitGroupVersion: (...args: any[]) => mockCreateUnitGroupVersion(...args),
  deleteUnitGroup: (...args: any[]) => mockDeleteUnitGroup(...args),
  getUnitGroupDetail: (...args: any[]) => mockGetUnitGroupDetail(...args),
  getReferenceUnit: (...args: any[]) => mockGetReferenceUnit(...args),
  updateUnitGroup: jest.fn(),
}));

const mockGenUnitGroupFromData = jest.fn(() => ({
  unitGroupInformation: {},
  units: {
    unit: [
      {
        '@dataSetInternalID': '0',
        name: 'Existing unit',
        quantitativeReference: true,
        generalComment: { en: 'existing' },
        meanValue: '1',
      },
    ],
  },
}));

jest.mock('@/services/unitgroups/util', () => ({
  __esModule: true,
  genUnitGroupFromData: (...args: any[]) => mockGenUnitGroupFromData(...args),
  genUnitGroupJsonOrdered: jest.fn((id: string, data: any) => ({ id, data })),
}));

const mockGetReferenceProperty = jest.fn();
const mockGetReferenceUnitGroup = jest.fn();

jest.mock('@/services/flows/api', () => ({
  __esModule: true,
  getReferenceProperty: (...args: any[]) => mockGetReferenceProperty(...args),
}));

jest.mock('@/services/flowproperties/api', () => ({
  __esModule: true,
  getReferenceUnitGroup: (...args: any[]) => mockGetReferenceUnitGroup(...args),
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

  const Button = React.forwardRef((props: any, ref: any) => {
    const { children, onClick, disabled, icon, ...rest } = props ?? {};
    return (
      <button
        type='button'
        ref={ref}
        onClick={disabled ? undefined : onClick}
        disabled={disabled}
        {...rest}
      >
        {icon}
        {children}
      </button>
    );
  });
  Button.displayName = 'MockButton';

  const Input = React.forwardRef(
    ({ value = '', onChange, placeholder, type = 'text', ...rest }: any, ref: any) => {
      const [internalValue, setInternalValue] = React.useState(value ?? '');

      React.useEffect(() => {
        setInternalValue(value ?? '');
      }, [value]);

      return (
        <input
          ref={ref}
          type={type}
          value={internalValue}
          onChange={(event) => {
            setInternalValue(event.target.value);
            onChange?.(event);
          }}
          placeholder={placeholder}
          {...rest}
        />
      );
    },
  );
  Input.displayName = 'MockInput';

  const Switch = ({ checked = false, onChange, id }: any) => (
    <input
      id={id}
      type='checkbox'
      role='checkbox'
      aria-checked={checked}
      checked={checked}
      onChange={(event) => onChange?.(event.target.checked)}
    />
  );

  const Tooltip = ({ title, children }: any) => {
    const label = toText(title);
    if (React.isValidElement(children)) {
      return React.cloneElement(children, {
        'aria-label': children.props['aria-label'] ?? label,
        title: children.props.title ?? label,
      });
    }
    return (
      <span title={label} aria-label={label}>
        {children}
      </span>
    );
  };

  const Space = ({ children }: any) => <div>{children}</div>;

  const Drawer = ({ open, onClose, title, extra, footer, children, getContainer }: any) => {
    if (!open) return null;
    getContainer?.();
    return (
      <div role='dialog' aria-label={toText(title) || 'drawer'}>
        <div>{extra}</div>
        <div>{children}</div>
        <div>{footer}</div>
        <button type='button' onClick={onClose}>
          Close
        </button>
      </div>
    );
  };

  const Modal = ({ open, onOk, onCancel, title, children }: any) => {
    if (!open) return null;
    return (
      <div role='dialog' aria-label={toText(title) || 'modal'}>
        <div>{children}</div>
        <button type='button' onClick={onCancel}>
          Cancel
        </button>
        <button type='button' onClick={onOk}>
          Confirm
        </button>
      </div>
    );
  };

  const Card = ({ children, title }: any) => (
    <div>
      {title ? <div>{toText(title)}</div> : null}
      <div>{children}</div>
    </div>
  );

  const Spin = ({ spinning, children }: any) =>
    spinning ? <div data-testid='spin'>{children}</div> : <div>{children}</div>;

  const FormContext = React.createContext<any>(null);

  const normalizeName = (name: any) => (Array.isArray(name) ? name.join('.') : name);

  const setValueAtPath = (prev: any, name: string, value: any) => ({
    ...prev,
    [name]: value,
  });

  const getValueAtPath = (values: any, name: string) => values?.[name];

  const Form = React.forwardRef(({ children }: any, ref: any) => {
    const [values, setValues] = React.useState<any>({});

    const setFieldValue = React.useCallback((name: string, value: any) => {
      setValues((prev: any) => setValueAtPath(prev, name, value));
    }, []);

    const contextValue = React.useMemo(
      () => ({
        values,
        setFieldValue,
        getFieldValue: (name: string) => getValueAtPath(values, name),
      }),
      [values, setFieldValue],
    );

    React.useImperativeHandle(ref, () => ({
      validateFields: async () => values,
      resetFields: () => setValues({}),
      setFieldsValue: (fields: any) => {
        setValues((prev: any) => ({ ...prev, ...fields }));
      },
      getFieldsValue: () => ({ ...values }),
    }));

    return (
      <FormContext.Provider value={contextValue}>
        <form>{children}</form>
      </FormContext.Provider>
    );
  });
  Form.displayName = 'MockForm';

  const FormItem = ({ name, label, children, hidden }: any) => {
    const context = React.useContext(FormContext);
    const path = normalizeName(name);
    const value = context?.getFieldValue?.(path);
    const inputId = `${path}-input`;

    if (hidden) {
      return (
        <div style={{ display: 'none' }}>
          {React.cloneElement(children, {
            id: inputId,
            name: path,
            value,
            checked: typeof value === 'boolean' ? value : undefined,
            onChange: (event: any) => {
              const nextValue =
                typeof event === 'boolean'
                  ? event
                  : event?.target && Object.prototype.hasOwnProperty.call(event.target, 'value')
                    ? event.target.value
                    : event;
              context?.setFieldValue?.(path, nextValue);
              children.props.onChange?.(event);
            },
          })}
        </div>
      );
    }

    return (
      <div>
        {label ? <label htmlFor={inputId}>{toText(label)}</label> : null}
        {React.cloneElement(children, {
          id: inputId,
          name: path,
          value: value ?? '',
          checked: typeof value === 'boolean' ? value : undefined,
          onChange: (event: any) => {
            const nextValue =
              typeof event === 'boolean'
                ? event
                : event?.target && Object.prototype.hasOwnProperty.call(event.target, 'value')
                  ? event.target.value
                  : event;
            context?.setFieldValue?.(path, nextValue);
            children.props.onChange?.(event);
          },
        })}
      </div>
    );
  };

  Form.Item = FormItem;
  Form.useFormInstance = () => {
    const context = React.useContext(FormContext);
    return {
      getFieldValue: (name: any) => context?.getFieldValue?.(normalizeName(name)),
      setFieldValue: (name: any, value: any) =>
        context?.setFieldValue?.(normalizeName(name), value),
    };
  };

  return (() => {
    const antdModuleMock = {
      __esModule: true,
      Button,
      Card,
      ConfigProvider,
      Drawer,
      Form,
      Input,
      Modal,
      Space,
      Spin,
      Switch,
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
    initialValues,
    onFinish,
    onFinishFailed,
    onValuesChange,
    submitter,
    children,
  }: any) => {
    mockFeedbackForm = { onFinish, onFinishFailed, formRef };
    const normalizedInitialValues = React.useMemo(() => initialValues ?? {}, [initialValues]);
    const [values, setValues] = React.useState<any>(normalizedInitialValues);
    const errorMapRef = React.useRef<Map<string, string[]>>(new Map());
    const valuesRef = React.useRef<any>(normalizedInitialValues);
    const initialValuesRef = React.useRef<any>(normalizedInitialValues);
    const onFinishRef = React.useRef(onFinish);
    const onValuesChangeRef = React.useRef(onValuesChange);

    const serializeName = (name: any) =>
      Array.isArray(name) ? name.map(String).join('.') : String(name ?? '');

    const updateValues = React.useCallback((updater: (prev: any) => any) => {
      setValues((prev: any) => {
        const next = updater(prev);
        valuesRef.current = next;
        onValuesChangeRef.current?.({}, next);
        return next;
      });
    }, []);

    const setFieldValue = React.useCallback(
      (path: any[], value: any) => {
        updateValues((prev: any) => setNestedValue(prev, path, value));
      },
      [updateValues],
    );

    React.useEffect(() => {
      initialValuesRef.current = normalizedInitialValues;
      valuesRef.current = normalizedInitialValues;
      setValues(normalizedInitialValues);
    }, [normalizedInitialValues]);

    React.useEffect(() => {
      valuesRef.current = values;
    }, [values]);

    React.useEffect(() => {
      onFinishRef.current = onFinish;
    }, [onFinish]);

    React.useEffect(() => {
      onValuesChangeRef.current = onValuesChange;
    }, [onValuesChange]);

    const getFieldErrorMockRef = React.useRef(
      jest.fn((name: any) => errorMapRef.current.get(serializeName(name)) ?? []),
    );
    const setFieldsMockRef = React.useRef(
      jest.fn((fields: Array<{ errors?: string[]; name: Array<string | number> }>) => {
        fields.forEach((field) => {
          errorMapRef.current.set(serializeName(field.name), [...(field.errors ?? [])]);
        });
      }),
    );
    const scrollToFieldMockRef = React.useRef(jest.fn());
    const formApiRef = React.useRef<any>(undefined);

    if (!formApiRef.current) {
      formApiRef.current = {
        submit: async () => {
          await onFinishRef.current?.();
          return true;
        },
        setFieldsValue: (next: any) => {
          if (next === undefined) {
            onValuesChangeRef.current?.({}, undefined);
            return;
          }
          setValues((prev: any) => {
            const merged = { ...prev, ...next };
            valuesRef.current = merged;
            return merged;
          });
        },
        resetFields: () => {
          const nextInitialValues = initialValuesRef.current ?? {};
          valuesRef.current = nextInitialValues;
          setValues(nextInitialValues);
        },
        getFieldsValue: () => ({ ...valuesRef.current }),
        getFieldError: getFieldErrorMockRef.current,
        setFields: setFieldsMockRef.current,
        setFieldValue,
        scrollToField: scrollToFieldMockRef.current,
      };
    }

    React.useEffect(() => {
      if (!formRef) return;
      formRef.current = formApiRef.current;
      lastUnitEditFormApi = formApiRef.current;
    }, [formRef]);

    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void onFinish?.();
        }}
      >
        {typeof children === 'function' ? children(values) : children}
        {submitter?.render?.()}
      </form>
    );
  };

  return {
    __esModule: true,
    ProForm,
    ActionType: {},
  };
});

jest.mock('@/pages/Unitgroups/Components/form', () => {
  const React = require('react');

  const UnitGroupForm = ({
    formRef,
    onData,
    onUnitData,
    onUnitDataCreate,
    onTabChange,
    unitDataSource = [],
  }: any) => {
    const [name, setName] = React.useState('');

    const handleName = (value: string) => {
      setName(value);
      formRef?.current?.setFieldValue?.(['unitGroupName'], value);
      onData?.();
    };

    return (
      <div>
        <label htmlFor='unit-group-name-input'>Unit group name</label>
        <input
          id='unit-group-name-input'
          value={name}
          onChange={(event) => handleName(event.target.value)}
        />
        <button
          type='button'
          onClick={() =>
            onUnitDataCreate?.({
              name: `Unit ${unitDataSource.length + 1}`,
              meanValue: '1',
              quantitativeReference: unitDataSource.length === 0,
            })
          }
        >
          Add Unit
        </button>
        <button
          type='button'
          onClick={() =>
            onUnitData?.([
              {
                '@dataSetInternalID': '0',
                name: 'Replaced Unit',
                meanValue: '2',
                quantitativeReference: true,
              },
            ])
          }
        >
          Replace Units
        </button>
        <button type='button' onClick={() => onTabChange?.('administrativeInformation')}>
          Go Admin Tab
        </button>
        <div>Units: {unitDataSource.length}</div>
      </div>
    );
  };

  return {
    __esModule: true,
    UnitGroupForm,
  };
});

const { message } = jest.requireMock('antd');
const {
  getImportedId: mockGetImportedId,
  isSupabaseDuplicateKeyError: mockIsSupabaseDuplicateKeyError,
} = jest.requireMock('@/services/general/util');

describe('Unitgroups unit components', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    lastUnitEditFormApi = null;
    mockCreateUnitGroup.mockResolvedValue({
      data: [{ id: 'generated-unit-group-id', version: '1.0' }],
      error: null,
    });
    mockCreateUnitGroupVersion.mockResolvedValue({
      data: [{ id: 'generated-unit-group-id', version: '1.0' }],
      error: null,
    });
    mockDeleteUnitGroup.mockResolvedValue({
      status: 204,
      error: null,
    });
    mockGetUnitGroupDetail.mockResolvedValue({
      data: {
        json: {
          unitGroupDataSet: {},
        },
      },
    });
    mockGenUnitGroupFromData.mockReturnValue({
      unitGroupInformation: {},
      units: {
        unit: [
          {
            '@dataSetInternalID': '0',
            name: 'Existing unit',
            quantitativeReference: true,
            meanValue: '1',
            generalComment: { en: 'existing' },
          },
        ],
      },
    });
    mockGetReferenceProperty.mockResolvedValue({
      data: { refFlowPropertytId: 'flow-prop-id', version: '1.0' },
    });
    mockGetReferenceUnitGroup.mockResolvedValue({
      data: { refUnitGroupId: 'ref-ug-id', version: '1.0' },
    });
    mockGetReferenceUnit.mockResolvedValue({
      data: {
        refUnitName: 'kg',
        name: { en: 'Kilogram' },
        refUnitGeneralComment: { en: 'Mass unit' },
      },
    });
    mockGetImportedId.mockReturnValue(undefined);
    mockIsSupabaseDuplicateKeyError.mockReturnValue(false);
  });

  it('reports form validation failures and scrolls to the invalid field', async () => {
    mockFeedbackForm = undefined;
    renderWithProviders(
      <UnitGroupCreate lang='en' actionRef={{ current: { reload: jest.fn() } }} />,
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
      expect(mockCreateUnitGroup).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([new Error('  Save interrupted  '), {}])(
    'handles unexpected save errors and releases loading: %j',
    async (error) => {
      mockCreateUnitGroup.mockRejectedValueOnce(error);
      mockFeedbackForm = undefined;
      renderWithProviders(
        <UnitGroupCreate lang='en' actionRef={{ current: { reload: jest.fn() } }} />,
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
      expect(mockCreateUnitGroup).toHaveBeenCalledTimes(1);
    },
  );

  it('creates a unit group and reloads table', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    renderWithProviders(<UnitGroupCreate lang='en' actionRef={actionRef} />);

    await user.click(screen.getByRole('button', { name: /create/i }));

    const drawer = await screen.findByRole('dialog', { name: /create/i });
    const nameInput = within(drawer).getByLabelText('Unit group name');
    await user.type(nameInput, 'Electric energy');

    await user.click(within(drawer).getByRole('button', { name: 'Add Unit' }));
    await user.click(within(drawer).getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(mockCreateUnitGroup).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateUnitGroup).toHaveBeenCalledWith(
      'generated-unit-group-id',
      expect.objectContaining({
        unitGroupName: 'Electric energy',
        units: expect.objectContaining({
          unit: expect.arrayContaining([
            expect.objectContaining({
              name: 'Unit 1',
              quantitativeReference: true,
            }),
          ]),
        }),
      }),
    );

    expect(message.success).toHaveBeenCalledWith('Created successfully!');
    expect(actionRef.current.reload).toHaveBeenCalledWith(true);
  });

  it('reuses the original id for createVersion and updates the dataset version', async () => {
    const user = userEvent.setup();

    mockGenUnitGroupFromData.mockReturnValue({
      unitGroupInformation: {},
      administrativeInformation: {
        publicationAndOwnership: {
          'common:dataSetVersion': '01.00.000',
        },
      },
      units: {
        unit: [
          {
            '@dataSetInternalID': '0',
            name: 'Existing unit',
            quantitativeReference: true,
            meanValue: '1',
          },
        ],
      },
    });

    renderWithProviders(
      <UnitGroupCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        actionType='createVersion'
        id='unit-group-1'
        version='1.0.0'
        newVersion='02.00.000'
      />,
    );

    await user.click(screen.getByRole('button', { name: /create/i }));

    const drawer = await screen.findByRole('dialog', { name: /create/i });
    await waitFor(() =>
      expect(mockGetUnitGroupDetail).toHaveBeenCalledWith('unit-group-1', '1.0.0'),
    );

    await user.click(within(drawer).getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(mockCreateUnitGroupVersion).toHaveBeenCalledWith(
        'unit-group-1',
        '1.0.0',
        expect.objectContaining({
          administrativeInformation: expect.objectContaining({
            publicationAndOwnership: expect.objectContaining({
              'common:dataSetVersion': '02.00.000',
            }),
          }),
        }),
      ),
    );
  });

  it('auto-opens imported data and uses the imported id when saving', async () => {
    const user = userEvent.setup();

    mockGetImportedId.mockReturnValue('imported-unit-group-id');
    mockGenUnitGroupFromData.mockReturnValue({
      unitGroupInformation: {},
      units: {
        unit: [
          {
            '@dataSetInternalID': '0',
            name: 'Imported unit',
            quantitativeReference: true,
            meanValue: '1',
          },
        ],
      },
    });

    renderWithProviders(
      <UnitGroupCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        importData={[{ unitGroupDataSet: {} }] as any}
      />,
    );

    const drawer = await screen.findByRole('dialog', { name: /create/i });
    expect(within(drawer).getByText('Units: 1')).toBeInTheDocument();

    await user.click(within(drawer).getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(mockCreateUnitGroup).toHaveBeenCalledWith(
        'imported-unit-group-id',
        expect.objectContaining({
          units: expect.objectContaining({
            unit: expect.arrayContaining([expect.objectContaining({ name: 'Imported unit' })]),
          }),
        }),
      ),
    );
  });

  it('shows the duplicate-id error and does not reload on create failure', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    mockCreateUnitGroup.mockResolvedValue({
      data: null,
      error: { message: 'duplicate' },
    });
    mockIsSupabaseDuplicateKeyError.mockReturnValue(true);

    renderWithProviders(<UnitGroupCreate lang='en' actionRef={actionRef} />);

    await user.click(screen.getByRole('button', { name: /create/i }));

    const drawer = await screen.findByRole('dialog', { name: /create/i });
    await user.click(within(drawer).getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(message.error).toHaveBeenCalledWith(
        'Data with the same ID and version already exists.',
      ),
    );
    expect(actionRef.current.reload).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /create/i })).toBeInTheDocument();
  });

  it('shows the backend error and keeps the drawer open on generic create failure', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    mockCreateUnitGroup.mockResolvedValue({
      data: null,
      error: { message: 'Create unit group failed' },
    });
    mockIsSupabaseDuplicateKeyError.mockReturnValue(false);

    renderWithProviders(<UnitGroupCreate lang='en' actionRef={actionRef} />);

    await user.click(screen.getByRole('button', { name: /create/i }));

    const drawer = await screen.findByRole('dialog', { name: /create/i });
    await user.click(within(drawer).getByRole('button', { name: /save/i }));

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('Create unit group failed'));
    expect(actionRef.current.reload).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /create/i })).toBeInTheDocument();
  });

  it('falls back to a generic error when unit group creation fails without a backend message', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    mockCreateUnitGroup.mockResolvedValue({
      data: null,
      error: {},
    });
    mockIsSupabaseDuplicateKeyError.mockReturnValue(false);

    renderWithProviders(<UnitGroupCreate lang='en' actionRef={actionRef} />);

    await user.click(screen.getByRole('button', { name: /create/i }));

    const drawer = await screen.findByRole('dialog', { name: /create/i });
    await user.click(within(drawer).getByRole('button', { name: /save/i }));

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('Action failed'));
    expect(actionRef.current.reload).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /create/i })).toBeInTheDocument();
  });

  it('opens copy mode, falls back to promise scheduling, and saves with a generated id', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };
    const originalQueueMicrotask = globalThis.queueMicrotask;

    globalThis.queueMicrotask = undefined as any;

    try {
      renderWithProviders(
        <UnitGroupCreate
          lang='en'
          actionRef={actionRef}
          actionType='copy'
          id='unit-group-copy'
          version='1.0.0'
        />,
      );

      await user.click(screen.getByRole('button', { name: /copy/i }));

      const drawer = await screen.findByRole('dialog', { name: /copy unit group/i });
      await waitFor(() =>
        expect(mockGetUnitGroupDetail).toHaveBeenCalledWith('unit-group-copy', '1.0.0'),
      );

      const nameInput = within(drawer).getByLabelText('Unit group name');
      await user.clear(nameInput);
      await user.type(nameInput, 'Copied unit group');

      await user.click(within(drawer).getByRole('button', { name: /save/i }));

      await waitFor(() =>
        expect(mockCreateUnitGroup).toHaveBeenCalledWith(
          'generated-unit-group-id',
          expect.objectContaining({
            unitGroupName: 'Copied unit group',
          }),
        ),
      );
      expect(actionRef.current.reload).toHaveBeenCalledWith(true);
    } finally {
      globalThis.queueMicrotask = originalQueueMicrotask;
    }
  });

  it('falls back to empty detail payloads in copy mode', async () => {
    const user = userEvent.setup();

    mockGetUnitGroupDetail.mockResolvedValue({
      data: {
        json: {},
      },
    });
    mockGenUnitGroupFromData.mockReturnValue({});

    renderWithProviders(
      <UnitGroupCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        actionType='copy'
        id='unit-group-copy'
        version='1.0.0'
      />,
    );

    await user.click(screen.getByRole('button', { name: /copy/i }));

    const drawer = await screen.findByRole('dialog', { name: /copy unit group/i });
    await waitFor(() =>
      expect(mockGetUnitGroupDetail).toHaveBeenCalledWith('unit-group-copy', '1.0.0'),
    );
    expect(within(drawer).getByText('Units: 0')).toBeInTheDocument();
  });

  it('falls back to empty imported unit-group payloads', async () => {
    mockGenUnitGroupFromData.mockReturnValue({});

    renderWithProviders(
      <UnitGroupCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        importData={[{}] as any}
      />,
    );

    const drawer = await screen.findByRole('dialog', { name: /create/i });
    expect(within(drawer).getByText('Units: 0')).toBeInTheDocument();
  });

  it('skips detail loading when createVersion props are missing at runtime and falls back to empty identifiers', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <UnitGroupCreate
        lang='en'
        actionRef={{ current: { reload: jest.fn() } } as any}
        actionType='createVersion'
        version={undefined as any}
        {...({ id: undefined } as any)}
      />,
    );

    await user.click(screen.getByRole('button', { name: /create/i }));

    const drawer = await screen.findByRole('dialog', { name: /create/i });
    await waitFor(() => expect(mockGetUnitGroupDetail).not.toHaveBeenCalled());

    await user.click(within(drawer).getByRole('button', { name: /save/i }));

    await waitFor(() => expect(mockCreateUnitGroupVersion).toHaveBeenCalled());
    expect(mockCreateUnitGroupVersion).toHaveBeenCalledWith('', '', expect.any(Object));
  });

  it('closes unit group creation without saving when cancelled', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    renderWithProviders(<UnitGroupCreate lang='en' actionRef={actionRef} />);

    await user.click(screen.getByRole('button', { name: /create/i }));

    const drawer = await screen.findByRole('dialog', { name: /create/i });
    await user.click(within(drawer).getByRole('button', { name: /cancel/i }));

    expect(screen.queryByRole('dialog', { name: /create/i })).not.toBeInTheDocument();
    expect(mockCreateUnitGroup).not.toHaveBeenCalled();
    expect(actionRef.current.reload).not.toHaveBeenCalled();
  });

  it('supports unit replacement, tab changes, and both non-footer close paths', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    renderWithProviders(<UnitGroupCreate lang='en' actionRef={actionRef} />);

    await user.click(screen.getByRole('button', { name: /create/i }));

    let drawer = await screen.findByRole('dialog', { name: /create/i });
    await user.click(within(drawer).getByRole('button', { name: 'Replace Units' }));
    await user.click(within(drawer).getByRole('button', { name: 'Go Admin Tab' }));
    expect(within(drawer).getByText('Units: 1')).toBeInTheDocument();

    await user.click(within(drawer).getByTestId('icon-close'));
    expect(screen.queryByRole('dialog', { name: /create/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /create/i }));
    drawer = await screen.findByRole('dialog', { name: /create/i });
    await user.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: /create/i })).not.toBeInTheDocument();
  });

  it('deletes a unit group successfully and reloads the parent table', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };
    const setViewDrawerVisible = jest.fn();

    renderWithProviders(
      <UnitGroupDelete
        id='unit-group-1'
        version='1.0.0'
        buttonType='icon'
        actionRef={actionRef}
        setViewDrawerVisible={setViewDrawerVisible}
      />,
    );

    await user.click(screen.getByRole('button', { name: /delete/i }));

    const modal = await screen.findByRole('dialog', { name: /delete/i });
    await user.click(within(modal).getByRole('button', { name: /confirm/i }));

    await waitFor(() => expect(mockDeleteUnitGroup).toHaveBeenCalledWith('unit-group-1', '1.0.0'));
    expect(message.success).toHaveBeenCalledWith('Selected record has been deleted.');
    expect(setViewDrawerVisible).toHaveBeenCalledWith(false);
    expect(actionRef.current.reload).toHaveBeenCalledTimes(1);
  });

  it('shows backend feedback when unit group deletion fails and does not reload', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };
    const setViewDrawerVisible = jest.fn();

    mockDeleteUnitGroup.mockResolvedValueOnce({
      status: 400,
      error: { message: 'Cannot delete unit group' },
    });

    renderWithProviders(
      <UnitGroupDelete
        id='unit-group-1'
        version='1.0.0'
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={setViewDrawerVisible}
      />,
    );

    await user.click(screen.getByRole('button', { name: /delete/i }));

    const modal = await screen.findByRole('dialog', { name: /delete/i });
    await user.click(within(modal).getByRole('button', { name: /confirm/i }));

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('Cannot delete unit group'));
    expect(setViewDrawerVisible).not.toHaveBeenCalled();
    expect(actionRef.current.reload).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /delete/i })).toBeInTheDocument();
  });

  it('falls back to a generic error when unit group deletion fails without a backend message', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };
    const setViewDrawerVisible = jest.fn();

    mockDeleteUnitGroup.mockResolvedValueOnce({
      status: 400,
      error: {},
    });

    renderWithProviders(
      <UnitGroupDelete
        id='unit-group-1'
        version='1.0.0'
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={setViewDrawerVisible}
      />,
    );

    await user.click(screen.getByRole('button', { name: /delete/i }));

    const modal = await screen.findByRole('dialog', { name: /delete/i });
    await user.click(within(modal).getByRole('button', { name: /confirm/i }));

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('Error'));
    expect(setViewDrawerVisible).not.toHaveBeenCalled();
    expect(actionRef.current.reload).not.toHaveBeenCalled();
  });

  it('cancels unit group deletion without calling the api', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };

    renderWithProviders(
      <UnitGroupDelete
        id='unit-group-1'
        version='1.0.0'
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={jest.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /delete/i }));

    const modal = await screen.findByRole('dialog', { name: /delete/i });
    await user.click(within(modal).getByRole('button', { name: /cancel/i }));

    expect(mockDeleteUnitGroup).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('collects unit data during creation', async () => {
    const user = userEvent.setup();
    const onData = jest.fn();

    renderWithProviders(<UnitCreate onData={onData} />);

    await user.click(screen.getByRole('button', { name: /create/i }));

    const drawer = await screen.findByRole('dialog', { name: /create unit/i });

    await act(async () => {
      lastUnitEditFormApi.setFieldValue(['name'], 'Kilogram');
      lastUnitEditFormApi.setFieldValue(['meanValue'], '1.00');
      lastUnitEditFormApi.setFieldValue(['quantitativeReference'], true);
    });

    await user.click(within(drawer).getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(onData).toHaveBeenCalledTimes(1);
    });
    expect(onData).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Kilogram',
        meanValue: '1.00',
        quantitativeReference: true,
      }),
    );

    expect(screen.queryByRole('dialog', { name: /create unit/i })).not.toBeInTheDocument();
  });

  it('resets unit creation state when closed and reopened', async () => {
    const user = userEvent.setup();
    const onData = jest.fn();

    renderWithProviders(<UnitCreate onData={onData} />);

    await user.click(screen.getByRole('button', { name: /create/i }));

    let drawer = await screen.findByRole('dialog', { name: /create unit/i });
    await user.type(within(drawer).getByLabelText('Name of unit'), 'Temporary unit');
    await user.type(within(drawer).getByLabelText('Mean value (of unit)'), '99');

    await user.click(within(drawer).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog', { name: /create unit/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /create/i }));

    drawer = await screen.findByRole('dialog', { name: /create unit/i });
    expect((within(drawer).getByLabelText('Name of unit') as HTMLInputElement).value).toBe('');
    expect((within(drawer).getByLabelText('Mean value (of unit)') as HTMLInputElement).value).toBe(
      '',
    );

    const headerCloseButton = within(drawer).getByTestId('icon-close').closest('button');
    expect(headerCloseButton).not.toBeNull();
    await user.click(headerCloseButton!);
    expect(screen.queryByRole('dialog', { name: /create unit/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /create/i }));
    drawer = await screen.findByRole('dialog', { name: /create unit/i });
    await user.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(onData).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /create unit/i })).not.toBeInTheDocument();
  });

  it('edits an existing unit and reloads', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };
    const onData = jest.fn();
    const setViewDrawerVisible = jest.fn();

    const units = [
      {
        '@dataSetInternalID': '0',
        name: 'Kilogram',
        meanValue: '1',
        quantitativeReference: true,
        generalComment: { en: 'Mass' },
      },
      {
        '@dataSetInternalID': '1',
        name: 'Gram',
        meanValue: '0.001',
        quantitativeReference: false,
        generalComment: { en: 'Mass small' },
      },
    ];

    renderWithProviders(
      <UnitEdit
        id='0'
        data={units}
        buttonType='icon'
        actionRef={actionRef}
        setViewDrawerVisible={setViewDrawerVisible}
        onData={onData}
      />,
    );

    await user.click(screen.getByRole('button', { name: /edit/i }));

    const drawer = await screen.findByRole('dialog', { name: /edit unit/i });

    const nameInput = within(drawer).getByLabelText('Name of unit');
    await user.clear(nameInput);
    await user.type(nameInput, 'Kilogram updated');

    const referenceSwitch = within(drawer).getByRole('checkbox', {
      name: /quantitative reference/i,
    });
    await user.click(referenceSwitch);

    await user.click(within(drawer).getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(onData).toHaveBeenCalledTimes(1);
    });

    const updatedUnits = onData.mock.calls[0][0];
    expect(Array.isArray(updatedUnits)).toBe(true);
    expect(updatedUnits).toHaveLength(units.length);
    expect(updatedUnits).not.toBe(units);
    expect(actionRef.current.reload).toHaveBeenCalledTimes(1);
  });

  it('supports text-button unit edit and closes without saving', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };
    const onData = jest.fn();

    renderWithProviders(
      <UnitEdit
        id='0'
        data={[
          {
            '@dataSetInternalID': '0',
            name: 'Kilogram',
            meanValue: '1',
            quantitativeReference: true,
          },
        ]}
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={jest.fn()}
        onData={onData}
      />,
    );

    await user.click(screen.getByRole('button', { name: /edit/i }));

    let drawer = await screen.findByRole('dialog', { name: /edit unit/i });
    await user.click(within(drawer).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog', { name: /edit unit/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /edit/i }));
    drawer = await screen.findByRole('dialog', { name: /edit unit/i });
    await user.click(within(drawer).getAllByRole('button')[0]);
    expect(screen.queryByRole('dialog', { name: /edit unit/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /edit/i }));
    drawer = await screen.findByRole('dialog', { name: /edit unit/i });
    await user.click(within(drawer).getByRole('button', { name: 'Close' }));

    expect(onData).not.toHaveBeenCalled();
    expect(actionRef.current.reload).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /edit unit/i })).not.toBeInTheDocument();
  });

  it('falls back to an empty object when unit-edit form updates resolve to undefined', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };
    const onData = jest.fn();

    renderWithProviders(
      <UnitEdit
        id='0'
        data={[
          {
            '@dataSetInternalID': '0',
            name: 'Kilogram',
            meanValue: '1',
            quantitativeReference: true,
          },
        ]}
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={jest.fn()}
        onData={onData}
      />,
    );

    await user.click(screen.getByRole('button', { name: /edit/i }));
    await waitFor(() => expect(lastUnitEditFormApi).not.toBeNull());

    await act(async () => {
      lastUnitEditFormApi.setFieldsValue(undefined);
    });

    await user.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => expect(onData).toHaveBeenCalledWith([{}]));
    expect(actionRef.current.reload).toHaveBeenCalledTimes(1);
  });

  it('opens unit edit safely when the backing unit data is missing', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <UnitEdit
        id='missing'
        data={undefined as any}
        buttonType='text'
        actionRef={{ current: { reload: jest.fn() } } as any}
        setViewDrawerVisible={jest.fn()}
        onData={jest.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /edit/i }));
    const drawer = await screen.findByRole('dialog', { name: /edit unit/i });
    await user.click(within(drawer).getByRole('button', { name: /cancel/i }));

    expect(screen.queryByRole('dialog', { name: /edit unit/i })).not.toBeInTheDocument();
  });

  it('auto-opens unit edit, applies sdk highlights, dedupes repeated messages, and scrolls to the field', async () => {
    jest.useFakeTimers();
    const actionRef = { current: { reload: jest.fn() } };
    const sdkHighlights = [
      {
        fieldPath: 'unit[#0].name',
        key: 'unit-highlight-1',
        reasonMessage: 'Validation failed',
        suggestedFix: 'Fix the unit name.',
        tabName: 'units',
        validationCode: 'custom',
      },
      {
        fieldPath: 'unit[#0].name',
        key: 'unit-highlight-2',
        reasonMessage: 'Validation failed',
        suggestedFix: 'Fix the unit name.',
        tabName: 'units',
        validationCode: 'custom',
      },
      {
        fieldPath: 'unit[#0].name',
        key: 'unit-highlight-3',
        reasonMessage: 'Validation failed',
        suggestedFix: 'Use a longer unit name.',
        tabName: 'units',
        validationCode: 'string_too_short',
      },
    ];

    const { rerender } = renderWithProviders(
      <UnitEdit
        id='0'
        data={[
          {
            '@dataSetInternalID': '0',
            name: 'Kilogram',
            meanValue: '1',
            quantitativeReference: true,
          },
        ]}
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={jest.fn()}
        onData={jest.fn()}
        autoOpen
        sdkHighlights={sdkHighlights as any}
      />,
    );

    await screen.findByRole('dialog', { name: /edit unit/i });
    rerender(
      <UnitEdit
        id='0'
        data={[
          {
            '@dataSetInternalID': '0',
            name: 'Kilogram',
            meanValue: '1',
            quantitativeReference: true,
          },
        ]}
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={jest.fn()}
        onData={jest.fn()}
        autoOpen
        sdkHighlights={[...sdkHighlights] as any}
      />,
    );
    await waitFor(() =>
      expect(lastUnitEditFormApi.setFields).toHaveBeenCalledWith([
        {
          errors: ['Check and fix this field'],
          name: ['name'],
        },
      ]),
    );

    act(() => {
      jest.runAllTimers();
    });

    expect(lastUnitEditFormApi.scrollToField).toHaveBeenCalledWith(['name'], { focus: true });

    lastUnitEditFormApi.setFields.mockClear();
    rerender(
      <UnitEdit
        id='0'
        data={[
          {
            '@dataSetInternalID': '0',
            name: 'Kilogram',
            meanValue: '1',
            quantitativeReference: true,
          },
        ]}
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={jest.fn()}
        onData={jest.fn()}
        autoOpen
        sdkHighlights={[...sdkHighlights] as any}
      />,
    );

    expect(lastUnitEditFormApi.setFields).not.toHaveBeenCalled();

    jest.useRealTimers();
  });

  it('keeps existing local errors when a required sdk highlight targets the same unit field', async () => {
    const actionRef = { current: { reload: jest.fn() } };
    const { rerender } = renderWithProviders(
      <UnitEdit
        id='0'
        data={[
          {
            '@dataSetInternalID': '0',
            name: 'Kilogram',
            meanValue: '1',
            quantitativeReference: true,
          },
        ]}
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={jest.fn()}
        onData={jest.fn()}
        autoOpen
      />,
    );

    await screen.findByRole('dialog', { name: /edit unit/i });

    lastUnitEditFormApi.setFields([
      {
        errors: ['Local unit-name error'],
        name: ['name'],
      },
    ]);
    lastUnitEditFormApi.setFields.mockClear();

    rerender(
      <UnitEdit
        id='0'
        data={[
          {
            '@dataSetInternalID': '0',
            name: 'Kilogram',
            meanValue: '1',
            quantitativeReference: true,
          },
        ]}
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={jest.fn()}
        onData={jest.fn()}
        autoOpen
        sdkHighlights={
          [
            {
              fieldPath: 'unit[#0].name',
              key: 'unit-required-highlight',
              reasonMessage: 'Validation failed',
              suggestedFix: 'Fill in the required value for this field.',
              tabName: 'units',
              validationCode: 'required_missing',
            },
          ] as any
        }
      />,
    );

    expect(lastUnitEditFormApi.setFields).not.toHaveBeenCalled();
    expect(lastUnitEditFormApi.getFieldError(['name'])).toEqual(['Local unit-name error']);
  });

  it('deletes a unit and reindexes remaining entries', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };
    const setViewDrawerVisible = jest.fn();
    const onData = jest.fn();

    const units = [
      {
        '@dataSetInternalID': '0',
        name: 'Kilogram',
        meanValue: '1',
        quantitativeReference: true,
      },
      {
        '@dataSetInternalID': '1',
        name: 'Gram',
        meanValue: '0.001',
        quantitativeReference: false,
      },
    ];

    renderWithProviders(
      <UnitDelete
        id='0'
        data={units}
        buttonType='icon'
        actionRef={actionRef}
        setViewDrawerVisible={setViewDrawerVisible}
        onData={onData}
      />,
    );

    const deleteWrapper = screen.getByLabelText(/delete/i);
    await user.click(within(deleteWrapper).getByRole('button'));

    const modal = await screen.findByRole('dialog', { name: /delete/i });

    await user.click(within(modal).getByRole('button', { name: /confirm/i }));

    await waitFor(() => {
      expect(onData).toHaveBeenCalledTimes(1);
    });

    const updatedUnits = onData.mock.calls[0][0];
    expect(updatedUnits).toEqual([
      expect.objectContaining({
        '@dataSetInternalID': '0',
        name: 'Gram',
      }),
    ]);
    expect(message.success).toHaveBeenCalledWith('Selected record has been deleted.');
    expect(actionRef.current.reload).toHaveBeenCalledTimes(1);
  });

  it('supports text-button unit deletion and can be cancelled', async () => {
    const user = userEvent.setup();
    const actionRef = { current: { reload: jest.fn() } };
    const onData = jest.fn();

    renderWithProviders(
      <UnitDelete
        id='0'
        data={[
          {
            '@dataSetInternalID': '0',
            name: 'Kilogram',
            meanValue: '1',
            quantitativeReference: true,
          },
        ]}
        buttonType='text'
        actionRef={actionRef}
        setViewDrawerVisible={jest.fn()}
        onData={onData}
      />,
    );

    await user.click(screen.getByRole('button', { name: /delete/i }));

    const modal = await screen.findByRole('dialog', { name: /delete/i });
    await user.click(within(modal).getByRole('button', { name: /cancel/i }));

    expect(onData).not.toHaveBeenCalled();
    expect(actionRef.current.reload).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('resolves reference unit for flow sources', async () => {
    renderWithProviders(<ReferenceUnit id='flow-id' version='1.0' idType='flow' lang='en' />);

    await waitFor(() => {
      expect(mockGetReferenceProperty).toHaveBeenCalledWith('flow-id', '1.0');
      expect(mockGetReferenceUnitGroup).toHaveBeenCalledWith('flow-prop-id', '1.0');
      expect(mockGetReferenceUnit).toHaveBeenCalledWith('ref-ug-id', '1.0');
    });

    await waitFor(() => {
      expect(screen.getByText(/Kilogram/)).toBeInTheDocument();
      expect(screen.getByText('kg')).toBeInTheDocument();
    });
  });

  it('resolves reference unit for flowproperty sources', async () => {
    renderWithProviders(
      <ReferenceUnit id='flowproperty-id' version='1.0' idType='flowproperty' lang='en' />,
    );

    await waitFor(() => {
      expect(mockGetReferenceUnitGroup).toHaveBeenCalledWith('flowproperty-id', '1.0');
      expect(mockGetReferenceUnit).toHaveBeenCalledWith('ref-ug-id', '1.0');
    });

    expect(mockGetReferenceProperty).not.toHaveBeenCalled();
    expect(screen.getByText(/Kilogram/)).toBeInTheDocument();
  });

  it('resolves reference unit directly for unitgroup sources', async () => {
    renderWithProviders(
      <ReferenceUnit id='unitgroup-id' version='1.0' idType='unitgroup' lang='en' />,
    );

    await waitFor(() => {
      expect(mockGetReferenceUnit).toHaveBeenCalledWith('unitgroup-id', '1.0');
    });

    expect(mockGetReferenceProperty).not.toHaveBeenCalled();
    expect(mockGetReferenceUnitGroup).not.toHaveBeenCalled();
    expect(screen.getByText('kg')).toBeInTheDocument();
  });

  it('skips lookups when id is missing or idType is unsupported', async () => {
    const { rerender } = renderWithProviders(
      <ReferenceUnit id='' version='1.0' idType='flow' lang='en' />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockGetReferenceProperty).not.toHaveBeenCalled();
    expect(mockGetReferenceUnitGroup).not.toHaveBeenCalled();
    expect(mockGetReferenceUnit).not.toHaveBeenCalled();

    rerender(<ReferenceUnit id='unsupported-id' version='1.0' idType='other' lang='en' />);

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockGetReferenceProperty).not.toHaveBeenCalled();
    expect(mockGetReferenceUnitGroup).not.toHaveBeenCalled();
    expect(mockGetReferenceUnit).not.toHaveBeenCalled();
  });

  it('falls back to empty reference ids when flow lookups return no linked data', async () => {
    mockGetReferenceProperty.mockResolvedValueOnce({});
    mockGetReferenceUnitGroup.mockResolvedValueOnce({});
    mockGetReferenceUnit.mockResolvedValueOnce({});

    renderWithProviders(<ReferenceUnit id='flow-id' version='1.0' idType='flow' lang='en' />);

    await waitFor(() => {
      expect(mockGetReferenceProperty).toHaveBeenCalledWith('flow-id', '1.0');
      expect(mockGetReferenceUnitGroup).toHaveBeenCalledWith('', '');
      expect(mockGetReferenceUnit).toHaveBeenCalledWith('', '');
    });

    expect(screen.queryByText('kg')).not.toBeInTheDocument();
  });

  it('falls back to empty reference ids when flowproperty lookups return no linked data', async () => {
    mockGetReferenceUnitGroup.mockResolvedValueOnce({});
    mockGetReferenceUnit.mockResolvedValueOnce({});

    renderWithProviders(
      <ReferenceUnit id='flowproperty-id' version='1.0' idType='flowproperty' lang='en' />,
    );

    await waitFor(() => {
      expect(mockGetReferenceUnitGroup).toHaveBeenCalledWith('flowproperty-id', '1.0');
      expect(mockGetReferenceUnit).toHaveBeenCalledWith('', '');
    });

    expect(screen.queryByText('kg')).not.toBeInTheDocument();
  });

  it('falls back to an empty reference unit when unitgroup lookups return no data', async () => {
    mockGetReferenceUnit.mockResolvedValueOnce({});

    renderWithProviders(
      <ReferenceUnit id='unitgroup-id' version='1.0' idType='unitgroup' lang='en' />,
    );

    await waitFor(() => {
      expect(mockGetReferenceUnit).toHaveBeenCalledWith('unitgroup-id', '1.0');
    });

    expect(screen.queryByText('kg')).not.toBeInTheDocument();
  });
});
