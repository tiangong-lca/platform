// @ts-nocheck
import { act as actFeedback, fireEvent as fireFeedback } from '@testing-library/react';
let mockFeedbackForm: any;
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import FlowsCreate from '@/pages/Flows/Components/create';

const toText = (node: any): string => {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (node?.props?.defaultMessage) return node.props.defaultMessage;
  if (node?.props?.id) return node.props.id;
  if (node?.props?.children) return toText(node.props.children);
  return '';
};

// eslint-disable-next-line no-var
var mockMessage: any;
const mockCreateFlows = jest.fn();
const mockCreateFlowsVersion = jest.fn();
const mockGetFlowDetail = jest.fn();
const mockGenFlowFromData = jest.fn();
const mockFormatDateTime = jest.fn(() => 'formatted-time');
const mockGetImportedId = jest.fn();
const mockIsSupabaseDuplicateKeyError = jest.fn();
let mockUuid = 0;

const mockSetFlowFormProps = jest.fn();
const mockFlowFormActions: Record<string, () => void> = {};

jest.mock('umi', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => <span>{defaultMessage ?? id}</span>,
  useIntl: () => ({
    formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  }),
}));

jest.mock('@ant-design/icons', () => ({
  __esModule: true,
  CloseOutlined: () => <span data-testid='icon-close' />,
  CopyOutlined: () => <span data-testid='icon-copy' />,
  PlusOutlined: () => <span data-testid='icon-plus' />,
}));

jest.mock('antd', () => {
  const React = require('react');
  mockMessage = {
    success: jest.fn(),
    error: jest.fn(),
  };
  const Button = ({ children, onClick, icon, disabled = false }: any) => (
    <button type='button' onClick={disabled ? undefined : onClick}>
      {icon}
      {toText(children)}
    </button>
  );
  const Drawer = ({ open, children, extra, footer, getContainer, onClose, title }: any) =>
    open ? (
      <div data-testid='drawer'>
        {getContainer?.() && null}
        <div data-testid='drawer-title'>{toText(title)}</div>
        {extra}
        {children}
        <div data-testid='drawer-footer'>{footer}</div>
        <button type='button' onClick={onClose}>
          close-drawer
        </button>
      </div>
    ) : null;
  const Space = ({ children }: any) => <div>{children}</div>;
  const Tooltip = ({ children }: any) => <>{children}</>;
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
      message: mockMessage,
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
  const ProForm = ({
    formRef,
    onValuesChange,
    onFinish,
    onFinishFailed,
    submitter,
    children,
  }: any) => {
    mockFeedbackForm = { onFinish, onFinishFailed, formRef };
    const instance = {
      values: {},
      setFieldsValue: jest.fn((vals: any) => {
        instance.values = { ...instance.values, ...vals };
      }),
      getFieldsValue: jest.fn(() => instance.values),
      resetFields: jest.fn(() => {
        instance.values = {};
      }),
      validateFields: jest.fn(),
      submit: jest.fn(() => onFinish?.()),
      setFieldValue: jest.fn(),
    };
    formRef.current = instance;

    return (
      <div
        data-testid='proform'
        onClick={() => {
          instance.values = { ...instance.values, flowInformation: { name: 'changed' } };
          onValuesChange?.({}, { flowInformation: { name: 'changed' } });
        }}
      >
        <div data-testid='submitter-render-output'>{submitter?.render?.()}</div>
        {children}
      </div>
    );
  };
  return { __esModule: true, ProForm };
});

jest.mock('@/components/ToolBarButton', () => ({
  __esModule: true,
  default: ({ tooltip, onClick }: any) => (
    <button type='button' onClick={onClick}>
      {toText(tooltip) || 'toolbar-button'}
    </button>
  ),
}));

jest.mock('@/services/flows/api', () => ({
  __esModule: true,
  createFlows: (...args: any[]) => mockCreateFlows(...args),
  createFlowsVersion: (...args: any[]) => mockCreateFlowsVersion(...args),
  getFlowDetail: (...args: any[]) => mockGetFlowDetail(...args),
}));

jest.mock('@/services/flows/util', () => ({
  __esModule: true,
  genFlowFromData: (...args: any[]) => mockGenFlowFromData(...args),
}));

jest.mock('@/services/general/util', () => ({
  __esModule: true,
  formatDateTime: (...args: any[]) => mockFormatDateTime(...args),
  getImportedId: (...args: any[]) => mockGetImportedId(...args),
  isSupabaseDuplicateKeyError: (...args: any[]) => mockIsSupabaseDuplicateKeyError(...args),
}));

