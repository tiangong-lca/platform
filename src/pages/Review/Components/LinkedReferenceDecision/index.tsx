import { genProcessName } from '@/services/processes/util';
import {
  getReviewBatchEligibility,
  getRootReviewReferenceProgress,
  submitReviewerBatchDecision,
  type ReviewBatchDecision,
  type ReviewBatchDecisionResult,
  type ReviewSubmitDatasetTable,
  type RootReviewReferenceProgress,
} from '@/services/reviews/api';
import { useIntl } from '@umijs/max';
import { Alert, App, Button, Checkbox, Modal, Space, Spin, Tag, theme } from 'antd';

export type LinkedReferenceItem = {
  reviewId: string;
  targetTable: ReviewSubmitDatasetTable;
  dataVersion: string;
  name: string;
};

export type LinkedReferenceLoadResult = {
  items: LinkedReferenceItem[];
  error: boolean;
};

export type LinkedReferenceSubmitOutcome =
  | { status: 'none' }
  | { status: 'success'; succeeded: number }
  | { status: 'partial'; succeeded: number; failed: number }
  | { status: 'error' };

export async function loadEligiblePendingLinkedReferences(
  reviewId: string,
  decision: ReviewBatchDecision,
  lang: string,
): Promise<LinkedReferenceLoadResult> {
  try {
    const progress = await getRootReviewReferenceProgress(reviewId);
    if (progress.error) {
      return { items: [], error: true };
    }

    const pendingById = new Map<string, RootReviewReferenceProgress>();
    for (const item of progress.data) {
      if (
        item.state_code > 0 &&
        item.actor_comment_state_code === 0 &&
        !pendingById.has(item.reference_review_id)
      ) {
        pendingById.set(item.reference_review_id, item);
      }
    }

    if (pendingById.size === 0) {
      return { items: [], error: false };
    }

    const operation = decision === 'approve' ? 'reviewer-approve' : 'reviewer-reject';
    const eligibility = await getReviewBatchEligibility([...pendingById.keys()], operation);
    if (eligibility.error) {
      return { items: [], error: true };
    }

    const eligibleIds = new Set(
      eligibility.data.filter((item) => item.eligible).map((item) => item.review_id),
    );
    const items: LinkedReferenceItem[] = [...pendingById.values()]
      .filter((item) => eligibleIds.has(item.reference_review_id))
      .map((item) => ({
        reviewId: item.reference_review_id,
        targetTable: item.target_table,
        dataVersion: item.data_version,
        name: genProcessName(item.data_name ?? {}, lang) || '-',
      }));

    return { items, error: false };
  } catch {
    return { items: [], error: true };
  }
}

export async function submitLinkedReferenceDecisions(
  selectedReviewIds: string[],
  decision: ReviewBatchDecision,
  reason?: string,
): Promise<LinkedReferenceSubmitOutcome> {
  if (selectedReviewIds.length === 0) {
    return { status: 'none' };
  }

  try {
    const result = await submitReviewerBatchDecision(selectedReviewIds, decision, reason);
    const payload = result.data?.[0] as ReviewBatchDecisionResult | undefined;
    if (result.error || !payload) {
      return { status: 'error' };
    }
    if (payload.summary.failed > 0) {
      return {
        status: 'partial',
        succeeded: payload.summary.succeeded,
        failed: payload.summary.failed,
      };
    }
    return {
      status: 'success',
      succeeded: payload.summary.succeeded,
    };
  } catch {
    return { status: 'error' };
  }
}

