// @ts-nocheck
import RejectReview from '@/pages/Review/Components/RejectReview';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const toText = (node: any): string => {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (node?.props?.defaultMessage) return node.props.defaultMessage;
  if (node?.props?.id) return node.props.id;
  if (node?.props?.children) return toText(node.props.children);
  return '';
};

jest.mock('@umijs/max', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  useIntl: () => ({
    formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  }),
}));

jest.mock('@ant-design/icons', () => ({
  __esModule: true,
  FileExcelOutlined: () => <span data-testid='icon-file' />,
}));

let formApi: any = null;

jest.mock('antd', () => {
  const React = require('react');

  const Button = ({ children, onClick, disabled, icon, ...rest }: any) => (
    <button type='button' onClick={disabled ? undefined : onClick} disabled={disabled} {...rest}>
      {icon}
      {toText(children)}
    </button>
  );

  const Tooltip = ({ children }: any) => <>{children}</>;

  const Modal = ({
    open,
    children,
    onCancel,
    onOk,
    okText,
    cancelText,
    confirmLoading,
    okButtonProps,
  }: any) => {
    if (!open) return null;

    return (
      <div data-testid='modal'>
        <div>{children}</div>
        <button type='button' onClick={onOk} disabled={confirmLoading || okButtonProps?.disabled}>
          {toText(okText) || 'ok'}
        </button>
        <button type='button' onClick={onCancel}>
          {toText(cancelText) || 'cancel'}
        </button>
      </div>
    );
  };

  const FormComponent = React.forwardRef((props: any, ref: any) => {
    const { children } = props;
    const apiRef = React.useRef({
      validateFields: jest.fn(() => Promise.resolve({})),
      resetFields: jest.fn(),
      setFieldsValue: jest.fn(),
    });

    formApi = apiRef.current;
    React.useImperativeHandle(ref, () => apiRef.current, []);

    return <form data-testid='form'>{children}</form>;
  });

  FormComponent.Item = ({ children, label }: any) => (
    <label>
      <span>{toText(label)}</span>
      {typeof children === 'function' ? children({}) : children}
    </label>
  );

  const Input: any = ({ value = '', onChange, ...rest }: any) => (
    <input value={value} onChange={(event) => onChange?.(event)} {...rest} />
  );
  Input.TextArea = ({ value = '', onChange, ...rest }: any) => {
    const restProps = { ...rest } as Record<string, any>;
    delete restProps.showCount;
    return <textarea value={value} onChange={(event) => onChange?.(event)} {...restProps} />;
  };

  const message = {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warning: jest.fn(),
    loading: jest.fn(),
  };

  const App = { useApp: () => ({ message }) };

  return {
    __esModule: true,
    Button,
    Form: FormComponent,
    FormInstance: {},
    Input,
    Modal,
    Tooltip,
    App,
    message,
  };
});

const mockRejectReviewApi = jest.fn();
jest.mock('@/services/reviews/api', () => ({
  __esModule: true,
  rejectReviewApi: (...args: any[]) => mockRejectReviewApi(...args),
}));

const mockLoadEligiblePendingLinkedReferences = jest.fn();
jest.mock('@/pages/Review/Components/LinkedReferenceDecision', () => ({
  __esModule: true,
  loadEligiblePendingLinkedReferences: (...args: any[]) =>
    mockLoadEligiblePendingLinkedReferences(...args),
  LinkedReferenceSelectionSection: ({
    items,
    selectedIds,
    loading,
    loadError,
    onSelectionChange,
    onRetry,
  }: any) => (
    <div
      data-testid='linked-ref-section'
      data-loading={String(loading)}
      data-error={String(loadError)}
      data-items={items.map((item: any) => item.reviewId).join(',')}
      data-selected={selectedIds.join(',')}
    >
      <button type='button' onClick={() => onSelectionChange(['ref-2'])}>
        select-ref-2
      </button>
      <button type='button' onClick={onRetry}>
        retry-linked
      </button>
    </div>
  ),
}));

const { message } = require('antd');