jest.mock('uuid', () => ({
  __esModule: true,
  v4: () => {
    mockUuid += 1;
    return `uuid-${mockUuid}`;
  },
}));

jest.mock('@/style/custom.less', () => ({
  __esModule: true,
  default: { footer_right: 'footer-right' },
}));

jest.mock('@/pages/Flows/Components/form', () => ({
  __esModule: true,
  FlowForm: (props: any) => {
    mockSetFlowFormProps(props);
    mockFlowFormActions.onData = props.onData;
    mockFlowFormActions.onPropertyData = () => props.onPropertyData([{ id: 'prop-1' }]);
    mockFlowFormActions.onPropertyDataCreate = () =>
      props.onPropertyDataCreate({ id: 'prop-new', ref: true });
    mockFlowFormActions.onTabChange = () => props.onTabChange('modellingAndValidation');
    return (
      <div>
        <div data-testid='flowform-active-tab'>{props.activeTabKey}</div>
        <div data-testid='flowform-drawer-visible'>{String(props.drawerVisible)}</div>
        <div data-testid='flowform-property-count'>{props.propertyDataSource?.length ?? 0}</div>
        <div data-testid='flowform-flow-type'>{props.flowType ?? ''}</div>
        <button type='button' onClick={() => mockFlowFormActions.onPropertyDataCreate?.()}>
          add-property
        </button>
        <button type='button' onClick={() => mockFlowFormActions.onPropertyData?.()}>
          set-properties
        </button>
        <button type='button' onClick={() => mockFlowFormActions.onTabChange?.()}>
          switch-tab
        </button>
        <button type='button' onClick={() => mockFlowFormActions.onData?.()}>
          sync-data
        </button>
      </div>
    );
  },
}));