export function notifyLinkedReviewDecisionResult(
  decision: ReviewBatchDecision,
  outcome: LinkedReferenceSubmitOutcome,
  intl: Pick<ReturnType<typeof useIntl>, 'formatMessage'>,
  messageApi: Pick<ReturnType<typeof App.useApp>['message'], 'success' | 'warning'>,
) {
  if (outcome.status === 'none') {
    messageApi.success(
      decision === 'approve'
        ? intl.formatMessage({
            id: 'pages.review.ReviewProcessDetail.edit.success',
            defaultMessage: 'Review submitted successfully',
          })
        : intl.formatMessage({
            id: 'component.rejectReview.success',
            defaultMessage: 'Rejected successfully!',
          }),
    );
    return;
  }

  if (outcome.status === 'success') {
    messageApi.success(
      decision === 'approve'
        ? intl.formatMessage(
            {
              id: 'pages.review.linkedReferences.approveSuccess',
              defaultMessage: 'Review submitted for the current task and {count} linked datasets.',
            },
            { count: outcome.succeeded },
          )
        : intl.formatMessage(
            {
              id: 'pages.review.linkedReferences.rejectSuccess',
              defaultMessage: 'Rejected the current task and {count} linked datasets.',
            },
            { count: outcome.succeeded },
          ),
    );
    return;
  }

  if (outcome.status === 'partial') {
    messageApi.warning(
      decision === 'approve'
        ? intl.formatMessage(
            {
              id: 'pages.review.linkedReferences.approvePartial',
              defaultMessage:
                'Current task submitted; linked datasets: {succeeded} succeeded, {failed} failed.',
            },
            { succeeded: outcome.succeeded, failed: outcome.failed },
          )
        : intl.formatMessage(
            {
              id: 'pages.review.linkedReferences.rejectPartial',
              defaultMessage:
                'Current task rejected; linked datasets: {succeeded} succeeded, {failed} failed.',
            },
            { succeeded: outcome.succeeded, failed: outcome.failed },
          ),
    );
    return;
  }

  messageApi.warning(
    decision === 'approve'
      ? intl.formatMessage({
          id: 'pages.review.linkedReferences.approveError',
          defaultMessage: 'Current task submitted, but linked datasets could not be processed.',
        })
      : intl.formatMessage({
          id: 'pages.review.linkedReferences.rejectError',
          defaultMessage: 'Current task rejected, but linked datasets could not be processed.',
        }),
  );
}

type LinkedReferenceSelectionSectionProps = {
  decision: ReviewBatchDecision;
  items: LinkedReferenceItem[];
  selectedIds: string[];
  loading: boolean;
  loadError: boolean;
  disabled?: boolean;
  onSelectionChange: (ids: string[]) => void;
  onRetry: () => void;
};

export const LinkedReferenceSelectionSection = ({
  decision,
  items,
  selectedIds,
  loading,
  loadError,
  disabled = false,
  onSelectionChange,
  onRetry,
}: LinkedReferenceSelectionSectionProps) => {
  const intl = useIntl();
  const { token } = theme.useToken();

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <Spin size='small' />
        <span style={{ color: token.colorTextSecondary }}>
          {intl.formatMessage({
            id: 'pages.review.selection.loading',
            defaultMessage: 'Loading referenced reviews...',
          })}
        </span>
      </div>
    );
  }

  if (loadError) {
    return (
      <Alert
        style={{ marginTop: 12 }}
        type='warning'
        showIcon
        title={intl.formatMessage({
          id: 'pages.review.linkedReferences.loadError',
          defaultMessage:
            'Unable to load linked pending datasets. Retry, or continue to submit only the current task.',
        })}
        action={
          <Button size='small' disabled={disabled} onClick={onRetry}>
            {intl.formatMessage({
              id: 'pages.review.reviewerProfile.retry',
              defaultMessage: 'Retry',
            })}
          </Button>
        }
      />
    );
  }

  if (items.length === 0) {
    return null;
  }

  const selectedSet = new Set(selectedIds);
  const allSelected = selectedIds.length === items.length;
  const someSelected = selectedIds.length > 0 && !allSelected;

  const toggleAll = (checked: boolean) => {
    onSelectionChange(checked ? items.map((item) => item.reviewId) : []);
  };

  const toggleItem = (reviewId: string, checked: boolean) => {
    if (checked) {
      onSelectionChange(Array.from(new Set([...selectedIds, reviewId])));
    } else {
      onSelectionChange(selectedIds.filter((id) => id !== reviewId));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
      <Checkbox
        checked={allSelected}
        indeterminate={someSelected}
        disabled={disabled}
        onChange={(event) => toggleAll(event.target.checked)}
      >
        <strong>
          {decision === 'approve'
            ? intl.formatMessage(
                {
                  id: 'pages.review.linkedReferences.selectAllApprove',
                  defaultMessage: 'Also approve linked pending datasets ({selected}/{total})',
                },
                { selected: selectedIds.length, total: items.length },
              )
            : intl.formatMessage(
                {
                  id: 'pages.review.linkedReferences.selectAllReject',
                  defaultMessage: 'Also reject linked pending datasets ({selected}/{total})',
                },
                { selected: selectedIds.length, total: items.length },
              )}
        </strong>
      </Checkbox>
      <span style={{ color: token.colorTextSecondary, fontSize: 13 }}>
        {intl.formatMessage({
          id: 'pages.review.linkedReferences.sharedHint',
          defaultMessage:
            'Linked datasets may be shared by other review tasks. Uncheck any item you want to handle separately.',
        })}
      </span>
      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          maxHeight: 200,
          overflowY: 'auto',
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadiusLG,
          background: token.colorFillQuaternary,
        }}
      >
        {items.map((item, index) => (
          <li
            key={item.reviewId}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '8px 12px',
              borderBottom:
                index < items.length - 1 ? `1px solid ${token.colorBorderSecondary}` : 'none',
            }}
          >
            <Checkbox
              checked={selectedSet.has(item.reviewId)}
              disabled={disabled}
              onChange={(event) => toggleItem(item.reviewId, event.target.checked)}
              style={{ flex: 1, minWidth: 0 }}
            >
              <span title={item.name}>{item.name}</span>
            </Checkbox>
            <Space size={4} style={{ flexShrink: 0 }}>
              <Tag>{item.targetTable}</Tag>
              <Tag>{item.dataVersion}</Tag>
            </Space>
          </li>
        ))}
      </ul>
    </div>
  );
};