describe('RejectReview component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    formApi = null;
    mockRejectReviewApi.mockResolvedValue({
      data: [{ review: { id: 'review-1' } }],
      error: null,
    });
    mockLoadEligiblePendingLinkedReferences.mockResolvedValue({
      items: [],
      error: false,
    });
    message.success.mockReset();
    message.error.mockReset();
  });

  const renderComponent = (props: any = {}) => {
    const reload = props.actionRef?.current?.reload ?? jest.fn();

    render(
      <RejectReview
        reviewId='review-1'
        dataId='process-1'
        dataVersion='01'
        isModel={false}
        actionRef={{ current: { reload } }}
        buttonType='text'
        {...props}
      />,
    );

    return { reload };
  };

  it('submits process rejections through the review workflow command boundary', async () => {
    const { reload } = renderComponent();
    reload.mockClear();

    fireEvent.click(screen.getByRole('button', { name: /Reject Review/i }));
    await waitFor(() => expect(formApi).not.toBeNull());
    formApi.resetFields.mockClear();
    formApi.validateFields.mockResolvedValue({ reason: 'Not acceptable' });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    });

    expect(mockRejectReviewApi).toHaveBeenCalledWith('review-1', 'processes', 'Not acceptable');
    expect(message.success).toHaveBeenCalledWith('Rejected successfully!');
    await waitFor(() => expect(formApi.resetFields).toHaveBeenCalled());
    await waitFor(() => expect(reload).toHaveBeenCalled());
  });

  it('uses lifecyclemodels as the target table for model rejections', async () => {
    const { reload } = renderComponent({
      isModel: true,
      buttonType: 'icon',
      dataId: 'model-1',
      dataVersion: '03',
    });
    reload.mockClear();

    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(formApi).not.toBeNull());
    formApi.validateFields.mockResolvedValue({ reason: 'Model rejected' });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    });

    expect(mockRejectReviewApi).toHaveBeenCalledWith(
      'review-1',
      'lifecyclemodels',
      'Model rejected',
    );
    expect(screen.getByTestId('icon-file')).toBeInTheDocument();
  });

  it('delegates trimmed input to a custom onOk handler without calling the review service', async () => {
    const onOk = jest.fn().mockResolvedValue(undefined);
    const { reload } = renderComponent({ onOk });
    reload.mockClear();

    fireEvent.click(screen.getByRole('button', { name: /Reject Review/i }));
    await waitFor(() => expect(formApi).not.toBeNull());
    formApi.validateFields.mockResolvedValue({ reason: '  Custom rejection  ' });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    });

    expect(onOk).toHaveBeenCalledWith('Custom rejection');
    expect(mockRejectReviewApi).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('modal')).not.toBeInTheDocument());
  });

  it('keeps the modal open when a custom rejection handler reports failure', async () => {
    const onOk = jest.fn().mockResolvedValue(false);
    const { reload } = renderComponent({ onOk });

    fireEvent.click(screen.getByRole('button', { name: /Reject Review/i }));
    await waitFor(() => expect(formApi).not.toBeNull());
    formApi.validateFields.mockResolvedValue({ reason: 'Needs revision' });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    });

    expect(onOk).toHaveBeenCalledWith('Needs revision');
    expect(screen.getByTestId('modal')).toBeInTheDocument();
    expect(formApi.resetFields).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('ignores duplicate confirmations while a rejection is pending', async () => {
    let resolveReject: (value: boolean) => void = () => {};
    const onOk = jest.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveReject = resolve;
        }),
    );
    renderComponent({ onOk });

    fireEvent.click(screen.getByRole('button', { name: /Reject Review/i }));
    await waitFor(() => expect(formApi).not.toBeNull());
    formApi.validateFields.mockResolvedValue({ reason: 'One rejection' });

    const confirm = screen.getByRole('button', { name: /Confirm Reject/i });
    await act(async () => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });

    expect(onOk).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveReject(true);
    });
    await waitFor(() => expect(screen.queryByTestId('modal')).not.toBeInTheDocument());
  });

  it('shows an error when validation fails', async () => {
    renderComponent();

    fireEvent.click(screen.getByRole('button', { name: /Reject Review/i }));
    await waitFor(() => expect(formApi).not.toBeNull());
    formApi.validateFields.mockRejectedValue(new Error('failed'));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    });

    expect(mockRejectReviewApi).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenCalledWith('Failed to reject, please try again!');
  });

  it('shows an error when the command returns an error payload', async () => {
    mockRejectReviewApi.mockResolvedValueOnce({
      data: [],
      error: new Error('failed'),
    });

    renderComponent();

    fireEvent.click(screen.getByRole('button', { name: /Reject Review/i }));
    await waitFor(() => expect(formApi).not.toBeNull());
    formApi.validateFields.mockResolvedValue({ reason: 'Not acceptable' });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    });

    expect(message.error).toHaveBeenCalledWith('Failed to reject, please try again!');
  });

  it('closes the modal from the cancel action without calling the review service', async () => {
    const { reload } = renderComponent();

    fireEvent.click(screen.getByRole('button', { name: /Reject Review/i }));
    await waitFor(() => expect(screen.getByTestId('modal')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    await waitFor(() => expect(screen.queryByTestId('modal')).not.toBeInTheDocument());
    expect(mockRejectReviewApi).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('uses the default icon trigger when buttonType is omitted and tolerates missing action refs', async () => {
    render(
      <RejectReview reviewId='review-1' dataId='process-1' dataVersion='01' isModel={false} />,
    );

    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.getByTestId('modal')).toBeInTheDocument());
    expect(screen.getByTestId('icon-file')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    await waitFor(() => expect(screen.queryByTestId('modal')).not.toBeInTheDocument());
  });

  it('loads pending linked references, supports retry and selection, and passes selected IDs to onOk', async () => {
    const onOk = jest.fn().mockResolvedValue(true);
    mockLoadEligiblePendingLinkedReferences
      .mockResolvedValueOnce({ items: [], error: true })
      .mockResolvedValueOnce({
        items: [
          { reviewId: 'ref-1', targetTable: 'flows', dataVersion: '01.00.000', name: 'Flow 1' },
          { reviewId: 'ref-2', targetTable: 'sources', dataVersion: '01.00.000', name: 'Source 2' },
        ],
        error: false,
      });

    renderComponent({ onOk, includeLinkedReferences: true, lang: 'zh' });

    fireEvent.click(screen.getByRole('button', { name: /Reject Review/i }));
    await waitFor(() =>
      expect(screen.getByTestId('linked-ref-section')).toHaveAttribute('data-error', 'true'),
    );
    expect(mockLoadEligiblePendingLinkedReferences).toHaveBeenCalledWith(
      'review-1',
      'reject',
      'zh',
    );

    fireEvent.click(screen.getByRole('button', { name: 'retry-linked' }));
    await waitFor(() =>
      expect(screen.getByTestId('linked-ref-section')).toHaveAttribute(
        'data-selected',
        'ref-1,ref-2',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'select-ref-2' }));
    expect(screen.getByTestId('linked-ref-section')).toHaveAttribute('data-selected', 'ref-2');

    formApi.validateFields.mockResolvedValue({ reason: 'Fix linked items' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Reject/i }));
    });

    expect(onOk).toHaveBeenCalledWith('Fix linked items', ['ref-2']);
    await waitFor(() => expect(screen.queryByTestId('modal')).not.toBeInTheDocument());
  });

  it('ignores stale linked reference responses after closing the modal', async () => {
    let resolveLinked: (value: any) => void = () => {};
    mockLoadEligiblePendingLinkedReferences.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLinked = resolve;
        }),
    );

    renderComponent({ onOk: jest.fn(), includeLinkedReferences: true });

    fireEvent.click(screen.getByRole('button', { name: /Reject Review/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Confirm Reject/i })).toBeDisabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    await waitFor(() => expect(screen.queryByTestId('modal')).not.toBeInTheDocument());

    await act(async () => {
      resolveLinked({
        items: [{ reviewId: 'stale-ref', targetTable: 'flows', dataVersion: '1', name: 'Stale' }],
        error: false,
      });
    });

    expect(screen.queryByTestId('modal')).not.toBeInTheDocument();
  });
});