describe('FlowsCreate (src/pages/Flows/Components/create.tsx)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUuid = 0;
    mockFormatDateTime.mockReturnValue('formatted-time');
    mockGetImportedId.mockReturnValue(undefined);
    mockIsSupabaseDuplicateKeyError.mockReturnValue(false);
    mockGenFlowFromData.mockImplementation((data: any) => data || {});
    mockGetFlowDetail.mockResolvedValue({
      data: { json: { flowDataSet: { from: 'detail' } }, version: 'v1' },
    });
    mockCreateFlows.mockResolvedValue({ data: {} });
    mockCreateFlowsVersion.mockResolvedValue({ data: {} });
  });

  const renderComponent = (props: any = {}) => {
    const actionRef = { current: { reload: jest.fn() } };
    const onClose = jest.fn();
    const utils = render(
      <FlowsCreate lang='en' actionRef={actionRef as any} onClose={onClose} {...props} />,
    );
    return { actionRef, onClose, ...utils };
  };

  it('reports form validation failures and scrolls to the invalid field', async () => {
    mockFeedbackForm = undefined;
    renderComponent();
    fireFeedback.click(screen.getByText('Create'));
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
      expect(mockCreateFlows).not.toHaveBeenCalled();
      expect(mockSetFlowFormProps.mock.calls.at(-1)[0].activeTabKey).toBe(
        'administrativeInformation',
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([new Error('  Save interrupted  '), {}])(
    'handles unexpected save errors and releases loading: %j',
    async (error) => {
      mockCreateFlows.mockRejectedValueOnce(error);
      mockFeedbackForm = undefined;
      renderComponent();
      fireFeedback.click(screen.getByText('Create'));
      await waitFor(() => expect(mockFeedbackForm?.formRef.current).toBeTruthy());
      const validateFields = mockFeedbackForm.formRef.current.validateFields;
      let result;
      await actFeedback(async () => {
        result = await mockFeedbackForm.onFinish();
      });
      expect(result).toBe(false);
      expect(validateFields).not.toHaveBeenCalled();
      expect(jest.requireMock('antd').message.error).toHaveBeenCalledWith(
        error instanceof Error ? 'Save interrupted' : 'Action failed',
      );
      expect(screen.queryByTestId('spin')).not.toBeInTheDocument();
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
      expect(mockCreateFlows).toHaveBeenCalledTimes(1);
    },
  );

  it('opens drawer for create flow and seeds default data, then cleans on close', async () => {
    const { onClose } = renderComponent();

    fireEvent.click(screen.getByText('Create'));

    expect(screen.getByTestId('drawer')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('flowform-drawer-visible').textContent).toBe('true');
    });
    expect(mockSetFlowFormProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ activeTabKey: 'flowInformation' }),
    );

    fireEvent.click(screen.getByText('Cancel'));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('drawer')).not.toBeInTheDocument();
  });

  it('opens from copy trigger and handles tab/data/property callbacks', async () => {
    mockGenFlowFromData.mockReturnValue({
      flowInformation: { name: 'Copied flow' },
      flowProperties: { flowProperty: [{ id: 'copy' }] },
      modellingAndValidation: { LCIMethod: { typeOfDataSet: 'Waste flow' } },
    });

    renderComponent({
      actionType: 'copy',
      id: 'flow-1',
      version: '1.0',
    });

    fireEvent.click(screen.getByTestId('icon-copy').closest('button')!);

    await waitFor(() => {
      expect(mockGetFlowDetail).toHaveBeenCalledWith('flow-1', '1.0');
    });

    fireEvent.click(screen.getByText('switch-tab'));
    await waitFor(() => {
      expect(screen.getByTestId('flowform-active-tab').textContent).toBe('modellingAndValidation');
    });

    fireEvent.click(screen.getByTestId('proform'));
    fireEvent.click(screen.getByText('sync-data'));
    fireEvent.click(screen.getByText('set-properties'));

    await waitFor(() => {
      expect(screen.getByTestId('flowform-property-count').textContent).toBe('1');
    });
  });

  it('auto-opens with import data and populates properties and flow type', async () => {
    mockGenFlowFromData.mockReturnValue({
      flowProperties: { flowProperty: [{ id: 'p1' }, { id: 'p2' }] },
      modellingAndValidation: { LCIMethod: { typeOfDataSet: 'Product flow' } },
    });

    renderComponent({
      importData: [{ flowDataSet: { id: 'imported' } }],
    });

    await waitFor(() => {
      expect(screen.getByTestId('flowform-property-count').textContent).toBe('2');
    });
    expect(screen.getByTestId('flowform-flow-type').textContent).toBe('Product flow');
  });

  it('uses imported UUID when saving imported flow data', async () => {
    const importedUuid = '123e4567-e89b-42d3-a456-426614174000';
    mockGetImportedId.mockReturnValue(importedUuid);

    renderComponent({
      importData: [{ flowDataSet: { id: 'imported' } }],
    });

    await waitFor(() => {
      expect(screen.getByTestId('flowform-drawer-visible').textContent).toBe('true');
    });

    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(mockCreateFlows).toHaveBeenCalled();
    });

    expect(mockCreateFlows).toHaveBeenCalledWith(importedUuid, expect.any(Object));
  });

  it('loads existing data when copying or creating new version', async () => {
    mockGenFlowFromData.mockReturnValue({
      flowProperties: { flowProperty: { id: 'copy' } },
      administrativeInformation: {
        publicationAndOwnership: { 'common:dataSetVersion': 'old-version' },
      },
      modellingAndValidation: { LCIMethod: { typeOfDataSet: 'Waste flow' } },
    });

    renderComponent({
      actionType: 'createVersion',
      id: 'flow-1',
      version: '1.0',
      newVersion: '2.0',
    });

    fireEvent.click(screen.getByText('Create Version'));

    await waitFor(() => {
      expect(mockGetFlowDetail).toHaveBeenCalledWith('flow-1', '1.0');
    });
    expect(mockGenFlowFromData).toHaveBeenCalledWith({ from: 'detail' });
    await waitFor(() => {
      expect(screen.getByTestId('flowform-property-count').textContent).toBe('1');
    });
    expect(screen.getByTestId('flowform-flow-type').textContent).toBe('Waste flow');
  });

  it('uses the existing id when saving a create-version flow', async () => {
    mockGenFlowFromData.mockReturnValue({
      flowProperties: { flowProperty: [{ id: 'copy' }] },
      administrativeInformation: {
        publicationAndOwnership: { 'common:dataSetVersion': 'old-version' },
      },
      modellingAndValidation: { LCIMethod: { typeOfDataSet: 'Waste flow' } },
    });

    renderComponent({
      actionType: 'createVersion',
      id: 'flow-1',
      version: '1.0',
      newVersion: '2.0',
    });

    fireEvent.click(screen.getByText('Create Version'));

    await waitFor(() => {
      expect(mockGetFlowDetail).toHaveBeenCalledWith('flow-1', '1.0');
    });

    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(mockCreateFlowsVersion).toHaveBeenCalled();
    });
    expect(mockCreateFlowsVersion).toHaveBeenCalledWith('flow-1', '1.0', expect.any(Object));
  });

  it('falls back to empty create-version identifiers when runtime props are missing', async () => {
    renderComponent({
      actionType: 'createVersion',
      id: undefined,
      version: undefined,
    });

    fireEvent.click(screen.getByText('Create Version'));
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(mockCreateFlowsVersion).toHaveBeenCalledWith('', '', expect.any(Object));
    });
  });

  it('falls back to an empty flow dataset payload when detail data is missing', async () => {
    mockGenFlowFromData.mockImplementationOnce((data: any) => ({ ...data }));
    mockGetFlowDetail.mockResolvedValueOnce({
      data: { json: {}, version: 'v1' },
    });

    renderComponent({
      actionType: 'createVersion',
      id: 'flow-1',
      version: '1.0',
      newVersion: '2.0',
    });

    fireEvent.click(screen.getByText('Create Version'));

    await waitFor(() => {
      expect(mockGenFlowFromData).toHaveBeenCalledWith({});
    });
  });

  it('submits successfully, resets state, and reloads table', async () => {
    const { actionRef } = renderComponent();

    fireEvent.click(screen.getByText('Create'));
    await waitFor(() => {
      expect(screen.getByTestId('drawer')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('add-property'));
    await waitFor(() => {
      expect(screen.getByTestId('flowform-property-count').textContent).toBe('1');
    });
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(mockCreateFlows).toHaveBeenCalled();
    });
    const [calledId, payload] = mockCreateFlows.mock.calls[0];
    expect(calledId).toBe('uuid-1');
    expect(payload.flowProperties.flowProperty).toHaveLength(1);
    expect(mockMessage.success).toHaveBeenCalled();
    expect(actionRef.current.reload).toHaveBeenCalledWith(true);
    expect(screen.queryByTestId('drawer')).not.toBeInTheDocument();
    expect(mockSetFlowFormProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ activeTabKey: 'flowInformation' }),
    );
  });

  it('shows error toast when submission fails', async () => {
    mockCreateFlows.mockResolvedValueOnce({ error: { message: 'failed' } });
    renderComponent();

    fireEvent.click(screen.getByText('Create'));
    await waitFor(() => {
      expect(screen.getByTestId('drawer')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(mockMessage.error).toHaveBeenCalledWith('failed');
    });
  });

  it('shows duplicate-id toast when create API returns 23505', async () => {
    mockIsSupabaseDuplicateKeyError.mockReturnValue(true);
    mockCreateFlows.mockResolvedValueOnce({ error: { code: '23505', message: 'db error' } });
    renderComponent();

    fireEvent.click(screen.getByText('Create'));
    await waitFor(() => {
      expect(screen.getByTestId('drawer')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(mockMessage.error).toHaveBeenCalledWith(
        'Data with the same ID and version already exists.',
      );
    });
  });

  it('falls back to a generic error message when the create API error has no message', async () => {
    mockCreateFlows.mockResolvedValueOnce({ error: {} });
    renderComponent();

    fireEvent.click(screen.getByText('Create'));
    await waitFor(() => {
      expect(screen.getByTestId('drawer')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => {
      expect(mockMessage.error).toHaveBeenCalledWith('Action failed');
    });
  });

  it('does not fetch details when copy mode is called without ids and uses the default onClose', async () => {
    const actionRef = { current: { reload: jest.fn() } };

    render(<FlowsCreate lang='en' actionRef={actionRef as any} actionType={'copy' as any} />);

    fireEvent.click(screen.getByTestId('icon-copy').closest('button')!);

    await waitFor(() => {
      expect(screen.getByTestId('drawer')).toBeInTheDocument();
    });
    expect(mockGetFlowDetail).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('close-drawer'));
    await waitFor(() => {
      expect(screen.queryByTestId('drawer')).not.toBeInTheDocument();
    });
  });

  it('closes the drawer from the header close button and drawer onClose handler', async () => {
    renderComponent();

    fireEvent.click(screen.getByText('Create'));
    await waitFor(() => {
      expect(screen.getByTestId('drawer')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('icon-close').closest('button')!);
    await waitFor(() => {
      expect(screen.queryByTestId('drawer')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Create'));
    await waitFor(() => {
      expect(screen.getByTestId('drawer')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('close-drawer'));
    await waitFor(() => {
      expect(screen.queryByTestId('drawer')).not.toBeInTheDocument();
    });
  });

  it('reports validation failure before submission without starting creation', async () => {
    renderComponent();
    fireEvent.click(screen.getByText('Create'));
    await waitFor(() => expect(screen.getByTestId('drawer')).toBeInTheDocument());
    await actFeedback(async () => {
      mockFeedbackForm.onFinishFailed({
        errorFields: [{ name: ['unmapped'], errors: ['Required'] }],
      });
    });
    expect(mockMessage.error).toHaveBeenCalledWith(
      'Please check the highlighted form fields before continuing.',
    );
    expect(mockCreateFlows).not.toHaveBeenCalled();
    expect(screen.queryByTestId('spin')).not.toBeInTheDocument();
  });
});