type LinkedReferenceApproveModalProps = {
  open: boolean;
  items: LinkedReferenceItem[];
  selectedIds: string[];
  loading: boolean;
  loadError: boolean;
  confirmLoading: boolean;
  onSelectionChange: (ids: string[]) => void;
  onRetry: () => void;
  onCancel: () => void;
  onConfirm: () => void;
};

export const LinkedReferenceApproveModal = ({
  open,
  items,
  selectedIds,
  loading,
  loadError,
  confirmLoading,
  onSelectionChange,
  onRetry,
  onCancel,
  onConfirm,
}: LinkedReferenceApproveModalProps) => {
  const intl = useIntl();

  return (
    <Modal
      open={open}
      width={640}
      title={intl.formatMessage({
        id: 'pages.review.linkedReferences.approveModal.title',
        defaultMessage: 'Confirm review submission',
      })}
      okText={
        selectedIds.length > 0
          ? intl.formatMessage(
              {
                id: 'pages.review.linkedReferences.approveModal.okWithLinked',
                defaultMessage: 'Submit current and {count} linked',
              },
              { count: selectedIds.length },
            )
          : intl.formatMessage({
              id: 'pages.review.linkedReferences.approveModal.okCurrentOnly',
              defaultMessage: 'Submit current only',
            })
      }
      cancelText={intl.formatMessage({
        id: 'component.rejectReview.modal.cancel',
        defaultMessage: 'Cancel',
      })}
      confirmLoading={confirmLoading}
      okButtonProps={{ disabled: loading }}
      cancelButtonProps={{ disabled: confirmLoading }}
      closable={!confirmLoading}
      keyboard={!confirmLoading}
      mask={{ closable: !confirmLoading }}
      onCancel={onCancel}
      onOk={onConfirm}
    >
      <p style={{ marginTop: 0 }}>
        {intl.formatMessage({
          id: 'pages.review.linkedReferences.approveModal.description',
          defaultMessage:
            'The current task will be submitted as approved. Selected linked pending datasets will also receive your approval opinion.',
        })}
      </p>
      <LinkedReferenceSelectionSection
        decision='approve'
        items={items}
        selectedIds={selectedIds}
        loading={loading}
        loadError={loadError}
        disabled={confirmLoading}
        onSelectionChange={onSelectionChange}
        onRetry={onRetry}
      />
    </Modal>
  );
};
